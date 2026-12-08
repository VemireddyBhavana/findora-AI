"""Lost and Found item report CRUD, combined search, My Reports, and safe image serving."""

import json
import math
from typing import Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.agents.orchestrator import orchestrator_agent
from app.config import settings
from app.database import get_db
from app.models.item import ConfidentialOwnershipDetail, FoundItem, LostItem
from app.models.user import User
from app.models.workflow import Match, ReportAnalysis
from app.schemas.ai import ReportAnalysisResponse
from app.schemas.report import (
    CombinedReportItem,
    FoundItemOwnerResponse,
    FoundItemPublicResponse,
    FoundItemUpdateRequest,
    LostItemOwnerResponse,
    LostItemPublicResponse,
    LostItemUpdateRequest,
    MyReportsResponse,
    PaginatedReportsResponse,
)
from app.utils.image_storage import (
    build_image_url,
    delete_stored_image,
    read_stored_image_bytes,
    resolve_safe_image_path,
    validate_and_save_image,
)
from app.utils.security import get_current_user

router = APIRouter(tags=["Reports & Media"])
AUTO_TRIGGER_INVESTIGATION = True


def _schedule_investigation(
    background_tasks: BackgroundTasks,
    db: Session,
    *,
    report_type: str,
    report_id: int,
    user_id: int,
    reason: str,
) -> None:
    """Queue and schedule background multi-agent investigation after report persistence."""
    if not AUTO_TRIGGER_INVESTIGATION:
        return
    inv, is_new = orchestrator_agent.queue_investigation(
        db,
        report_type=report_type,
        report_id=report_id,
        user_id=user_id,
        trigger_reason=reason,
    )
    if is_new:
        orchestrator_agent.dispatch_investigation(
            background_tasks, db, inv.investigation_id
        )


async def _schedule_investigation_async(
    background_tasks: BackgroundTasks,
    db: Session,
    *,
    report_type: str,
    report_id: int,
    user_id: int,
    reason: str,
) -> None:
    """Async helper to queue or execute investigation inline inside async upload routes."""
    if not AUTO_TRIGGER_INVESTIGATION:
        return
    inv, is_new = orchestrator_agent.queue_investigation(
        db,
        report_type=report_type,
        report_id=report_id,
        user_id=user_id,
        trigger_reason=reason,
    )
    if is_new:
        await orchestrator_agent.dispatch_investigation_async(
            background_tasks, db, inv.investigation_id
        )


def _count_lost_matches(db: Session, lost_id: int) -> int:
    return db.query(Match).filter(Match.lost_item_id == lost_id).count()


def _count_found_matches(db: Session, found_id: int) -> int:
    return db.query(Match).filter(Match.found_item_id == found_id).count()


def _batch_lost_match_counts(db: Session, lost_ids: list[int]) -> dict[int, int]:
    """Fetch match counts for multiple lost items in one GROUP BY query."""
    if not lost_ids:
        return {}
    rows = (
        db.query(Match.lost_item_id, func.count(Match.id))
        .filter(Match.lost_item_id.in_(lost_ids))
        .group_by(Match.lost_item_id)
        .all()
    )
    return {row[0]: int(row[1]) for row in rows}


def _batch_found_match_counts(db: Session, found_ids: list[int]) -> dict[int, int]:
    """Fetch match counts for multiple found items in one GROUP BY query."""
    if not found_ids:
        return {}
    rows = (
        db.query(Match.found_item_id, func.count(Match.id))
        .filter(Match.found_item_id.in_(found_ids))
        .group_by(Match.found_item_id)
        .all()
    )
    return {row[0]: int(row[1]) for row in rows}


def _approx_coord(val: float | None) -> float | None:
    """Round coordinates to ~110m (3 decimals) on public responses for location privacy."""
    return round(val, 3) if val is not None else None


def _validate_coords(lat: float | None, lon: float | None) -> tuple[float | None, float | None]:
    if lat is None and lon is None:
        return None, None
    if lat is None or lon is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Both latitude and longitude must be provided together.",
        )
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid map coordinates range.",
        )
    return round(lat, 6), round(lon, 6)


def _serialize_lost_public(item: LostItem, match_count: int = 0) -> LostItemPublicResponse:
    return LostItemPublicResponse(
        id=item.id,
        user_id=item.user_id,
        type="lost",
        item_name=item.item_name,
        category=item.category,
        description=item.description,
        colour=item.colour,
        brand=item.brand,
        last_seen_location=item.last_seen_location,
        latitude=_approx_coord(item.latitude),
        longitude=_approx_coord(item.longitude),
        date_lost=item.date_lost,
        time_lost=item.time_lost,
        distinguishing_features=item.distinguishing_features,
        image_url=build_image_url(item.image_path),
        status=item.status,
        match_count=match_count,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _serialize_lost_owner(item: LostItem, match_count: int = 0) -> LostItemOwnerResponse:
    return LostItemOwnerResponse(
        **_serialize_lost_public(item, match_count).model_dump(),
        contact_preference=item.contact_preference,
    )


def _serialize_found_public(item: FoundItem, match_count: int = 0) -> FoundItemPublicResponse:
    # Strictly excludes confidential_details and private storage_location.
    return FoundItemPublicResponse(
        id=item.id,
        user_id=item.user_id,
        type="found",
        item_name=item.item_name,
        category=item.category,
        description=item.description,
        found_location=item.found_location,
        latitude=_approx_coord(item.latitude),
        longitude=_approx_coord(item.longitude),
        date_found=item.date_found,
        time_found=item.time_found,
        image_url=build_image_url(item.image_path),
        item_condition=item.item_condition,
        status=item.status,
        match_count=match_count,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _serialize_found_owner(item: FoundItem, match_count: int = 0) -> FoundItemOwnerResponse:
    return FoundItemOwnerResponse(
        **_serialize_found_public(item, match_count).model_dump(),
        storage_location=item.storage_location,
        has_confidential_details=item.confidential_detail is not None,
    )


def _lost_to_combined(item: LostItem, match_count: int = 0) -> CombinedReportItem:
    return CombinedReportItem(
        id=item.id,
        report_key=f"LOST-{item.id}",
        type="lost",
        item_name=item.item_name,
        category=item.category,
        description=item.description,
        location=item.last_seen_location,
        latitude=_approx_coord(item.latitude),
        longitude=_approx_coord(item.longitude),
        event_date=item.date_lost,
        event_time=item.time_lost,
        colour=item.colour,
        brand=item.brand,
        image_url=build_image_url(item.image_path),
        status=item.status,
        match_count=match_count,
        created_at=item.created_at,
    )


def _found_to_combined(item: FoundItem, match_count: int = 0) -> CombinedReportItem:
    return CombinedReportItem(
        id=item.id,
        report_key=f"FOUND-{item.id}",
        type="found",
        item_name=item.item_name,
        category=item.category,
        description=item.description,
        location=item.found_location,
        latitude=_approx_coord(item.latitude),
        longitude=_approx_coord(item.longitude),
        event_date=item.date_found,
        event_time=item.time_found,
        item_condition=item.item_condition,
        image_url=build_image_url(item.image_path),
        status=item.status,
        match_count=match_count,
        created_at=item.created_at,
    )


def _assert_owner_or_admin(owner_id: int, current_user: User) -> None:
    if owner_id != current_user.id and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this report.",
        )


@router.get("/uploads/{filename}")
def serve_uploaded_image(filename: str, db: Session = Depends(get_db)):
    """Serve validated public item images stored locally, in database, or in GCS."""
    if not settings.GCS_BUCKET.strip():
        safe_path = resolve_safe_image_path(filename)
        if safe_path:
            return FileResponse(
                path=safe_path,
                headers={"Cache-Control": "public, max-age=3600"},
            )

    loaded = read_stored_image_bytes(filename, db=db)
    if not loaded:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image not found.",
        )
    content, media_type = loaded
    return Response(
        content=content,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=3600"},
    )


# ---------------- LOST ITEM ENDPOINTS ----------------


@router.post(
    "/reports/lost",
    response_model=LostItemOwnerResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_lost_report(
    background_tasks: BackgroundTasks,
    item_name: str = Form(..., min_length=2, max_length=160),
    category: str = Form(..., min_length=2, max_length=60),
    description: str = Form(..., min_length=10),
    colour: str = Form(..., min_length=1, max_length=60),
    brand: str | None = Form(default=None, max_length=80),
    last_seen_location: str = Form(..., min_length=2, max_length=200),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    date_lost: str = Form(..., min_length=4, max_length=20),
    time_lost: str = Form(..., min_length=3, max_length=20),
    distinguishing_features: str | None = Form(default=None),
    contact_preference: str = Form(..., min_length=2, max_length=80),
    image: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a lost item report (image is optional)."""
    clean_lat, clean_lon = _validate_coords(latitude, longitude)
    saved_filename: str | None = None
    if image is not None and image.filename:
        saved_filename = await validate_and_save_image(image, db=db)

    try:
        report = LostItem(
            user_id=current_user.id,
            item_name=item_name.strip(),
            category=category.strip(),
            description=description.strip(),
            colour=colour.strip(),
            brand=brand.strip() if brand and brand.strip() else None,
            last_seen_location=last_seen_location.strip(),
            latitude=clean_lat,
            longitude=clean_lon,
            date_lost=date_lost.strip(),
            time_lost=time_lost.strip(),
            distinguishing_features=(
                distinguishing_features.strip()
                if distinguishing_features and distinguishing_features.strip()
                else None
            ),
            image_path=saved_filename,
            contact_preference=contact_preference.strip(),
            status="Reported",
        )
        db.add(report)
        db.commit()
        db.refresh(report)
        await _schedule_investigation_async(
            background_tasks,
            db,
            report_type="lost",
            report_id=report.id,
            user_id=current_user.id,
            reason="lost_report_created",
        )
        db.refresh(report)
        return _serialize_lost_owner(report, 0)
    except Exception:
        db.rollback()
        delete_stored_image(saved_filename, db=db)
        raise


@router.get("/reports/lost")
def list_lost_reports(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=60),
    colour: str | None = Query(default=None, max_length=60),
    location: str | None = Query(default=None, max_length=200),
    report_status: str | None = Query(default=None, alias="status", max_length=40),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Return paginated public lost-item reports."""
    query = db.query(LostItem)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                LostItem.item_name.ilike(term),
                LostItem.description.ilike(term),
                LostItem.last_seen_location.ilike(term),
                LostItem.category.ilike(term),
            )
        )
    if category and category.strip():
        query = query.filter(LostItem.category == category.strip())
    if location and location.strip():
        query = query.filter(LostItem.last_seen_location.ilike(f"%{location.strip()}%"))
    if report_status and report_status.strip():
        query = query.filter(LostItem.status == report_status.strip())

    total = query.count()
    rows = (
        query.order_by(LostItem.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    lost_counts = _batch_lost_match_counts(db, [row.id for row in rows])
    items = [_serialize_lost_public(row, lost_counts.get(row.id, 0)) for row in rows]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": math.ceil(total / page_size) if total else 0,
    }


@router.get("/reports/lost/{report_id}", response_model=LostItemPublicResponse)
def get_lost_report(report_id: int, db: Session = Depends(get_db)):
    """Return a public lost-item report by ID."""
    report = db.query(LostItem).filter(LostItem.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lost item report not found.",
        )
    return _serialize_lost_public(report, _count_lost_matches(db, report.id))


@router.patch("/reports/lost/{report_id}", response_model=LostItemOwnerResponse)
def update_lost_report(
    report_id: int,
    payload: LostItemUpdateRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update permitted fields of a lost item report (owner or admin only)."""
    report = db.query(LostItem).filter(LostItem.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lost item report not found.",
        )
    _assert_owner_or_admin(report.user_id, current_user)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(report, field, value)

    db.commit()
    db.refresh(report)
    if updates:
        _schedule_investigation(
            background_tasks,
            db,
            report_type="lost",
            report_id=report.id,
            user_id=current_user.id,
            reason="lost_report_updated",
        )
        db.refresh(report)
    return _serialize_lost_owner(report, _count_lost_matches(db, report.id))


@router.delete("/reports/lost/{report_id}")
def delete_lost_report(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a lost item report and any stored image (owner or admin only)."""
    report = db.query(LostItem).filter(LostItem.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lost item report not found.",
        )
    _assert_owner_or_admin(report.user_id, current_user)

    image_to_delete = report.image_path
    db.delete(report)
    db.commit()
    delete_stored_image(image_to_delete, db=db)
    return {"message": "Lost item report deleted.", "id": report_id}


# ---------------- FOUND ITEM ENDPOINTS ----------------


@router.post(
    "/reports/found",
    response_model=FoundItemOwnerResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_found_report(
    background_tasks: BackgroundTasks,
    item_name: str = Form(..., min_length=2, max_length=160),
    category: str = Form(..., min_length=2, max_length=60),
    description: str = Form(..., min_length=10),
    found_location: str = Form(..., min_length=2, max_length=200),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    date_found: str = Form(..., min_length=4, max_length=20),
    time_found: str = Form(..., min_length=3, max_length=20),
    item_condition: str = Form(..., min_length=2, max_length=60),
    storage_location: str = Form(..., min_length=2, max_length=200),
    confidential_details: str = Form(..., min_length=8),
    image: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a found item report with isolated confidential ownership details."""
    clean_lat, clean_lon = _validate_coords(latitude, longitude)
    saved_filename: str | None = None
    if image is not None and image.filename:
        saved_filename = await validate_and_save_image(image, db=db)

    try:
        report = FoundItem(
            user_id=current_user.id,
            item_name=item_name.strip(),
            category=category.strip(),
            description=description.strip(),
            found_location=found_location.strip(),
            latitude=clean_lat,
            longitude=clean_lon,
            date_found=date_found.strip(),
            time_found=time_found.strip(),
            image_path=saved_filename,
            item_condition=item_condition.strip(),
            storage_location=storage_location.strip(),
            status="Reported",
        )
        db.add(report)
        db.flush()

        confidential = ConfidentialOwnershipDetail(
            found_item_id=report.id,
            confidential_details=confidential_details.strip(),
        )
        db.add(confidential)
        db.commit()
        db.refresh(report)
        await _schedule_investigation_async(
            background_tasks,
            db,
            report_type="found",
            report_id=report.id,
            user_id=current_user.id,
            reason="found_report_created",
        )
        db.refresh(report)
        return _serialize_found_owner(report, 0)
    except Exception:
        db.rollback()
        delete_stored_image(saved_filename, db=db)
        raise


@router.get("/reports/found")
def list_found_reports(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=60),
    colour: str | None = Query(default=None, max_length=60),
    location: str | None = Query(default=None, max_length=200),
    report_status: str | None = Query(default=None, alias="status", max_length=40),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Return paginated public found-item reports without confidential details."""
    query = db.query(FoundItem)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                FoundItem.item_name.ilike(term),
                FoundItem.description.ilike(term),
                FoundItem.found_location.ilike(term),
                FoundItem.category.ilike(term),
            )
        )
    if category and category.strip():
        query = query.filter(FoundItem.category == category.strip())
    if location and location.strip():
        query = query.filter(FoundItem.found_location.ilike(f"%{location.strip()}%"))
    if report_status and report_status.strip():
        query = query.filter(FoundItem.status == report_status.strip())

    total = query.count()
    rows = (
        query.order_by(FoundItem.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    found_counts = _batch_found_match_counts(db, [row.id for row in rows])
    items = [_serialize_found_public(row, found_counts.get(row.id, 0)) for row in rows]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": math.ceil(total / page_size) if total else 0,
    }


@router.get("/reports/found/{report_id}", response_model=FoundItemPublicResponse)
def get_found_report(report_id: int, db: Session = Depends(get_db)):
    """Return a public found-item report by ID (never returns confidential_details)."""
    report = db.query(FoundItem).filter(FoundItem.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Found item report not found.",
        )
    return _serialize_found_public(report, _count_found_matches(db, report.id))


@router.patch("/reports/found/{report_id}", response_model=FoundItemOwnerResponse)
def update_found_report(
    report_id: int,
    payload: FoundItemUpdateRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update permitted fields of a found item report (owner or admin only)."""
    report = db.query(FoundItem).filter(FoundItem.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Found item report not found.",
        )
    _assert_owner_or_admin(report.user_id, current_user)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(report, field, value)

    db.commit()
    db.refresh(report)
    if updates:
        _schedule_investigation(
            background_tasks,
            db,
            report_type="found",
            report_id=report.id,
            user_id=current_user.id,
            reason="found_report_updated",
        )
        db.refresh(report)
    return _serialize_found_owner(report, _count_found_matches(db, report.id))


@router.delete("/reports/found/{report_id}")
def delete_found_report(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a found item report, confidential details, and stored image (owner or admin only)."""
    report = db.query(FoundItem).filter(FoundItem.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Found item report not found.",
        )
    _assert_owner_or_admin(report.user_id, current_user)

    image_to_delete = report.image_path
    db.delete(report)
    db.commit()
    delete_stored_image(image_to_delete, db=db)
    return {"message": "Found item report deleted.", "id": report_id}


# ---------------- COMBINED SEARCH & MY REPORTS ----------------


@router.get("/reports/me", response_model=MyReportsResponse)
def get_my_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all lost and found reports belonging to the authenticated user."""
    lost_rows = (
        db.query(LostItem)
        .filter(LostItem.user_id == current_user.id)
        .order_by(LostItem.created_at.desc())
        .all()
    )
    found_rows = (
        db.query(FoundItem)
        .filter(FoundItem.user_id == current_user.id)
        .order_by(FoundItem.created_at.desc())
        .all()
    )
    lost_counts = _batch_lost_match_counts(db, [r.id for r in lost_rows])
    found_counts = _batch_found_match_counts(db, [r.id for r in found_rows])
    return MyReportsResponse(
        lost_reports=[
            _serialize_lost_owner(r, lost_counts.get(r.id, 0)) for r in lost_rows
        ],
        found_reports=[
            _serialize_found_owner(r, found_counts.get(r.id, 0)) for r in found_rows
        ],
    )


def _apply_lost_filters(
    lq,
    *,
    q: str | None = None,
    category: str | None = None,
    colour: str | None = None,
    location: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    report_status: str | None = None,
):
    """Apply public search and facet filters to a LostItem query."""
    if q and q.strip():
        term = f"%{q.strip()}%"
        lq = lq.filter(
            or_(
                LostItem.item_name.ilike(term),
                LostItem.description.ilike(term),
                LostItem.last_seen_location.ilike(term),
                LostItem.category.ilike(term),
            )
        )
    if category and category.strip():
        lq = lq.filter(LostItem.category == category.strip())
    if colour and colour.strip():
        lq = lq.filter(LostItem.colour.ilike(f"%{colour.strip()}%"))
    if location and location.strip():
        lq = lq.filter(LostItem.last_seen_location.ilike(f"%{location.strip()}%"))
    if date_from and date_from.strip():
        lq = lq.filter(LostItem.date_lost >= date_from.strip())
    if date_to and date_to.strip():
        lq = lq.filter(LostItem.date_lost <= date_to.strip())
    if report_status and report_status.strip():
        lq = lq.filter(LostItem.status == report_status.strip())
    return lq


def _apply_found_filters(
    fq,
    *,
    q: str | None = None,
    category: str | None = None,
    colour: str | None = None,
    location: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    report_status: str | None = None,
):
    """Apply public search and facet filters to a FoundItem query."""
    if q and q.strip():
        term = f"%{q.strip()}%"
        fq = fq.filter(
            or_(
                FoundItem.item_name.ilike(term),
                FoundItem.description.ilike(term),
                FoundItem.found_location.ilike(term),
                FoundItem.category.ilike(term),
            )
        )
    if category and category.strip():
        fq = fq.filter(FoundItem.category == category.strip())
    if colour and colour.strip():
        fq = fq.filter(FoundItem.description.ilike(f"%{colour.strip()}%"))
    if location and location.strip():
        fq = fq.filter(FoundItem.found_location.ilike(f"%{location.strip()}%"))
    if date_from and date_from.strip():
        fq = fq.filter(FoundItem.date_found >= date_from.strip())
    if date_to and date_to.strip():
        fq = fq.filter(FoundItem.date_found <= date_to.strip())
    if report_status and report_status.strip():
        fq = fq.filter(FoundItem.status == report_status.strip())
    return fq


@router.get("/reports", response_model=PaginatedReportsResponse)
def explore_reports(
    item_type: Literal["all", "lost", "found"] = Query(default="all"),
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=60),
    colour: str | None = Query(default=None, max_length=60),
    location: str | None = Query(default=None, max_length=200),
    date_from: str | None = Query(default=None, max_length=20),
    date_to: str | None = Query(default=None, max_length=20),
    report_status: str | None = Query(default=None, alias="status", max_length=40),
    sort: Literal["newest", "oldest"] = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Combined public search and filtering across lost and found reports."""
    combined: list[CombinedReportItem] = []
    filter_kwargs = {
        "q": q,
        "category": category,
        "colour": colour,
        "location": location,
        "date_from": date_from,
        "date_to": date_to,
        "report_status": report_status,
    }

    if item_type in ("all", "lost"):
        lost_rows = _apply_lost_filters(db.query(LostItem), **filter_kwargs).all()
        lost_counts = _batch_lost_match_counts(db, [row.id for row in lost_rows])
        combined.extend(_lost_to_combined(row, lost_counts.get(row.id, 0)) for row in lost_rows)

    if item_type in ("all", "found"):
        found_rows = _apply_found_filters(db.query(FoundItem), **filter_kwargs).all()
        found_counts = _batch_found_match_counts(db, [row.id for row in found_rows])
        combined.extend(_found_to_combined(row, found_counts.get(row.id, 0)) for row in found_rows)

    reverse = sort == "newest"
    combined.sort(key=lambda item: item.created_at, reverse=reverse)

    total = len(combined)
    start = (page - 1) * page_size
    paged_items = combined[start : start + page_size]

    return PaginatedReportsResponse(
        items=paged_items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=math.ceil(total / page_size) if total else 0,
    )


@router.get(
    "/reports/{report_type}/{report_id}/analysis",
    response_model=ReportAnalysisResponse,
)
def get_report_analysis(
    report_type: Literal["lost", "found"],
    report_id: int,
    db: Session = Depends(get_db),
):
    """Return persisted public-safe Gemini image and context analysis for a report."""
    model_cls = LostItem if report_type == "lost" else FoundItem
    report = db.query(model_cls).filter(model_cls.id == report_id).first()
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found.",
        )

    latest = (
        db.query(ReportAnalysis)
        .filter(
            ReportAnalysis.report_type == report_type,
            ReportAnalysis.report_id == report_id,
        )
        .order_by(ReportAnalysis.updated_at.desc())
        .first()
    )
    if not latest:
        return ReportAnalysisResponse(
            report_id=report_id,
            report_type=report_type,
            image_status="unavailable" if not report.image_path else "pending",
            context_status="pending",
            analysis_status="pending",
        )

    img_json = None
    ctx_json = None
    if latest.image_analysis:
        try:
            img_json = json.loads(latest.image_analysis)
        except (json.JSONDecodeError, TypeError, ValueError):
            img_json = None
    if latest.context_analysis:
        try:
            ctx_json = json.loads(latest.context_analysis)
        except (json.JSONDecodeError, TypeError, ValueError):
            ctx_json = None

    return ReportAnalysisResponse(
        report_id=report_id,
        report_type=report_type,
        image_status=latest.image_status,
        context_status=latest.context_status,
        analysis_status=latest.analysis_status,
        model_name=latest.model_name,
        image_analysis=img_json,
        context_analysis=ctx_json,
        error_message=latest.error_message,
        updated_at=latest.updated_at,
    )
