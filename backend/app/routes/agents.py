"""Live multi-agent status endpoint derived from actual agent execution logs."""

from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.agents import (
    ContextAgent,
    MatchingAgent,
    NotificationAgent,
    OrchestratorAgent,
    RecoveryAgent,
    VerificationAgent,
    VisionAgent,
)
from app.database import get_db
from app.models.item import FoundItem, LostItem
from app.models.user import User
from app.models.workflow import AgentLog, Investigation, OwnershipClaim
from app.schemas.ai import AgentStatusItem
from app.utils.security import get_current_user

router = APIRouter(prefix="/agents", tags=["Multi-Agent Status"])

AGENT_CLASSES = [
    ("orchestrator", OrchestratorAgent, "Master Orchestrator"),
    ("vision", VisionAgent, "Vision Agent"),
    ("context", ContextAgent, "Context Agent"),
    ("matching", MatchingAgent, "Matching Agent"),
    ("notification", NotificationAgent, "Notification Agent"),
    ("verification", VerificationAgent, "Verification Agent"),
    ("recovery", RecoveryAgent, "Recovery Agent"),
]


@router.get("/status", response_model=List[AgentStatusItem])
def get_agents_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return real status of all 7 agents from latest authorized investigation logs."""
    # Find most recent investigation accessible to user (or system-wide for admin)
    inv_query = db.query(Investigation).order_by(Investigation.created_at.desc())
    latest_inv = None
    if current_user.role == "admin":
        latest_inv = inv_query.first()
    else:
        my_lost = {r[0] for r in db.query(LostItem.id).filter(LostItem.user_id == current_user.id).all()}
        my_found = {r[0] for r in db.query(FoundItem.id).filter(FoundItem.user_id == current_user.id).all()}
        for inv in inv_query.limit(30).all():
            if (inv.trigger_report_type == "lost" and inv.trigger_report_id in my_lost) or (
                inv.trigger_report_type == "found" and inv.trigger_report_id in my_found
            ):
                latest_inv = inv
                break

    logs_by_agent: dict[str, AgentLog] = {}
    if latest_inv:
        logs = (
            db.query(AgentLog)
            .filter(AgentLog.investigation_id == latest_inv.investigation_id)
            .order_by(AgentLog.id.asc())
            .all()
        )
        for log in logs:
            logs_by_agent[log.agent_name] = log

    # Also inspect latest authorized claim logs (for VerificationAgent / RecoveryAgent fallback)
    claim_q = db.query(OwnershipClaim.id).order_by(OwnershipClaim.updated_at.desc())
    if current_user.role != "admin":
        claim_q = claim_q.filter(
            (OwnershipClaim.claimant_id == current_user.id)
            | (OwnershipClaim.finder_id == current_user.id)
        )
    recent_claim_ids = [f"CLAIM-{row[0]}" for row in claim_q.limit(10).all()]
    if recent_claim_ids:
        claim_logs = (
            db.query(AgentLog)
            .filter(AgentLog.investigation_id.in_(recent_claim_ids))
            .order_by(AgentLog.id.asc())
            .all()
        )
        for log in claim_logs:
            logs_by_agent[log.agent_name] = log

    result: List[AgentStatusItem] = []
    for agent_id, cls, display_name in AGENT_CLASSES:
        instance = cls()
        if not instance.implemented:
            result.append(
                AgentStatusItem(
                    id=agent_id,
                    name=display_name,
                    role=instance.role,
                    implemented=False,
                    status="pending_implementation",
                    responsibility=" ".join(instance.responsibilities[:2]),
                    latest_action="Pending Phase 5 implementation",
                    duration_ms=None,
                    output_summary="Verification and recovery workflows activate in Phase 5.",
                    last_updated=None,
                )
            )
            continue

        latest_log = logs_by_agent.get(instance.name)
        if latest_log:
            result.append(
                AgentStatusItem(
                    id=agent_id,
                    name=display_name,
                    role=instance.role,
                    implemented=True,
                    status=latest_log.status,
                    responsibility=" ".join(instance.responsibilities[:2]),
                    latest_action=latest_log.action,
                    duration_ms=latest_log.duration_ms,
                    output_summary=latest_log.output_summary or latest_log.error_message,
                    last_updated=latest_log.completed_at or latest_log.started_at,
                )
            )
        else:
            result.append(
                AgentStatusItem(
                    id=agent_id,
                    name=display_name,
                    role=instance.role,
                    implemented=True,
                    status="idle",
                    responsibility=" ".join(instance.responsibilities[:2]),
                    latest_action="Idle — awaiting investigation",
                    duration_ms=None,
                    output_summary="No investigations executed yet for your account.",
                    last_updated=None,
                )
            )

    return result
