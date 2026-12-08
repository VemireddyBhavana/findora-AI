"""Authorized AI match retrieval endpoints."""

import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.item import FoundItem, LostItem
from app.models.user import User
from app.models.workflow import Investigation, Match
from app.schemas.ai import MatchReportSummary, MatchResponse
from app.utils.image_storage import build_image_url
from app.utils.security import get_current_user

router = APIRouter(prefix="/matches", tags=["AI Matches"])


def _parse_json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return [str(x) for x in parsed] if isinstance(parsed, list) else []
    except (json.JSONDecodeError, TypeError, ValueError):
        return []


def _batch_investigation_statuses(db: Session, matches: list[Match]) -> dict[str, str]:
    """Fetch investigation statuses in one query to avoid N+1 lookups."""
    inv_ids = {m.investigation_id for m in matches if m.investigation_id}
    if not inv_ids:
        return {}
    rows = (
        db.query(Investigation.investigation_id, Investigation.investigation_status)
        .filter(Investigation.investigation_id.in_(inv_ids))
        .all()
    )
    return {row[0]: row[1] for row in rows}


def _serialize_match(
    db: Session,
    match: Match,
    inv_status_map: dict[str, str] | None = None,
) -> MatchResponse:
    lost = match.lost_item
    found = match.found_item
    inv_status = None
    if match.investigation_id:
        if inv_status_map is not None:
            inv_status = inv_status_map.get(match.investigation_id)
        else:
            inv = (
                db.query(Investigation.investigation_status)
                .filter(Investigation.investigation_id == match.investigation_id)
                .first()
            )
            if inv:
                inv_status = inv[0]

    return MatchResponse(
        id=match.id,
        lost_item_id=match.lost_item_id,
        found_item_id=match.found_item_id,
        lost_item=MatchReportSummary(
            id=lost.id,
            report_key=f"LOST-{lost.id}",
            type="lost",
            item_name=lost.item_name,
            category=lost.category,
            description=lost.description,
            location=lost.last_seen_location,
            event_date=lost.date_lost,
            event_time=lost.time_lost,
            image_url=build_image_url(lost.image_path),
            status=lost.status,
        ),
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
        image_similarity=match.image_similarity,
        description_similarity=match.description_similarity,
        location_similarity=match.location_similarity,
        time_similarity=match.time_similarity,
        overall_score=float(match.overall_score or 0.0),
        available_evidence=_parse_json_list(match.available_evidence),
        missing_evidence=_parse_json_list(match.missing_evidence),
        matching_evidence=_parse_json_list(match.matching_evidence),
        conflicting_evidence=_parse_json_list(match.conflicting_evidence),
        explanation=match.explanation or "",
        match_classification=match.match_classification or "Potential match",
        analysis_model=match.analysis_model,
        scoring_version=match.scoring_version,
        investigation_id=match.investigation_id,
        investigation_status=inv_status,
        status=match.status,
        created_at=match.created_at,
        updated_at=match.updated_at,
    )


def _user_can_view_match(user: User, match: Match) -> bool:
    if user.role == "admin":
        return True
    return match.lost_item.user_id == user.id or match.found_item.user_id == user.id


@router.get("", response_model=list[MatchResponse])
def list_matches(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return potential matches involving the authenticated user's reports (or all for admin)."""
    query = db.query(Match).options(joinedload(Match.lost_item), joinedload(Match.found_item))
    if current_user.role != "admin":
        query = query.join(Match.lost_item).join(Match.found_item).filter(
            (LostItem.user_id == current_user.id) | (FoundItem.user_id == current_user.id)
        )
    rows = query.order_by(Match.overall_score.desc(), Match.created_at.desc()).all()
    inv_status_map = _batch_investigation_statuses(db, rows)
    return [_serialize_match(db, m, inv_status_map) for m in rows]


@router.get("/report/{report_type}/{report_id}", response_model=list[MatchResponse])
def list_matches_for_report(
    report_type: Literal["lost", "found"],
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return potential matches for a specific owned report."""
    model_cls = LostItem if report_type == "lost" else FoundItem
    report = db.query(model_cls).filter(model_cls.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found.",
        )
    if current_user.role != "admin" and report.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view matches for this report.",
        )

    col = Match.lost_item_id if report_type == "lost" else Match.found_item_id
    rows = (
        db.query(Match)
        .options(joinedload(Match.lost_item), joinedload(Match.found_item))
        .filter(col == report_id)
        .order_by(Match.overall_score.desc())
        .all()
    )
    inv_status_map = _batch_investigation_statuses(db, rows)
    return [_serialize_match(db, m, inv_status_map) for m in rows]


@router.get("/{match_id}", response_model=MatchResponse)
def get_match(
    match_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return detailed match evidence for an authorized participant or admin."""
    match = (
        db.query(Match)
        .options(joinedload(Match.lost_item), joinedload(Match.found_item))
        .filter(Match.id == match_id)
        .first()
    )
    if not match:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Match not found.",
        )
    if not _user_can_view_match(current_user, match):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this match.",
        )
    return _serialize_match(db, match)
