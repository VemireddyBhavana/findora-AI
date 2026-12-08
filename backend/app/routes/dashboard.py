"""Database-derived dashboard statistics endpoint."""

from collections import defaultdict

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.item import FoundItem, LostItem
from app.models.workflow import AgentLog, Investigation, Match, OwnershipClaim
from app.routes.reports import _found_to_combined, _lost_to_combined
from app.schemas.ai import AgentLogResponse
from app.schemas.report import (
    ActivityTrendItem,
    CategoryCountItem,
    DashboardStatsResponse,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(db: Session = Depends(get_db)):
    """Return real SQLAlchemy-derived counts, investigation stats, charts, and recent activity."""
    total_lost = db.query(func.count(LostItem.id)).scalar() or 0
    total_found = db.query(func.count(FoundItem.id)).scalar() or 0
    total_matches = db.query(func.count(Match.id)).scalar() or 0
    total_recovered = (
        (db.query(func.count(LostItem.id)).filter(LostItem.status == "Recovered").scalar() or 0)
        + (db.query(func.count(FoundItem.id)).filter(FoundItem.status == "Recovered").scalar() or 0)
    )

    active_investigations = (
        db.query(func.count(Investigation.id))
        .filter(Investigation.investigation_status.in_(["queued", "running"]))
        .scalar()
        or 0
    )
    completed_investigations = (
        db.query(func.count(Investigation.id))
        .filter(Investigation.investigation_status == "completed")
        .scalar()
        or 0
    )
    failed_investigations = (
        db.query(func.count(Investigation.id))
        .filter(
            Investigation.investigation_status.in_(["failed", "partially_completed"])
        )
        .scalar()
        or 0
    )

    active_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(
            OwnershipClaim.claim_status.notin_(["rejected", "cancelled", "expired", "recovered"])
        )
        .scalar()
        or 0
    )
    pending_verification_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(
            OwnershipClaim.claim_status.in_(["pending_verification", "verification_in_progress", "verification_failed"])
        )
        .scalar()
        or 0
    )
    pending_review_claims = (
        db.query(func.count(OwnershipClaim.id))
        .filter(
            OwnershipClaim.claim_status.in_(["verification_passed", "awaiting_review"])
        )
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

    cat_map: dict[str, dict[str, int]] = defaultdict(lambda: {"lost": 0, "found": 0})
    for category, count in (
        db.query(LostItem.category, func.count(LostItem.id))
        .group_by(LostItem.category)
        .all()
    ):
        cat_map[category]["lost"] = count
    for category, count in (
        db.query(FoundItem.category, func.count(FoundItem.id))
        .group_by(FoundItem.category)
        .all()
    ):
        cat_map[category]["found"] = count

    category_distribution = [
        CategoryCountItem(category=cat, lost=counts["lost"], found=counts["found"])
        for cat, counts in sorted(cat_map.items())
    ]

    trend_map: dict[str, dict[str, int]] = defaultdict(
        lambda: {"lost": 0, "found": 0, "recovered": 0}
    )
    for row in db.query(LostItem.date_lost, LostItem.status).all():
        trend_map[row.date_lost]["lost"] += 1
        if row.status == "Recovered":
            trend_map[row.date_lost]["recovered"] += 1
    for row in db.query(FoundItem.date_found, FoundItem.status).all():
        trend_map[row.date_found]["found"] += 1
        if row.status == "Recovered":
            trend_map[row.date_found]["recovered"] += 1

    activity_over_time = [
        ActivityTrendItem(
            date=date_key,
            lost=vals["lost"],
            found=vals["found"],
            recovered=vals["recovered"],
        )
        for date_key, vals in sorted(trend_map.items())
    ]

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
    )[:6]

    recent_logs = (
        db.query(AgentLog).order_by(AgentLog.id.desc()).limit(6).all()
    )

    return DashboardStatsResponse(
        total_lost_reports=total_lost,
        total_found_reports=total_found,
        total_ai_matches=total_matches,
        total_recovered_items=total_recovered,
        active_investigations=active_investigations,
        completed_investigations=completed_investigations,
        failed_investigations=failed_investigations,
        active_claims=active_claims,
        pending_verification_claims=pending_verification_claims,
        pending_review_claims=pending_review_claims,
        approved_claims=approved_claims,
        completed_recoveries=completed_recoveries,
        category_distribution=category_distribution,
        activity_over_time=activity_over_time,
        recent_reports=recent_reports,
        recent_ai_activity=[AgentLogResponse.model_validate(log) for log in recent_logs],
    )
