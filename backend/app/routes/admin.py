"""Administrator-only statistics and report management endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.item import FoundItem, LostItem
from app.models.user import User
from app.models.workflow import Match, OwnershipClaim
from app.routes.reports import _found_to_combined, _lost_to_combined, explore_reports
from app.schemas.report import AdminStatsResponse, PaginatedReportsResponse
from app.utils.security import require_admin

router = APIRouter(prefix="/admin", tags=["Administrator"])


@router.get("/stats", response_model=AdminStatsResponse)
def get_admin_stats(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Return real database-derived statistics (admin role required)."""
    total_users = db.query(func.count(User.id)).scalar() or 0
    total_lost = db.query(func.count(LostItem.id)).scalar() or 0
    total_found = db.query(func.count(FoundItem.id)).scalar() or 0
    total_matches = db.query(func.count(Match.id)).scalar() or 0
    total_recoveries = (
        (db.query(func.count(LostItem.id)).filter(LostItem.status == "Recovered").scalar() or 0)
        + (db.query(func.count(FoundItem.id)).filter(FoundItem.status == "Recovered").scalar() or 0)
    )
    active_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(OwnershipClaim.claim_status.notin_(["rejected", "cancelled", "expired", "recovered"]))
        .scalar()
        or 0
    )
    pending_verification_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(OwnershipClaim.claim_status.in_(["pending_verification", "verification_in_progress", "verification_failed"]))
        .scalar()
        or 0
    )
    pending_review_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(OwnershipClaim.claim_status.in_(["verification_passed", "awaiting_review"]))
        .scalar()
        or 0
    )
    approved_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(OwnershipClaim.claim_status.in_(["approved", "recovery_ready"]))
        .scalar()
        or 0
    )
    completed_recoveries = (
        db.query(func.count(OwnershipClaim.id))
        .filter(OwnershipClaim.claim_status == "recovered")
        .scalar()
        or 0
    )

    recent_lost = [
        _lost_to_combined(item)
        for item in db.query(LostItem).order_by(LostItem.created_at.desc()).limit(5).all()
    ]
    recent_found = [
        _found_to_combined(item)
        for item in db.query(FoundItem).order_by(FoundItem.created_at.desc()).limit(5).all()
    ]
    recent_reports = sorted(
        recent_lost + recent_found, key=lambda r: r.created_at, reverse=True
    )[:10]

    return AdminStatsResponse(
        total_users=total_users,
        total_lost_reports=total_lost,
        total_found_reports=total_found,
        total_matches=total_matches,
        total_recoveries=total_recoveries,
        active_claims=active_claims,
        pending_verification_claims=pending_verification_claims,
        pending_review_claims=pending_review_claims,
        approved_claims=approved_claims,
        completed_recoveries=completed_recoveries,
        recent_reports=recent_reports,
    )


@router.get("/reports", response_model=PaginatedReportsResponse)
def list_admin_reports(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Return paginated reports for administrator review (admin role required)."""
    return explore_reports(
        item_type="all",
        page=page,
        page_size=page_size,
        db=db,
    )
