"""Autonomous investigation status, logs, and retry endpoints."""

from typing import List
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session, sessionmaker

from app.agents.orchestrator import orchestrator_agent
from app.database import get_db
from app.models.item import FoundItem, LostItem
from app.models.user import User
from app.models.workflow import AgentLog, Investigation
from app.schemas.ai import AgentLogResponse, InvestigationResponse
from app.utils.security import get_current_user

router = APIRouter(prefix="/investigations", tags=["AI Investigations"])


def _get_authorized_investigation(
    db: Session, investigation_id: str, current_user: User
) -> tuple[Investigation, str]:
    inv = (
        db.query(Investigation)
        .filter(Investigation.investigation_id == investigation_id)
        .first()
    )
    if not inv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Investigation not found.",
        )

    model_cls = LostItem if inv.trigger_report_type == "lost" else FoundItem
    report = db.query(model_cls).filter(model_cls.id == inv.trigger_report_id).first()
    owner_id = report.user_id if report else inv.triggered_by

    if current_user.role != "admin" and owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this investigation.",
        )
    return inv, (report.item_name if report else f"{inv.trigger_report_type.upper()}-{inv.trigger_report_id}")


@router.get("", response_model=List[InvestigationResponse])
def list_investigations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return investigations owned by the current user (or all for admin)."""
    rows = db.query(Investigation).order_by(Investigation.created_at.desc()).limit(50).all()

    if current_user.role != "admin":
        my_lost_ids = {
            r[0]
            for r in db.query(LostItem.id).filter(LostItem.user_id == current_user.id).all()
        }
        my_found_ids = {
            r[0]
            for r in db.query(FoundItem.id).filter(FoundItem.user_id == current_user.id).all()
        }
        rows = [
            inv
            for inv in rows
            if (inv.trigger_report_type == "lost" and inv.trigger_report_id in my_lost_ids)
            or (inv.trigger_report_type == "found" and inv.trigger_report_id in my_found_ids)
        ]

    lost_names = {
        r.id: r.item_name for r in db.query(LostItem.id, LostItem.item_name).all()
    }
    found_names = {
        r.id: r.item_name for r in db.query(FoundItem.id, FoundItem.item_name).all()
    }

    results: List[InvestigationResponse] = []
    for inv in rows:
        name = (
            lost_names.get(inv.trigger_report_id)
            if inv.trigger_report_type == "lost"
            else found_names.get(inv.trigger_report_id)
        )
        results.append(
            InvestigationResponse(
                id=inv.id,
                investigation_id=inv.investigation_id,
                trigger_report_id=inv.trigger_report_id,
                trigger_report_type=inv.trigger_report_type,
                trigger_report_name=name,
                investigation_status=inv.investigation_status,
                started_at=inv.started_at,
                completed_at=inv.completed_at,
                candidate_count=inv.candidate_count,
                match_count=inv.match_count,
                error_summary=inv.error_summary,
                created_at=inv.created_at,
            )
        )
    return results


@router.get("/{investigation_id}", response_model=InvestigationResponse)
def get_investigation(
    investigation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return a single investigation record (owner or admin only)."""
    inv, report_name = _get_authorized_investigation(db, investigation_id, current_user)
    return InvestigationResponse(
        id=inv.id,
        investigation_id=inv.investigation_id,
        trigger_report_id=inv.trigger_report_id,
        trigger_report_type=inv.trigger_report_type,
        trigger_report_name=report_name,
        investigation_status=inv.investigation_status,
        started_at=inv.started_at,
        completed_at=inv.completed_at,
        candidate_count=inv.candidate_count,
        match_count=inv.match_count,
        error_summary=inv.error_summary,
        created_at=inv.created_at,
    )


@router.get("/{investigation_id}/logs", response_model=List[AgentLogResponse])
def get_investigation_logs(
    investigation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return chronological agent execution logs for an authorized investigation."""
    _get_authorized_investigation(db, investigation_id, current_user)
    logs = (
        db.query(AgentLog)
        .filter(AgentLog.investigation_id == investigation_id)
        .order_by(AgentLog.id.asc())
        .all()
    )
    return [AgentLogResponse.model_validate(entry) for entry in logs]


@router.post("/retry/{investigation_id}", response_model=InvestigationResponse)
def retry_investigation(
    investigation_id: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Safely retry a failed, partially completed, or completed investigation."""
    inv, report_name = _get_authorized_investigation(db, investigation_id, current_user)
    if inv.investigation_status in ("queued", "running"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Investigation is already queued or running.",
        )

    new_inv, is_new = orchestrator_agent.queue_investigation(
        db,
        report_type=inv.trigger_report_type,
        report_id=inv.trigger_report_id,
        user_id=current_user.id,
        trigger_reason=f"manual_retry:{inv.investigation_id}",
    )
    if is_new:
        session_factory = sessionmaker(
            autocommit=False, autoflush=False, bind=db.get_bind()
        )
        background_tasks.add_task(
            orchestrator_agent.execute_investigation,
            new_inv.investigation_id,
            session_factory,
        )

    return InvestigationResponse(
        id=new_inv.id,
        investigation_id=new_inv.investigation_id,
        trigger_report_id=new_inv.trigger_report_id,
        trigger_report_type=new_inv.trigger_report_type,
        trigger_report_name=report_name,
        investigation_status=new_inv.investigation_status,
        started_at=new_inv.started_at,
        completed_at=new_inv.completed_at,
        candidate_count=new_inv.candidate_count,
        match_count=new_inv.match_count,
        error_summary=new_inv.error_summary,
        created_at=new_inv.created_at,
    )
