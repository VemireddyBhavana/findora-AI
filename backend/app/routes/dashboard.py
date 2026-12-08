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
    AgentExecutionStatItem,
    CategoryCountItem,
    DashboardStatsResponse,
    InvestigationStatusItem,
    MatchScoreBucketItem,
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
    total_claims = db.query(func.count(OwnershipClaim.id)).scalar() or 0
    recovery_rate = (
        round((completed_recoveries * 100.0) / total_claims, 1)
        if total_claims > 0
        else None
    )

    inv_status_distribution = [
        InvestigationStatusItem(status=st or "unknown", count=cnt)
        for st, cnt in (
            db.query(Investigation.investigation_status, func.count(Investigation.id))
            .group_by(Investigation.investigation_status)
            .all()
        )
    ]

    match_scores = [row[0] for row in db.query(Match.overall_score).all() if row[0] is not None]
    b_strong = sum(1 for s in match_scores if s >= 85.0)
    b_possible = sum(1 for s in match_scores if 65.0 <= s < 85.0)
    b_low = sum(1 for s in match_scores if s < 65.0)
    match_score_distribution = (
        [
            MatchScoreBucketItem(bucket="85-100% Strong", count=b_strong),
            MatchScoreBucketItem(bucket="65-84% Possible", count=b_possible),
            MatchScoreBucketItem(bucket="<65% Low", count=b_low),
        ]
        if match_scores
        else []
    )

    agent_stat_rows: dict[str, dict[str, list[int] | int]] = {}
    for row in db.query(AgentLog.agent_name, AgentLog.status, AgentLog.duration_ms).all():
        entry = agent_stat_rows.setdefault(
            row.agent_name, {"total": 0, "completed": 0, "failed": 0, "durations": []}
        )
        entry["total"] += 1
        if row.status == "completed":
            entry["completed"] += 1
        elif row.status == "failed":
            entry["failed"] += 1
        if row.duration_ms is not None and row.duration_ms > 0:
            entry["durations"].append(row.duration_ms)
    agent_execution_stats = [
        AgentExecutionStatItem(
            agent_name=name,
            total_runs=vals["total"],
            completed_runs=vals["completed"],
            failed_runs=vals["failed"],
            avg_duration_ms=(
                round(sum(vals["durations"]) / len(vals["durations"]))
                if vals["durations"]
                else None
            ),
        )
        for name, vals in sorted(agent_stat_rows.items())
    ]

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
        total_claims=total_claims,
        active_claims=active_claims,
        pending_verification_claims=pending_verification_claims,
        pending_review_claims=pending_review_claims,
        approved_claims=approved_claims,
        completed_recoveries=completed_recoveries,
        recovery_rate=recovery_rate,
        category_distribution=category_distribution,
        activity_over_time=activity_over_time,
        investigation_status_distribution=inv_status_distribution,
        match_score_distribution=match_score_distribution,
        agent_execution_stats=agent_execution_stats,
        recent_reports=recent_reports,
        recent_ai_activity=[AgentLogResponse.model_validate(log) for log in recent_logs],
    )
