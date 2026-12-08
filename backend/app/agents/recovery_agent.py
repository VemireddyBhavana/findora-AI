"""Recovery Agent — deterministic cryptographic recovery tokens, scannable QR generation, and atomic handover."""

import base64
import hashlib
import io
import secrets
from datetime import UTC, datetime, timedelta

import qrcode
from sqlalchemy.orm import Session

from app.agents.base import AgentInput, AgentOutput, BaseAgent
from app.agents.notification_agent import NotificationAgent
from app.config import settings
from app.models.item import FoundItem, LostItem
from app.models.user import User
from app.models.workflow import AgentLog, Match, OwnershipClaim, RecoveryToken


def utc_now() -> datetime:
    """Return timezone-aware current UTC timestamp."""
    return datetime.now(UTC)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt


def hash_recovery_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest of a raw recovery token (never store raw tokens)."""
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def build_qr_data_url(raw_token: str) -> str:
    """Generate an in-memory PNG QR code data URL directly from the raw token."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=3,
    )
    qr.add_data(raw_token)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0F172A", back_color="#FFFFFF")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


class RecoveryError(Exception):
    """Domain error raised for invalid recovery states or unauthorized handovers."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class RecoveryAgent(BaseAgent):
    """Coordinates deterministic single-use tokens, scannable QR codes, and atomic item recovery."""

    name = "RecoveryAgent"
    role = "Secure Handover & Recovery Coordinator"
    implemented = True
    responsibilities = [
        "Issue cryptographically random (256-bit) single-use recovery tokens only after explicit claim approval.",
        "Store only SHA-256 token hashes in SQLite and render scannable QR PNGs on issuance.",
        "Validate expiry, revocation, authorization, and single-use constraints on scan or paste.",
        "Atomically confirm handover, update items and dashboard metrics, and prevent double redemption.",
    ]

    def __init__(self) -> None:
        self.notification_agent = NotificationAgent()

    def _log_recovery_event(
        self,
        db: Session,
        *,
        investigation_id: str,
        action: str,
        status: str,
        summary: str | None = None,
        error_message: str | None = None,
        commit: bool = False,
    ) -> None:
        now = utc_now()
        entry = AgentLog(
            investigation_id=investigation_id,
            agent_name=self.name,
            action=action,
            status=status,
            started_at=now,
            completed_at=now,
            duration_ms=1,
            output_summary=summary,
            error_message=error_message,
        )
        db.add(entry)
        if commit:
            db.commit()

    def issue_token_for_claim(
        self,
        db: Session,
        *,
        claim: OwnershipClaim,
        regenerate: bool = False,
    ) -> tuple[RecoveryToken, str, str]:
        """Issue or regenerate a hashed 256-bit recovery token and scannable QR code PNG.

        Returns (RecoveryToken row, raw_token, qr_image_data_url).
        Raw token MUST NEVER be logged or persisted in plain text.
        """
        if claim.claim_status not in ("approved", "recovery_ready"):
            raise RecoveryError(
                "Recovery token cannot be issued before authorized claim approval.",
                status_code=400,
            )

        found_item = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
        lost_item = db.query(LostItem).filter(LostItem.id == claim.lost_item_id).first()
        if not found_item or not lost_item:
            raise RecoveryError("Associated lost or found item no longer exists.", status_code=404)
        if found_item.status == "Recovered" or lost_item.status == "Recovered":
            raise RecoveryError("This item has already been marked Recovered.", status_code=409)

        # Ensure no other conflicting approved/recovery_ready/recovered claim exists on this found item
        conflicting = (
            db.query(OwnershipClaim)
            .filter(
                OwnershipClaim.found_item_id == claim.found_item_id,
                OwnershipClaim.id != claim.id,
                OwnershipClaim.claim_status.in_(["approved", "recovery_ready", "recovered"]),
            )
            .first()
        )
        if conflicting:
            raise RecoveryError(
                "Another approved or recovered claim already holds custody of this physical item.",
                status_code=409,
            )

        now = utc_now()
        active_tokens = (
            db.query(RecoveryToken)
            .filter(
                RecoveryToken.claim_id == claim.id,
                RecoveryToken.revoked_at.is_(None),
                RecoveryToken.used_at.is_(None),
            )
            .all()
        )
        if active_tokens and not regenerate:
            # Never reissue without revoking previous active token cleanly
            regenerate = True

        for old_tok in active_tokens:
            old_tok.revoked_at = now
            old_tok.revoked_reason = "Regenerated by authorized claimant"

        # 256 bits of CSPRNG entropy (32 random bytes -> 43 URL-safe chars)
        raw_token = secrets.token_urlsafe(32)
        token_digest = hash_recovery_token(raw_token)
        expires_at = now + timedelta(minutes=settings.RECOVERY_TOKEN_EXPIRE_MINUTES)

        token_row = RecoveryToken(
            claim_id=claim.id,
            match_id=claim.match_id,
            found_item_id=claim.found_item_id,
            approved_user_id=claim.claimant_id,
            token_hash=token_digest,
            token_prefix=raw_token[:6],
            expires_at=expires_at,
        )
        db.add(token_row)

        if claim.claim_status == "approved":
            claim.claim_status = "recovery_ready"

        match_row = db.query(Match).filter(Match.id == claim.match_id).first()
        inv_id = (match_row.investigation_id if match_row and match_row.investigation_id else None) or f"CLAIM-{claim.id}"
        self._log_recovery_event(
            db,
            investigation_id=inv_id,
            action="Recovery token regenerated" if active_tokens else "Recovery authorization generated",
            status="completed",
            summary=f"Issued single-use hashed recovery credential for CLAIM-{claim.id} (expires in {settings.RECOVERY_TOKEN_EXPIRE_MINUTES}m).",
        )

        # Safe notifications without raw token text
        self.notification_agent.notify_event(
            db,
            user_id=claim.claimant_id,
            notification_type="recovery_ready",
            title=f"Recovery QR Code Ready (CLAIM-{claim.id})",
            message=(
                f"Your recovery QR code for '{found_item.item_name}' is ready. "
                f"Present it to the custodian before expiration."
            ),
            related_entity_id=f"claim:{claim.id}:qr:{token_digest[:10]}",
            deduplicate=True,
            commit=False,
        )
        if claim.finder_id != claim.claimant_id:
            self.notification_agent.notify_event(
                db,
                user_id=claim.finder_id,
                notification_type="recovery_ready",
                title=f"Handover Ready for {found_item.item_name}",
                message=(
                    f"A secure single-use recovery code was issued to the approved claimant for CLAIM-{claim.id}. "
                    f"Validate their QR code during physical handover."
                ),
                related_entity_id=f"claim:{claim.id}:finder_qr:{token_digest[:10]}",
                deduplicate=True,
                commit=False,
            )

        db.commit()
        db.refresh(token_row)

        qr_data_url = build_qr_data_url(raw_token)
        return token_row, raw_token, qr_data_url

    def revoke_active_tokens(
        self, db: Session, *, claim: OwnershipClaim, reason: str = "Revoked by authorized user"
    ) -> int:
        now = utc_now()
        active_tokens = (
            db.query(RecoveryToken)
            .filter(
                RecoveryToken.claim_id == claim.id,
                RecoveryToken.revoked_at.is_(None),
                RecoveryToken.used_at.is_(None),
            )
            .all()
        )
        for tok in active_tokens:
            tok.revoked_at = now
            tok.revoked_reason = reason[:160]
        if active_tokens:
            match_row = db.query(Match).filter(Match.id == claim.match_id).first()
            inv_id = (match_row.investigation_id if match_row and match_row.investigation_id else None) or f"CLAIM-{claim.id}"
            self._log_recovery_event(
                db,
                investigation_id=inv_id,
                action="Recovery token revoked",
                status="completed",
                summary=f"Revoked {len(active_tokens)} active token(s) for CLAIM-{claim.id}.",
            )
            db.commit()
        return len(active_tokens)

    @staticmethod
    def _assert_scanner_authorized(claim: OwnershipClaim, scanner: User) -> None:
        """Enforce non-claimant custodian/admin authorization for token redemption."""
        if scanner.id == claim.claimant_id:
            raise RecoveryError(
                "Claimants cannot self-redeem their own recovery token. Only the finder or administrator may confirm handover.",
                status_code=403,
            )
        if scanner.role != "admin" and scanner.id != claim.finder_id:
            raise RecoveryError(
                "You are not authorized to validate recovery handover for this item.",
                status_code=403,
            )

    @staticmethod
    def _assert_token_active(token_row: RecoveryToken, claim: OwnershipClaim) -> None:
        """Verify recovery token and claim eligibility states cleanly."""
        if token_row.revoked_at is not None:
            raise RecoveryError("Recovery token has been revoked.", status_code=400)
        if token_row.used_at is not None:
            raise RecoveryError("Recovery token has already been used.", status_code=409)
        exp = _as_utc(token_row.expires_at)
        if exp is None or exp <= utc_now():
            raise RecoveryError(
                "Recovery token has expired. Ask the claimant to regenerate a fresh QR code.",
                status_code=400,
            )
        if claim.claim_status == "recovered":
            raise RecoveryError("This ownership claim has already been recovered.", status_code=409)
        if claim.claim_status not in ("approved", "recovery_ready"):
            raise RecoveryError(
                f"Claim status '{claim.claim_status}' is not eligible for recovery handover.",
                status_code=400,
            )

    def _validate_token_internal(
        self, db: Session, *, raw_token: str, scanner: User
    ) -> tuple[RecoveryToken, OwnershipClaim, LostItem, FoundItem, Match]:
        if not raw_token or len(raw_token.strip()) < 16:
            raise RecoveryError("Invalid recovery token format.", status_code=400)

        digest = hash_recovery_token(raw_token)
        token_row = (
            db.query(RecoveryToken)
            .filter(RecoveryToken.token_hash == digest)
            .first()
        )
        if not token_row:
            raise RecoveryError("Recovery token is invalid or unrecognized.", status_code=404)

        claim = (
            db.query(OwnershipClaim)
            .filter(OwnershipClaim.id == token_row.claim_id)
            .first()
        )
        if not claim:
            raise RecoveryError("Associated ownership claim not found.", status_code=404)

        self._assert_token_active(token_row, claim)
        self._assert_scanner_authorized(claim, scanner)

        found_item = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
        lost_item = db.query(LostItem).filter(LostItem.id == claim.lost_item_id).first()
        match_row = db.query(Match).filter(Match.id == claim.match_id).first()
        if not found_item or not lost_item or not match_row:
            raise RecoveryError("Matched item records are missing.", status_code=404)

        if found_item.status == "Recovered" or lost_item.status == "Recovered":
            raise RecoveryError("This item has already been recovered.", status_code=409)

        return token_row, claim, lost_item, found_item, match_row

    def validate_for_preview(
        self, db: Session, *, raw_token: str, scanner: User
    ) -> dict[str, object]:
        """Validate token and return safe handover preview details WITHOUT consuming token."""
        token_row, claim, lost_item, found_item, match_row = self._validate_token_internal(
            db, raw_token=raw_token, scanner=scanner
        )
        claimant = db.query(User).filter(User.id == claim.claimant_id).first()
        inv_id = match_row.investigation_id or f"CLAIM-{claim.id}"
        self._log_recovery_event(
            db,
            investigation_id=inv_id,
            action="Recovery token validated",
            status="completed",
            summary=f"Token preview validated by user #{scanner.id} for CLAIM-{claim.id}.",
            commit=True,
        )
        return {
            "valid": True,
            "claim_id": claim.id,
            "match_id": match_row.id,
            "found_item_id": found_item.id,
            "lost_item_id": lost_item.id,
            "item_name": found_item.item_name,
            "category": found_item.category,
            "found_location": found_item.found_location,
            "storage_location": found_item.storage_location,
            "claimant_name": claimant.full_name if claimant else "Approved Claimant",
            "claimant_email": claimant.email if claimant else "",
            "expires_at": token_row.expires_at,
            "claim_status": claim.claim_status,
        }

    def confirm_handover(
        self, db: Session, *, raw_token: str, custodian: User
    ) -> dict[str, object]:
        """Atomically consume recovery token, recover items, close competing claims, and notify parties."""
        token_row, claim, lost_item, found_item, match_row = self._validate_token_internal(
            db, raw_token=raw_token, scanner=custodian
        )
        now = utc_now()

        # Conditional atomic update prevents race conditions / concurrent double redemption
        updated_rows = (
            db.query(RecoveryToken)
            .filter(
                RecoveryToken.id == token_row.id,
                RecoveryToken.used_at.is_(None),
                RecoveryToken.revoked_at.is_(None),
            )
            .update(
                {"used_at": now, "confirmed_by": custodian.id},
                synchronize_session=False,
            )
        )
        if updated_rows != 1:
            db.rollback()
            raise RecoveryError(
                "Recovery token was already redeemed or revoked in a concurrent request.",
                status_code=409,
            )

        # Update claim, items, and match inside single atomic transaction
        claim.claim_status = "recovered"
        claim.recovered_at = now
        lost_item.status = "Recovered"
        found_item.status = "Recovered"
        match_row.status = "Recovered"

        # Revoke any remaining tokens and cancel/close other active competing claims on this found item
        other_tokens = (
            db.query(RecoveryToken)
            .filter(
                RecoveryToken.found_item_id == found_item.id,
                RecoveryToken.id != token_row.id,
                RecoveryToken.revoked_at.is_(None),
                RecoveryToken.used_at.is_(None),
            )
            .all()
        )
        for ot in other_tokens:
            ot.revoked_at = now
            ot.revoked_reason = "Physical item recovered via confirmed handover"

        competing_claims = (
            db.query(OwnershipClaim)
            .filter(
                OwnershipClaim.found_item_id == found_item.id,
                OwnershipClaim.id != claim.id,
                OwnershipClaim.claim_status.notin_(["rejected", "cancelled", "expired", "recovered"]),
            )
            .all()
        )
        for cc in competing_claims:
            cc.claim_status = "cancelled"
            cc.rejection_reason = "Item was recovered by the approved owner."

        inv_id = match_row.investigation_id or f"CLAIM-{claim.id}"
        self._log_recovery_event(
            db,
            investigation_id=inv_id,
            action="Recovery completed",
            status="completed",
            summary=f"Handover confirmed by custodian #{custodian.id}. CLAIM-{claim.id}, LOST-{lost_item.id}, and FOUND-{found_item.id} marked Recovered.",
        )

        # Notifications
        self.notification_agent.notify_event(
            db,
            user_id=claim.claimant_id,
            notification_type="recovered",
            title=f"Item Recovered: {found_item.item_name}",
            message=f"Handover confirmed for CLAIM-{claim.id}. Your item status is now Recovered.",
            related_entity_id=f"claim:{claim.id}:recovered",
            deduplicate=True,
            commit=False,
        )
        if claim.finder_id != claim.claimant_id:
            self.notification_agent.notify_event(
                db,
                user_id=claim.finder_id,
                notification_type="recovered",
                title=f"Recovery Completed: {found_item.item_name}",
                message=f"Handover for CLAIM-{claim.id} is complete and FOUND-{found_item.id} has been marked Recovered.",
                related_entity_id=f"claim:{claim.id}:finder_recovered",
                deduplicate=True,
                commit=False,
            )

        db.commit()
        db.refresh(claim)

        return {
            "recovered": True,
            "claim_id": claim.id,
            "match_id": match_row.id,
            "lost_item_id": lost_item.id,
            "found_item_id": found_item.id,
            "claim_status": claim.claim_status,
            "recovered_at": claim.recovered_at,
            "confirmed_by": custodian.id,
        }

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Execute structured recovery agent contract."""
        return AgentOutput(
            agent_name=self.name,
            status="completed",
            data={"case_id": agent_input.case_id},
            reasoning_summary="Use issue_token_for_claim, validate_for_preview, and confirm_handover.",
        )


recovery_agent = RecoveryAgent()
