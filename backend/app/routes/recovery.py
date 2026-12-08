"""Recovery QR issuance, revocation, validation, and atomic handover confirmation endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.agents.recovery_agent import RecoveryError, recovery_agent
from app.database import get_db
from app.models.item import FoundItem
from app.models.user import User
from app.models.workflow import OwnershipClaim, RecoveryToken
from app.schemas.ai import (
    MatchReportSummary,
    RecoveryConfirmResponse,
    RecoveryStatusResponse,
    RecoveryTokenActionRequest,
    RecoveryTokenIssueResponse,
    RecoveryValidateResponse,
)
from app.utils.image_storage import build_image_url
from app.utils.security import get_current_user

router = APIRouter(tags=["Secure QR Recovery"])


def _get_claim_or_404(db: Session, claim_id: int) -> OwnershipClaim:
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ownership claim not found."
        )
    return claim


def _issue_for_claim(
    claim_id: int,
    regenerate: bool,
    response: Response,
    current_user: User,
    db: Session,
) -> RecoveryTokenIssueResponse:
    claim = _get_claim_or_404(db, claim_id)
    if claim.claimant_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the approved claimant can generate or view their recovery QR pass.",
        )

    found = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
    if not found:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Found item missing."
        )

    try:
        token_row, raw_token, qr_data_url = recovery_agent.issue_token_for_claim(
            db, claim=claim, regenerate=regenerate
        )
    except RecoveryError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"

    return RecoveryTokenIssueResponse(
        claim_id=claim.id,
        match_id=claim.match_id,
        claim_status=claim.claim_status,
        recovery_token=raw_token,
        qr_code_data_url=qr_data_url,
        expires_at=token_row.expires_at,
        storage_location=found.storage_location,
        found_item=MatchReportSummary(
            id=found.id,
            report_key=f"FOUND-{found.id}",
            type="found",
            item_name=found.item_name,
            category=found.category,
            description=found.description,
            location=found.found_location,
            event_date=found.date_found,
            event_time=found.time_found,
            image_url=build_image_url(found.image_path),
            status=found.status,
        ),
    )


@router.post(
    "/claims/{claim_id}/recovery/generate",
    response_model=RecoveryTokenIssueResponse,
)
def generate_recovery_token(
    claim_id: int,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Issue a cryptographically random single-use recovery token and QR PNG (Cache-Control: no-store)."""
    return _issue_for_claim(claim_id, False, response, current_user, db)


@router.post(
    "/claims/{claim_id}/recovery/regenerate",
    response_model=RecoveryTokenIssueResponse,
)
def regenerate_recovery_token(
    claim_id: int,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke previous active tokens and issue a fresh recovery token and QR PNG."""
    return _issue_for_claim(claim_id, True, response, current_user, db)


@router.get(
    "/claims/{claim_id}/recovery/status",
    response_model=RecoveryStatusResponse,
)
def get_recovery_status(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return safe recovery token metadata without ever exposing the raw token or hash."""
    claim = _get_claim_or_404(db, claim_id)
    if current_user.role != "admin" and current_user.id not in (claim.claimant_id, claim.finder_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to inspect recovery status for this claim.",
        )

    latest = (
        db.query(RecoveryToken)
        .filter(RecoveryToken.claim_id == claim.id)
        .order_by(RecoveryToken.id.desc())
        .first()
    )
    found = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
    has_active = bool(
        latest and latest.revoked_at is None and latest.used_at is None
    )
    return RecoveryStatusResponse(
        claim_id=claim.id,
        claim_status=claim.claim_status,
        has_active_token=has_active,
        token_prefix=latest.token_prefix if latest else None,
        expires_at=latest.expires_at if latest else None,
        used_at=latest.used_at if latest else None,
        revoked_at=latest.revoked_at if latest else None,
        recovered_at=claim.recovered_at,
        storage_location=(
            found.storage_location
            if found and claim.claim_status in ("approved", "recovery_ready", "recovered")
            else None
        ),
    )


@router.post("/claims/{claim_id}/recovery/revoke")
def revoke_recovery_token(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Explicitly revoke active recovery tokens for an authorized claim."""
    claim = _get_claim_or_404(db, claim_id)
    if current_user.role != "admin" and current_user.id not in (claim.claimant_id, claim.finder_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to revoke recovery tokens for this claim.",
        )
    revoked = recovery_agent.revoke_active_tokens(
        db, claim=claim, reason=f"Revoked by user #{current_user.id}"
    )
    return {"revoked_count": revoked, "claim_id": claim.id}


@router.post("/recovery/validate", response_model=RecoveryValidateResponse)
def validate_recovery_token(
    payload: RecoveryTokenActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Validate a scanned/pasted recovery token and preview handover details without consuming it."""
    try:
        details = recovery_agent.validate_for_preview(
            db, raw_token=payload.token, scanner=current_user
        )
    except RecoveryError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return RecoveryValidateResponse(**details)


@router.post("/recovery/confirm", response_model=RecoveryConfirmResponse)
def confirm_recovery_handover(
    payload: RecoveryTokenActionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Atomically consume recovery token and mark claim and reports as Recovered."""
    try:
        outcome = recovery_agent.confirm_handover(
            db, raw_token=payload.token, custodian=current_user
        )
    except RecoveryError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return RecoveryConfirmResponse(**outcome)
