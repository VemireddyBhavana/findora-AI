"""Ownership claims, confidential verification challenges, and human review endpoints."""

import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.agents.notification_agent import NotificationAgent
from app.agents.verification_agent import verification_agent
from app.config import settings
from app.database import get_db
from app.models.item import ConfidentialOwnershipDetail, FoundItem, LostItem
from app.models.user import User
from app.models.workflow import (
    AgentLog,
    Match,
    OwnershipClaim,
    VerificationChallenge,
)
from app.schemas.ai import (
    ClaimApproveRequest,
    ClaimCreateRequest,
    ClaimRejectRequest,
    ClaimResponse,
    ClaimReviewRequest,
    MatchReportSummary,
    PublicQuestionItem,
    VerificationChallengePublicResponse,
    VerificationSubmitRequest,
    VerificationSubmitResponse,
)
from app.services.gemini_service import GeminiExecutionError
from app.utils.image_storage import build_image_url
from app.utils.security import get_current_user

router = APIRouter(prefix="/claims", tags=["Ownership Claims & Verification"])

TERMINAL_CLAIM_STATUSES = {"rejected", "cancelled", "expired", "recovered"}
ACTIVE_CLAIM_STATUSES = {
    "pending_verification",
    "verification_in_progress",
    "verification_passed",
    "verification_failed",
    "awaiting_review",
    "approved",
    "recovery_ready",
}
ALLOWED_TRANSITIONS = {
    "pending_verification": {"verification_in_progress", "awaiting_review", "rejected", "cancelled", "expired"},
    "verification_in_progress": {"verification_passed", "verification_failed", "awaiting_review", "rejected", "cancelled", "expired"},
    "verification_passed": {"awaiting_review", "approved", "rejected", "cancelled"},
    "verification_failed": {"verification_in_progress", "awaiting_review", "rejected", "cancelled", "expired"},
    "awaiting_review": {"approved", "rejected", "cancelled", "verification_in_progress"},
    "approved": {"recovery_ready", "recovered", "rejected", "cancelled"},
    "recovery_ready": {"recovered", "rejected", "cancelled"},
    "rejected": set(),
    "cancelled": set(),
    "expired": set(),
    "recovered": set(),
}

_notif_agent = NotificationAgent()


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt


def _transition_claim(claim: OwnershipClaim, target_status: str) -> None:
    if claim.claim_status == target_status:
        return
    allowed = ALLOWED_TRANSITIONS.get(claim.claim_status, set())
    if target_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid claim state transition from '{claim.claim_status}' to '{target_status}'.",
        )
    claim.claim_status = target_status


def _log_claim_event(
    db: Session,
    *,
    investigation_id: str,
    agent_name: str,
    action: str,
    log_status: str,
    duration_ms: int | None = None,
    summary: str | None = None,
    error_message: str | None = None,
    started_at: datetime | None = None,
) -> None:
    now = _utc_now()
    st = started_at or now
    db.add(
        AgentLog(
            investigation_id=investigation_id,
            agent_name=agent_name,
            action=action,
            status=log_status,
            started_at=st,
            completed_at=now,
            duration_ms=duration_ms if duration_ms is not None else max(0, int((now - st).total_seconds() * 1000)),
            output_summary=summary,
            error_message=error_message,
        )
    )


def _get_inv_id(db: Session, claim: OwnershipClaim) -> str:
    match = db.query(Match).filter(Match.id == claim.match_id).first()
    if match and match.investigation_id:
        return match.investigation_id
    return f"CLAIM-{claim.id}"


def _serialize_claims_batch(
    db: Session, claims: list[OwnershipClaim], viewer: User
) -> list[ClaimResponse]:
    """Serialize multiple claims using batch-loaded lookup tables to avoid N+1 queries."""
    if not claims:
        return []
    lost_map = {
        r.id: r
        for r in db.query(LostItem)
        .filter(LostItem.id.in_({c.lost_item_id for c in claims}))
        .all()
    }
    found_map = {
        r.id: r
        for r in db.query(FoundItem)
        .filter(FoundItem.id.in_({c.found_item_id for c in claims}))
        .all()
    }
    match_map = {
        r.id: r
        for r in db.query(Match)
        .filter(Match.id.in_({c.match_id for c in claims}))
        .all()
    }
    user_map = {
        r.id: r
        for r in db.query(User)
        .filter(User.id.in_({c.claimant_id for c in claims}))
        .all()
    }
    challenge_map: dict[int, VerificationChallenge] = {}
    if viewer.role == "admin" or any(
        c.finder_id == viewer.id and c.claimant_id != viewer.id for c in claims
    ):
        for ch in (
            db.query(VerificationChallenge)
            .filter(VerificationChallenge.claim_id.in_({c.id for c in claims}))
            .order_by(VerificationChallenge.id.desc())
            .all()
        ):
            if ch.claim_id is not None and ch.claim_id not in challenge_map:
                challenge_map[ch.claim_id] = ch

    return [
        _serialize_claim(
            db,
            c,
            viewer,
            lost=lost_map.get(c.lost_item_id),
            found=found_map.get(c.found_item_id),
            match=match_map.get(c.match_id),
            claimant_user=user_map.get(c.claimant_id),
            latest_challenge=challenge_map.get(c.id),
            prefetched=True,
        )
        for c in claims
    ]


def _serialize_claim(
    db: Session,
    claim: OwnershipClaim,
    viewer: User,
    *,
    lost: LostItem | None = None,
    found: FoundItem | None = None,
    match: Match | None = None,
    claimant_user: User | None = None,
    latest_challenge: VerificationChallenge | None = None,
    prefetched: bool = False,
) -> ClaimResponse:
    if not prefetched:
        lost = db.query(LostItem).filter(LostItem.id == claim.lost_item_id).first()
        found = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
        match = db.query(Match).filter(Match.id == claim.match_id).first()

    lost_summary = MatchReportSummary(
        id=lost.id if lost else claim.lost_item_id,
        report_key=f"LOST-{claim.lost_item_id}",
        type="lost",
        item_name=lost.item_name if lost else f"Lost Item #{claim.lost_item_id}",
        category=lost.category if lost else "Other",
        description=lost.description if lost else "",
        location=lost.last_seen_location if lost else "",
        event_date=lost.date_lost if lost else "",
        event_time=lost.time_lost if lost else "",
        image_url=build_image_url(lost.image_path) if lost else None,
        status=lost.status if lost else "Unknown",
    )
    found_summary = MatchReportSummary(
        id=found.id if found else claim.found_item_id,
        report_key=f"FOUND-{claim.found_item_id}",
        type="found",
        item_name=found.item_name if found else f"Found Item #{claim.found_item_id}",
        category=found.category if found else "Other",
        description=found.description if found else "",
        location=found.found_location if found else "",
        event_date=found.date_found if found else "",
        event_time=found.time_found if found else "",
        image_url=build_image_url(found.image_path) if found else None,
        status=found.status if found else "Unknown",
    )

    is_reviewer = (
        viewer.role == "admin"
        or (viewer.id == claim.finder_id and viewer.id != claim.claimant_id)
    )
    is_authorized_for_storage = is_reviewer or (
        viewer.id == claim.claimant_id
        and claim.claim_status in ("approved", "recovery_ready", "recovered")
    )

    if not prefetched:
        claimant_user = db.query(User).filter(User.id == claim.claimant_id).first()
    conflicting: list[str] = []
    submitted_attempts: list[dict[str, Any]] | None = None
    if is_reviewer:
        if claim.conflicting_evidence_json:
            try:
                conflicting = json.loads(claim.conflicting_evidence_json)
            except (json.JSONDecodeError, TypeError, ValueError):
                conflicting = []
        challenge = (
            latest_challenge
            if prefetched
            else (
                db.query(VerificationChallenge)
                .filter(VerificationChallenge.claim_id == claim.id)
                .order_by(VerificationChallenge.id.desc())
                .first()
            )
        )
        if challenge and challenge.submitted_answers_json:
            try:
                submitted_attempts = json.loads(challenge.submitted_answers_json)
            except (json.JSONDecodeError, TypeError, ValueError):
                submitted_attempts = []

    return ClaimResponse(
        id=claim.id,
        claim_key=f"CLAIM-{claim.id}",
        match_id=claim.match_id,
        lost_item_id=claim.lost_item_id,
        found_item_id=claim.found_item_id,
        claimant_id=claim.claimant_id,
        finder_id=claim.finder_id,
        claim_status=claim.claim_status,
        verification_status=claim.verification_status,
        verification_score=claim.verification_score,
        verification_summary=claim.verification_summary,
        attempt_count=claim.attempt_count,
        max_attempts=settings.VERIFICATION_MAX_ATTEMPTS,
        reviewed_by=claim.reviewed_by,
        reviewed_at=claim.reviewed_at,
        rejection_reason=claim.rejection_reason,
        review_notes=claim.review_notes,
        created_at=claim.created_at,
        updated_at=claim.updated_at,
        recovered_at=claim.recovered_at,
        lost_item=lost_summary,
        found_item=found_summary,
        match_score=float(match.overall_score) if match and match.overall_score is not None else None,
        investigation_id=match.investigation_id if match else None,
        claimant_name=claimant_user.full_name if claimant_user else None,
        claimant_email=claimant_user.email if is_reviewer and claimant_user else None,
        conflicting_evidence=conflicting,
        submitted_attempts=submitted_attempts,
        storage_location=found.storage_location if (found and is_authorized_for_storage) else None,
    )


def _assert_claim_participant_or_admin(claim: OwnershipClaim, user: User) -> None:
    if user.role == "admin":
        return
    if user.id in (claim.claimant_id, claim.finder_id):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to access this ownership claim.",
    )


def _assert_claim_reviewer(claim: OwnershipClaim, user: User) -> None:
    if user.id == claim.claimant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Claimants cannot review or approve their own ownership claims.",
        )
    if user.role != "admin" and user.id != claim.finder_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the found-item custodian or administrator may review this claim.",
        )


@router.post("", response_model=ClaimResponse, status_code=status.HTTP_201_CREATED)
def create_ownership_claim(
    payload: ClaimCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Initiate an authenticated ownership claim on an eligible matched lost report."""
    match = db.query(Match).filter(Match.id == payload.match_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found.")

    lost = db.query(LostItem).filter(LostItem.id == match.lost_item_id).first()
    found = db.query(FoundItem).filter(FoundItem.id == match.found_item_id).first()
    if not lost or not found:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Associated lost or found report no longer exists.",
        )

    if lost.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the lost-item report owner may initiate an ownership claim.",
        )

    if found.user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot claim a found-item report that you submitted yourself.",
        )

    if found.status == "Recovered" or lost.status == "Recovered" or match.status == "Recovered":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This item has already been recovered.",
        )

    if found.status in ("Closed", "Deleted", "Invalid") or lost.status in ("Closed", "Deleted", "Invalid"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Closed or inactive reports are not eligible for claims.",
        )

    existing_active = (
        db.query(OwnershipClaim)
        .filter(
            OwnershipClaim.match_id == match.id,
            OwnershipClaim.claimant_id == current_user.id,
            OwnershipClaim.claim_status.notin_(TERMINAL_CLAIM_STATUSES),
        )
        .first()
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An active claim (CLAIM-{existing_active.id}) already exists for this match.",
        )

    other_approved = (
        db.query(OwnershipClaim)
        .filter(
            OwnershipClaim.found_item_id == found.id,
            OwnershipClaim.claim_status.in_(["approved", "recovery_ready", "recovered"]),
        )
        .first()
    )
    if other_approved:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another claim has already been approved for this found item.",
        )

    claim = OwnershipClaim(
        match_id=match.id,
        lost_item_id=lost.id,
        found_item_id=found.id,
        claimant_id=current_user.id,
        finder_id=found.user_id,
        claim_status="pending_verification",
        verification_status="not_started",
        attempt_count=0,
    )
    try:
        db.add(claim)
        db.commit()
        db.refresh(claim)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate active claim rejected.",
        ) from exc

    inv_id = match.investigation_id or f"CLAIM-{claim.id}"
    _log_claim_event(
        db,
        investigation_id=inv_id,
        agent_name="VerificationAgent",
        action=f"Ownership claim initiated (CLAIM-{claim.id})",
        log_status="completed",
        summary=f"Claimant #{current_user.id} opened CLAIM-{claim.id} for MATCH-{match.id}.",
    )

    _notif_agent.notify_event(
        db,
        user_id=current_user.id,
        notification_type="claim_initiated",
        title=f"Ownership Claim Created (CLAIM-{claim.id})",
        message=f"Your ownership claim for '{found.item_name}' is open. Complete confidential verification next.",
        related_entity_id=f"claim:{claim.id}:created",
        deduplicate=True,
        commit=False,
    )
    _notif_agent.notify_event(
        db,
        user_id=found.user_id,
        notification_type="claim_initiated",
        title=f"New Ownership Claim for {found.item_name}",
        message=f"A claimant initiated CLAIM-{claim.id} on MATCH-{match.id}. They must complete AI verification before review.",
        related_entity_id=f"claim:{claim.id}:finder_created",
        deduplicate=True,
        commit=False,
    )
    db.commit()
    return _serialize_claim(db, claim, current_user)


# NOTE: Register static routes (/me, /review) BEFORE dynamic /{claim_id} route.


@router.get("/me", response_model=list[ClaimResponse])
def list_my_claims(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return claims initiated by the authenticated claimant."""
    rows = (
        db.query(OwnershipClaim)
        .filter(OwnershipClaim.claimant_id == current_user.id)
        .order_by(OwnershipClaim.created_at.desc())
        .all()
    )
    return _serialize_claims_batch(db, rows, current_user)


@router.get("/review", response_model=list[ClaimResponse])
def list_claims_for_review(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return claims this user is authorized to review (found-item owner or admin)."""
    q = db.query(OwnershipClaim).filter(OwnershipClaim.claimant_id != current_user.id)
    if current_user.role != "admin":
        q = q.filter(OwnershipClaim.finder_id == current_user.id)
    rows = q.order_by(OwnershipClaim.updated_at.desc()).all()
    return _serialize_claims_batch(db, rows, current_user)


@router.get("", response_model=list[ClaimResponse])
def list_accessible_claims(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all claims visible to the user (as claimant, finder, or admin)."""
    q = db.query(OwnershipClaim)
    if current_user.role != "admin":
        q = q.filter(
            (OwnershipClaim.claimant_id == current_user.id)
            | (OwnershipClaim.finder_id == current_user.id)
        )
    rows = q.order_by(OwnershipClaim.updated_at.desc()).all()
    return _serialize_claims_batch(db, rows, current_user)


@router.get("/{claim_id}", response_model=ClaimResponse)
def get_claim_detail(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return claim details for an authorized claimant, finder, or administrator."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    _assert_claim_participant_or_admin(claim, current_user)
    return _serialize_claim(db, claim, current_user)


@router.post("/{claim_id}/cancel", response_model=ClaimResponse)
def cancel_claim(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow claimant or administrator to cancel a non-terminal ownership claim."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    if claim.claimant_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the claimant or administrator may cancel this claim.",
        )
    if claim.claim_status in ("recovered", "rejected", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel claim in '{claim.claim_status}' status.",
        )

    _transition_claim(claim, "cancelled")
    _log_claim_event(
        db,
        investigation_id=_get_inv_id(db, claim),
        agent_name="HumanReviewer",
        action=f"Claim cancelled (CLAIM-{claim.id})",
        log_status="completed",
        summary=f"CLAIM-{claim.id} cancelled by user #{current_user.id}.",
    )
    db.commit()
    db.refresh(claim)
    return _serialize_claim(db, claim, current_user)


# ---------------------------------------------------------------------------
# Confidential Verification Challenge Endpoints
# ---------------------------------------------------------------------------


def _serialize_challenge_public(
    challenge: VerificationChallenge, claim: OwnershipClaim
) -> VerificationChallengePublicResponse:
    raw_qs = json.loads(challenge.protected_questions_json) if challenge.protected_questions_json else []
    questions = [
        PublicQuestionItem(
            question_id=q["question_id"],
            question_text=q["question_text"],
            question_type=q.get("question_type", "distinguishing_mark"),
        )
        for q in raw_qs
    ]
    used_attempts = max(challenge.attempt_count, claim.attempt_count)
    remaining = max(0, challenge.max_attempts - used_attempts)
    return VerificationChallengePublicResponse(
        challenge_id=challenge.challenge_id or f"CHG-{challenge.id}",
        claim_id=claim.id,
        match_id=claim.match_id,
        questions=questions,
        attempt_count=used_attempts,
        max_attempts=challenge.max_attempts,
        remaining_attempts=remaining,
        verification_status=challenge.verification_status,
        claim_status=claim.claim_status,
        verification_score=claim.verification_score,
        verification_summary=claim.verification_summary,
        expires_at=challenge.expires_at,
        created_at=challenge.created_at,
    )


@router.post(
    "/{claim_id}/verification/start",
    response_model=VerificationChallengePublicResponse,
)
def start_verification_challenge(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate dynamic non-public verification questions via Gemini VerificationAgent."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    if claim.claimant_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the claimant may start ownership verification.",
        )

    if claim.claim_status in ("approved", "recovery_ready", "recovered", "rejected", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Verification cannot start when claim is '{claim.claim_status}'.",
        )

    if claim.attempt_count >= settings.VERIFICATION_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum verification attempts exceeded. Request human manual review instead.",
        )

    # Reuse valid, non-expired pending/active challenge to prevent bypassing attempt limits
    now = _utc_now()
    existing_ch = (
        db.query(VerificationChallenge)
        .filter(
            VerificationChallenge.claim_id == claim.id,
            VerificationChallenge.verification_status.in_(["pending", "in_progress", "failed"]),
        )
        .order_by(VerificationChallenge.id.desc())
        .first()
    )
    if existing_ch:
        exp = _as_utc(existing_ch.expires_at)
        if exp and exp > now:
            return _serialize_challenge_public(existing_ch, claim)
        if existing_ch.verification_status != "expired":
            existing_ch.verification_status = "expired"
            db.commit()

    lost = db.query(LostItem).filter(LostItem.id == claim.lost_item_id).first()
    found = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
    if not lost or not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Matched reports missing.")

    conf_detail = (
        db.query(ConfidentialOwnershipDetail)
        .filter(ConfidentialOwnershipDetail.found_item_id == found.id)
        .first()
    )

    started_at = _utc_now()
    inv_id = _get_inv_id(db, claim)
    _log_claim_event(
        db,
        investigation_id=inv_id,
        agent_name="VerificationAgent",
        action=f"Verification started for CLAIM-{claim.id}",
        log_status="running",
        started_at=started_at,
    )
    db.commit()

    lost_public = {
        "item_name": lost.item_name,
        "category": lost.category,
        "description": lost.description,
        "colour": lost.colour,
        "brand": lost.brand,
        "last_seen_location": lost.last_seen_location,
    }
    found_public = {
        "item_name": found.item_name,
        "category": found.category,
        "description": found.description,
        "found_location": found.found_location,
        "item_condition": found.item_condition,
    }

    try:
        gen_result, duration_ms = verification_agent.generate_questions(
            lost_public=lost_public,
            lost_private_features=lost.distinguishing_features,
            found_public=found_public,
            confidential_details=conf_detail.confidential_details if conf_detail else None,
        )
    except GeminiExecutionError as exc:
        _log_claim_event(
            db,
            investigation_id=inv_id,
            agent_name="VerificationAgent",
            action=f"Verification failed to start for CLAIM-{claim.id}",
            log_status="failed",
            started_at=started_at,
            error_message=exc.message,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"AI Verification service is temporarily unavailable: {exc.message}",
        ) from exc

    if not gen_result.sufficient_evidence or not gen_result.questions:
        _transition_claim(claim, "awaiting_review")
        claim.verification_status = "manual_review_required"
        claim.verification_summary = (
            gen_result.insufficient_reason
            or "Private confidential details are insufficient for AI questioning; escalated to manual review."
        )
        ch = VerificationChallenge(
            challenge_id=f"CHG-{uuid.uuid4().hex[:10].upper()}",
            claim_id=claim.id,
            match_id=claim.match_id,
            claimant_id=claim.claimant_id,
            protected_questions_json="[]",
            protected_answers_json="[]",
            attempt_count=claim.attempt_count,
            max_attempts=settings.VERIFICATION_MAX_ATTEMPTS,
            verification_status="manual_review_required",
            expires_at=now + timedelta(minutes=settings.VERIFICATION_CHALLENGE_EXPIRE_MINUTES),
        )
        db.add(ch)
        _log_claim_event(
            db,
            investigation_id=inv_id,
            agent_name="VerificationAgent",
            action=f"Manual review required for CLAIM-{claim.id}",
            log_status="completed",
            started_at=started_at,
            duration_ms=duration_ms,
            summary="Insufficient confidential evidence for challenge; escalated to human review.",
        )
        _notif_agent.notify_event(
            db,
            user_id=claim.finder_id,
            notification_type="review_required",
            title=f"Manual Claim Review Required (CLAIM-{claim.id})",
            message=f"CLAIM-{claim.id} requires human review because automated confidential evidence was limited.",
            related_entity_id=f"claim:{claim.id}:manual_review",
            deduplicate=True,
            commit=False,
        )
        db.commit()
        db.refresh(ch)
        return _serialize_challenge_public(ch, claim)

    public_qs = [
        {
            "question_id": q.question_id,
            "question_text": q.question_text,
            "question_type": q.question_type,
        }
        for q in gen_result.questions
    ]
    protected_refs = [
        {
            "question_id": q.question_id,
            "private_evidence_reference": q.private_evidence_reference,
            "evaluation_criteria": q.evaluation_criteria,
        }
        for q in gen_result.questions
    ]

    ch = VerificationChallenge(
        challenge_id=f"CHG-{uuid.uuid4().hex[:10].upper()}",
        claim_id=claim.id,
        match_id=claim.match_id,
        claimant_id=claim.claimant_id,
        protected_questions_json=json.dumps(public_qs),
        protected_answers_json=json.dumps(protected_refs),
        attempt_count=claim.attempt_count,
        max_attempts=settings.VERIFICATION_MAX_ATTEMPTS,
        verification_status="pending",
        expires_at=now + timedelta(minutes=settings.VERIFICATION_CHALLENGE_EXPIRE_MINUTES),
    )
    db.add(ch)
    if claim.claim_status in ("pending_verification", "verification_failed"):
        _transition_claim(claim, "verification_in_progress")
    claim.verification_status = "pending"

    _log_claim_event(
        db,
        investigation_id=inv_id,
        agent_name="VerificationAgent",
        action=f"Questions generated for CLAIM-{claim.id}",
        log_status="completed",
        started_at=started_at,
        duration_ms=duration_ms,
        summary=f"Generated {len(public_qs)} confidential ownership question(s).",
    )
    _notif_agent.notify_event(
        db,
        user_id=claim.claimant_id,
        notification_type="verification",
        title=f"Verification Questions Ready (CLAIM-{claim.id})",
        message=f"{len(public_qs)} confidential ownership questions are ready. Submit answers before challenge expiration.",
        related_entity_id=f"claim:{claim.id}:challenge:{ch.challenge_id}",
        deduplicate=True,
        commit=False,
    )
    db.commit()
    db.refresh(ch)
    return _serialize_challenge_public(ch, claim)


@router.get(
    "/{claim_id}/verification",
    response_model=VerificationChallengePublicResponse,
)
def get_verification_challenge(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the active verification challenge questions without revealing answers."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    _assert_claim_participant_or_admin(claim, current_user)

    ch = (
        db.query(VerificationChallenge)
        .filter(VerificationChallenge.claim_id == claim.id)
        .order_by(VerificationChallenge.id.desc())
        .first()
    )
    if not ch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No verification challenge created yet for this claim.",
        )

    exp = _as_utc(ch.expires_at)
    if exp and exp <= _utc_now() and ch.verification_status in ("pending", "in_progress"):
        ch.verification_status = "expired"
        db.commit()
    return _serialize_challenge_public(ch, claim)


@router.post(
    "/{claim_id}/verification/submit",
    response_model=VerificationSubmitResponse,
)
def submit_verification_answers(
    claim_id: int,
    payload: VerificationSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluate claimant answers via Gemini without revealing correct answers or confidential hints."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    if claim.claimant_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the claimant may submit verification answers.",
        )

    if claim.claim_status in ("approved", "recovery_ready", "recovered", "rejected", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Claim status '{claim.claim_status}' does not accept verification submissions.",
        )

    ch = (
        db.query(VerificationChallenge)
        .filter(VerificationChallenge.claim_id == claim.id)
        .order_by(VerificationChallenge.id.desc())
        .first()
    )
    if not ch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Start a verification challenge before submitting answers.",
        )

    now = _utc_now()
    exp = _as_utc(ch.expires_at)
    if exp and exp <= now:
        ch.verification_status = "expired"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification challenge has expired. Start a new challenge if attempts remain.",
        )

    if ch.verification_status in ("expired", "manual_review_required"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Challenge status '{ch.verification_status}' cannot be submitted.",
        )

    used_attempts = max(ch.attempt_count, claim.attempt_count)
    if used_attempts >= ch.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum verification attempts reached for this claim.",
        )

    questions = json.loads(ch.protected_questions_json or "[]")
    references = json.loads(ch.protected_answers_json or "[]")
    if not questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active verification questions found on this challenge.",
        )

    found = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
    conf_detail = (
        db.query(ConfidentialOwnershipDetail)
        .filter(ConfidentialOwnershipDetail.found_item_id == claim.found_item_id)
        .first()
        if found
        else None
    )

    started_at = _utc_now()
    inv_id = _get_inv_id(db, claim)
    answer_dicts = [{"question_id": a.question_id, "answer": a.answer} for a in payload.answers]

    try:
        score, verdict, contradictions, eval_payload, duration_ms = verification_agent.evaluate_answers(
            protected_questions=questions,
            protected_references=references,
            confidential_details=conf_detail.confidential_details if conf_detail else None,
            claimant_answers=answer_dicts,
        )
    except GeminiExecutionError as exc:
        # Must NOT consume an attempt if Gemini itself failed
        _log_claim_event(
            db,
            investigation_id=inv_id,
            agent_name="VerificationAgent",
            action=f"Answers evaluation failed for CLAIM-{claim.id}",
            log_status="failed",
            started_at=started_at,
            error_message=exc.message,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Verification evaluation failed because Gemini is unavailable ({exc.message}). Your attempt was not consumed.",
        ) from exc

    # Record attempt and append history (reviewer-visible only)
    new_attempts = used_attempts + 1
    ch.attempt_count = new_attempts
    claim.attempt_count = new_attempts

    history: list[dict[str, Any]] = []
    if ch.submitted_answers_json:
        try:
            history = json.loads(ch.submitted_answers_json)
        except (json.JSONDecodeError, TypeError, ValueError):
            history = []
    history.append(
        {
            "attempt": new_attempts,
            "submitted_at": _utc_now().isoformat(),
            "score": score,
            "verdict": verdict,
            "answers": answer_dicts,
            "question_results": eval_payload.get("question_results", []),
        }
    )
    ch.submitted_answers_json = json.dumps(history)
    ch.last_evaluation_json = json.dumps(eval_payload)
    ch.last_score = score
    ch.verification_status = verdict

    claim.verification_score = score
    claim.verification_summary = eval_payload["summary"]
    claim.conflicting_evidence_json = json.dumps(contradictions)
    claim.verification_status = verdict

    remaining = max(0, ch.max_attempts - new_attempts)
    if verdict == "passed":
        _transition_claim(claim, "awaiting_review")
        safe_claimant_summary = (
            f"Verification alignment recorded ({score:.1f}%). Your claim is now awaiting human review by the custodian or administrator."
        )
    elif verdict == "inconclusive":
        _transition_claim(claim, "awaiting_review")
        safe_claimant_summary = (
            f"Verification inconclusive ({score:.1f}%). Escalated for manual human review."
        )
    else:
        _transition_claim(claim, "verification_failed")
        safe_claimant_summary = (
            f"Insufficient verification alignment ({score:.1f}%). Remaining attempts: {remaining}. "
            "No confidential details can be disclosed."
        )

    _log_claim_event(
        db,
        investigation_id=inv_id,
        agent_name="VerificationAgent",
        action=f"Answers evaluated for CLAIM-{claim.id} ({verdict})",
        log_status="completed",
        started_at=started_at,
        duration_ms=duration_ms,
        summary=f"Attempt {new_attempts}/{ch.max_attempts}: {score:.1f}% ({verdict}).",
    )
    if verdict in ("passed", "inconclusive"):
        _log_claim_event(
            db,
            investigation_id=inv_id,
            agent_name="VerificationAgent",
            action=f"Human review pending for CLAIM-{claim.id}",
            log_status="completed",
            summary=f"Verification score {score:.1f}% awaits authorized human decision.",
        )

    _notif_agent.notify_event(
        db,
        user_id=claim.claimant_id,
        notification_type="verification_submitted",
        title=f"Verification Evaluated (CLAIM-{claim.id})",
        message=safe_claimant_summary,
        related_entity_id=f"claim:{claim.id}:attempt:{new_attempts}",
        deduplicate=True,
        commit=False,
    )
    _notif_agent.notify_event(
        db,
        user_id=claim.finder_id,
        notification_type="review_required",
        title=f"Claim Review Update (CLAIM-{claim.id})",
        message=(
            f"Claimant completed verification attempt {new_attempts}/{ch.max_attempts} "
            f"(score {score:.1f}%, verdict: {verdict}). Inspect Claim Review to decide."
        ),
        related_entity_id=f"claim:{claim.id}:finder_attempt:{new_attempts}",
        deduplicate=True,
        commit=False,
    )

    db.commit()
    return VerificationSubmitResponse(
        claim_id=claim.id,
        challenge_id=ch.challenge_id or f"CHG-{ch.id}",
        claim_status=claim.claim_status,
        verification_status=verdict,
        verification_score=score,
        verification_summary=safe_claimant_summary,
        attempt_count=new_attempts,
        max_attempts=ch.max_attempts,
        remaining_attempts=remaining,
        expires_at=ch.expires_at,
    )


# ---------------------------------------------------------------------------
# Human / Finder / Administrator Review Decisions
# ---------------------------------------------------------------------------


@router.post("/{claim_id}/request-review", response_model=ClaimResponse)
def request_manual_review(
    claim_id: int,
    payload: ClaimReviewRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Escalate an eligible claim to human custodian/admin review."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    _assert_claim_participant_or_admin(claim, current_user)

    if claim.claim_status in ("approved", "recovery_ready", "recovered", "rejected", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot request manual review in '{claim.claim_status}' state.",
        )

    _transition_claim(claim, "awaiting_review")
    if payload and payload.notes:
        claim.review_notes = payload.notes.strip()
    _log_claim_event(
        db,
        investigation_id=_get_inv_id(db, claim),
        agent_name="HumanReviewer",
        action=f"Manual review requested for CLAIM-{claim.id}",
        log_status="completed",
        summary=f"Manual review requested by user #{current_user.id}.",
    )
    _notif_agent.notify_event(
        db,
        user_id=claim.finder_id,
        notification_type="review_required",
        title=f"Manual Review Requested (CLAIM-{claim.id})",
        message=f"Claimant requested human ownership review for CLAIM-{claim.id}.",
        related_entity_id=f"claim:{claim.id}:req_review",
        deduplicate=True,
        commit=False,
    )
    db.commit()
    db.refresh(claim)
    return _serialize_claim(db, claim, current_user)


@router.post("/{claim_id}/approve", response_model=ClaimResponse)
def approve_claim(
    claim_id: int,
    payload: ClaimApproveRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Explicit human decision approving a claim (finder or admin only; never claimant)."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    _assert_claim_reviewer(claim, current_user)

    found = db.query(FoundItem).filter(FoundItem.id == claim.found_item_id).first()
    if not found or found.status == "Recovered":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Found item is already recovered or unavailable.",
        )

    if claim.claim_status not in ("verification_passed", "awaiting_review"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Claim must complete verification or await review before approval (current: '{claim.claim_status}').",
        )

    other_approved = (
        db.query(OwnershipClaim)
        .filter(
            OwnershipClaim.found_item_id == claim.found_item_id,
            OwnershipClaim.id != claim.id,
            OwnershipClaim.claim_status.in_(["approved", "recovery_ready", "recovered"]),
        )
        .first()
    )
    if other_approved:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another claim is already approved for this physical found item.",
        )

    _transition_claim(claim, "approved")
    claim.reviewed_by = current_user.id
    claim.reviewed_at = _utc_now()
    if payload and payload.notes:
        claim.review_notes = payload.notes.strip()

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another claim already holds approval for this item.",
        ) from exc

    inv_id = _get_inv_id(db, claim)
    _log_claim_event(
        db,
        investigation_id=inv_id,
        agent_name="HumanReviewer",
        action=f"Human approval granted for CLAIM-{claim.id}",
        log_status="completed",
        summary=f"Approved by human reviewer #{current_user.id} ({current_user.role}). Recovery QR may now be issued.",
    )
    _notif_agent.notify_event(
        db,
        user_id=claim.claimant_id,
        notification_type="approval",
        title=f"Ownership Claim Approved (CLAIM-{claim.id})",
        message=f"An authorized reviewer approved CLAIM-{claim.id} for '{found.item_name}'. Open Recovery to generate your QR handover pass.",
        related_entity_id=f"claim:{claim.id}:approved",
        deduplicate=True,
        commit=False,
    )
    db.commit()
    db.refresh(claim)
    return _serialize_claim(db, claim, current_user)


@router.post("/{claim_id}/reject", response_model=ClaimResponse)
def reject_claim(
    claim_id: int,
    payload: ClaimRejectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Explicit human decision rejecting an ownership claim (finder or admin only)."""
    claim = db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found.")
    _assert_claim_reviewer(claim, current_user)

    if claim.claim_status in ("recovered", "rejected", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Claim is already in terminal state '{claim.claim_status}'.",
        )

    _transition_claim(claim, "rejected")
    claim.reviewed_by = current_user.id
    claim.reviewed_at = _utc_now()
    claim.rejection_reason = payload.reason.strip()

    inv_id = _get_inv_id(db, claim)
    _log_claim_event(
        db,
        investigation_id=inv_id,
        agent_name="HumanReviewer",
        action=f"Human rejection recorded for CLAIM-{claim.id}",
        log_status="completed",
        summary=f"Rejected by human reviewer #{current_user.id}: {claim.rejection_reason[:160]}",
    )
    _notif_agent.notify_event(
        db,
        user_id=claim.claimant_id,
        notification_type="rejection",
        title=f"Ownership Claim Rejected (CLAIM-{claim.id})",
        message=f"CLAIM-{claim.id} was rejected by the reviewer. Reason: {claim.rejection_reason}",
        related_entity_id=f"claim:{claim.id}:rejected",
        deduplicate=True,
        commit=False,
    )
    db.commit()
    db.refresh(claim)
    return _serialize_claim(db, claim, current_user)
