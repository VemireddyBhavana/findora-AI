"""Orchestrator Agent — autonomous investigation coordinator with caching, logging, and background execution."""

import hashlib
import json
import time
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.orm.exc import ObjectDeletedError

from app.agents.base import AgentInput, AgentOutput, BaseAgent
from app.agents.context_agent import ContextAgent, ContextExtractionSchema
from app.agents.matching_agent import MatchEvaluationResult, MatchingAgent
from app.agents.notification_agent import NotificationAgent
from app.agents.vision_agent import VisionAgent, VisionExtractionSchema
from app.config import settings
from app.database import SessionLocal
from app.models.item import FoundItem, LostItem
from app.models.workflow import AgentLog, Investigation, Match, ReportAnalysis
from app.services.gemini_service import GeminiExecutionError, gemini_service

EXCLUDED_REPORT_STATUSES = {"Closed", "Recovered", "Deleted", "Invalid"}
RESOLVED_MATCH_STATUSES = {"Approved", "Verified", "Recovered", "Rejected"}

RELATED_CATEGORY_GROUPS = [
    {"Electronics", "Accessories"},
    {"Wallets", "Bags", "ID Cards", "Accessories"},
    {"Jewellery", "Accessories", "Clothing"},
    {"Books", "Bags"},
]


def utc_now() -> datetime:
    """Return timezone-aware current UTC timestamp."""
    return datetime.now(UTC)


def _compute_report_hash(report_type: str, report: Any) -> str:
    """Compute stable SHA-256 hash of public report attributes + image filename."""
    if report_type == "lost":
        payload = {
            "item_name": report.item_name,
            "category": report.category,
            "description": report.description,
            "colour": report.colour,
            "brand": report.brand,
            "location": report.last_seen_location,
            "date": report.date_lost,
            "time": report.time_lost,
            "features": report.distinguishing_features,
            "image_path": report.image_path,
        }
    else:
        payload = {
            "item_name": report.item_name,
            "category": report.category,
            "description": report.description,
            "location": report.found_location,
            "date": report.date_found,
            "time": report.time_found,
            "condition": report.item_condition,
            "image_path": report.image_path,
        }
    encoded = json.dumps(payload, sort_keys=True, ensure_ascii=True).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _public_dict_for_context(report_type: str, report: Any) -> dict[str, str | None]:
    """Build strictly public report dict for ContextAgent (excludes confidential/contact data)."""
    if report_type == "lost":
        return {
            "item_name": report.item_name,
            "category": report.category,
            "description": report.description,
            "colour": report.colour,
            "brand": report.brand,
            "location": report.last_seen_location,
            "event_date": report.date_lost,
            "event_time": report.time_lost,
            "distinguishing_features": report.distinguishing_features,
            "item_condition": None,
        }
    return {
        "item_name": report.item_name,
        "category": report.category,
        "description": report.description,
        "colour": None,
        "brand": None,
        "location": report.found_location,
        "event_date": report.date_found,
        "event_time": report.time_found,
        "distinguishing_features": None,
        "item_condition": report.item_condition,
    }


def _are_categories_related(cat_a: str, cat_b: str) -> int:
    """Return priority tier: 0 = exact, 1 = related group, 2 = other."""
    a = (cat_a or "").strip()
    b = (cat_b or "").strip()
    if a == b:
        return 0
    for grp in RELATED_CATEGORY_GROUPS:
        if a in grp and b in grp:
            return 1
    return 2


def _record_log(
    db: Session,
    *,
    investigation_id: str,
    agent_name: str,
    action: str,
    status: str,
    started_at: datetime | None = None,
    completed_at: datetime | None = None,
    duration_ms: int | None = None,
    output_summary: str | None = None,
    error_message: str | None = None,
) -> AgentLog:
    now = utc_now()
    entry = AgentLog(
        investigation_id=investigation_id,
        agent_name=agent_name,
        action=action[:200],
        status=status,
        started_at=started_at or now,
        completed_at=completed_at or now,
        duration_ms=duration_ms,
        output_summary=output_summary,
        error_message=error_message,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def mark_interrupted_investigations(db: Session) -> int:
    """Mark any queued/running investigations left by an unexpected restart honestly."""
    stale = (
        db.query(Investigation)
        .filter(Investigation.investigation_status.in_(["queued", "running"]))
        .all()
    )
    now = utc_now()
    for inv in stale:
        inv.investigation_status = "failed"
        inv.completed_at = now
        inv.error_summary = "Investigation interrupted by server restart; safe retry available."
        _record_log(
            db,
            investigation_id=inv.investigation_id,
            agent_name="OrchestratorAgent",
            action="Interrupted investigation detected on startup",
            status="failed",
            started_at=inv.started_at or inv.created_at,
            completed_at=now,
            duration_ms=0,
            error_message=inv.error_summary,
        )
    if stale:
        db.commit()
    return len(stale)


class OrchestratorAgent(BaseAgent):
    """Coordinates autonomous multi-agent Lost & Found investigations."""

    name = "OrchestratorAgent"
    role = "Investigation Workflow Coordinator"
    implemented = True
    responsibilities = [
        "Queue and deduplicate investigations when lost or found reports are saved or updated.",
        "Shortlist opposite-type candidate reports from SQLite safely.",
        "Coordinate VisionAgent, ContextAgent, MatchingAgent, and NotificationAgent with cached analyses.",
        "Persist real execution logs, failures, and match records without blocking submissions.",
    ]

    def __init__(self) -> None:
        self.vision_agent = VisionAgent()
        self.context_agent = ContextAgent()
        self.matching_agent = MatchingAgent()
        self.notification_agent = NotificationAgent()

    def queue_investigation(
        self,
        db: Session,
        *,
        report_type: str,
        report_id: int,
        user_id: int | None,
        trigger_reason: str = "report_saved",
    ) -> tuple[Investigation, bool]:
        """Persist a queued investigation unless an identical active run already exists."""
        model_cls = LostItem if report_type == "lost" else FoundItem
        report = db.query(model_cls).filter(model_cls.id == report_id).first()
        if not report:
            raise ValueError(f"{report_type} report {report_id} not found.")

        version_hash = _compute_report_hash(report_type, report)
        existing_active = (
            db.query(Investigation)
            .filter(
                Investigation.trigger_report_type == report_type,
                Investigation.trigger_report_id == report_id,
                Investigation.trigger_version_hash == version_hash,
                Investigation.investigation_status.in_(["queued", "running"]),
            )
            .first()
        )
        if existing_active:
            return existing_active, False

        inv_id = f"INV-{uuid.uuid4().hex[:12].upper()}"
        investigation = Investigation(
            investigation_id=inv_id,
            trigger_report_id=report_id,
            trigger_report_type=report_type,
            trigger_version_hash=version_hash,
            triggered_by=user_id,
            investigation_status="queued",
            candidate_count=0,
            match_count=0,
        )
        db.add(investigation)
        db.commit()
        db.refresh(investigation)

        _record_log(
            db,
            investigation_id=inv_id,
            agent_name=self.name,
            action=f"Investigation queued ({trigger_reason})",
            status="queued",
            duration_ms=0,
            output_summary=f"Queued investigation for {report_type.upper()}-{report_id}.",
        )
        return investigation, True

    def _get_or_create_report_analysis(
        self,
        db: Session,
        *,
        investigation_id: str,
        report_type: str,
        report: Any,
    ) -> tuple[VisionExtractionSchema | None, bool, ContextExtractionSchema | None, bool, list[str]]:
        """Analyze report image + context via Gemini or reuse cached ReportAnalysis for identical version."""
        content_hash = _compute_report_hash(report_type, report)
        cached = (
            db.query(ReportAnalysis)
            .filter(
                ReportAnalysis.report_type == report_type,
                ReportAnalysis.report_id == report.id,
                ReportAnalysis.content_hash == content_hash,
            )
            .first()
        )

        errors: list[str] = []
        if cached is None:
            cached = ReportAnalysis(
                report_id=report.id,
                report_type=report_type,
                content_hash=content_hash,
                image_status="unavailable" if not report.image_path else "pending",
                context_status="pending",
                analysis_status="pending",
                model_name=gemini_service.model_name or None,
            )
            db.add(cached)
            db.commit()
            db.refresh(cached)

        vision_obj: VisionExtractionSchema | None = None
        vision_failed = False

        if not report.image_path:
            if cached.image_status != "unavailable":
                cached.image_status = "unavailable"
                db.commit()
            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name="VisionAgent",
                action=f"Vision analysis skipped for {report_type.upper()}-{report.id}",
                status="skipped",
                duration_ms=0,
                output_summary="No image attached to report; image analysis unavailable.",
            )
        elif cached.image_status == "completed" and cached.image_analysis:
            vision_obj = VisionExtractionSchema.model_validate_json(cached.image_analysis)
            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name="VisionAgent",
                action=f"Reused cached vision analysis for {report_type.upper()}-{report.id}",
                status="completed",
                duration_ms=0,
                output_summary=f"Cached visual profile ({vision_obj.item_type or vision_obj.category or 'object'}).",
            )
        else:
            v_start = utc_now()
            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name="VisionAgent",
                action=f"Vision analysis started for {report_type.upper()}-{report.id}",
                status="running",
                started_at=v_start,
                completed_at=v_start,
            )
            try:
                vision_obj, v_ms, v_status = self.vision_agent.extract_visual_attributes(
                    report.image_path, db=db
                )
                v_end = utc_now()
                if v_status == "unavailable" or vision_obj is None:
                    cached.image_status = "unavailable"
                    _record_log(
                        db,
                        investigation_id=investigation_id,
                        agent_name="VisionAgent",
                        action=f"Vision analysis unavailable for {report_type.upper()}-{report.id}",
                        status="skipped",
                        started_at=v_start,
                        completed_at=v_end,
                        duration_ms=0,
                        output_summary="Stored image could not be read.",
                    )
                else:
                    cached.image_analysis = vision_obj.model_dump_json()
                    cached.image_status = "completed"
                    cached.model_name = gemini_service.model_name or cached.model_name
                    _record_log(
                        db,
                        investigation_id=investigation_id,
                        agent_name="VisionAgent",
                        action=f"Vision analysis completed for {report_type.upper()}-{report.id}",
                        status="completed",
                        started_at=v_start,
                        completed_at=v_end,
                        duration_ms=v_ms,
                        output_summary=(
                            f"Detected {vision_obj.item_type or vision_obj.category or 'item'} "
                            f"({vision_obj.primary_colour or 'unknown colour'})."
                        ),
                    )
            except GeminiExecutionError as exc:
                v_end = utc_now()
                vision_failed = True
                cached.image_status = "failed"
                cached.error_message = exc.message
                errors.append(f"VisionAgent ({report_type.upper()}-{report.id}): {exc.message}")
                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name="VisionAgent",
                    action=f"Vision analysis failed for {report_type.upper()}-{report.id}",
                    status="failed",
                    started_at=v_start,
                    completed_at=v_end,
                    error_message=exc.message,
                )
            db.commit()

        context_obj: ContextExtractionSchema | None = None
        context_failed = False
        if cached.context_status == "completed" and cached.context_analysis:
            context_obj = ContextExtractionSchema.model_validate_json(cached.context_analysis)
            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name="ContextAgent",
                action=f"Reused cached context analysis for {report_type.upper()}-{report.id}",
                status="completed",
                duration_ms=0,
                output_summary=context_obj.normalized_summary or "Cached semantic context.",
            )
        else:
            c_start = utc_now()
            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name="ContextAgent",
                action=f"Context analysis started for {report_type.upper()}-{report.id}",
                status="running",
                started_at=c_start,
                completed_at=c_start,
            )
            try:
                public_dict = _public_dict_for_context(report_type, report)
                context_obj, c_ms = self.context_agent.extract_context_profile(public_dict)
                c_end = utc_now()
                cached.context_analysis = context_obj.model_dump_json()
                cached.context_status = "completed"
                cached.model_name = gemini_service.model_name or cached.model_name
                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name="ContextAgent",
                    action=f"Context analysis completed for {report_type.upper()}-{report.id}",
                    status="completed",
                    started_at=c_start,
                    completed_at=c_end,
                    duration_ms=c_ms,
                    output_summary=f"Normalized {context_obj.item_type} ({context_obj.category}).",
                )
            except GeminiExecutionError as exc:
                c_end = utc_now()
                context_failed = True
                cached.context_status = "failed"
                cached.error_message = exc.message
                errors.append(f"ContextAgent ({report_type.upper()}-{report.id}): {exc.message}")
                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name="ContextAgent",
                    action=f"Context analysis failed for {report_type.upper()}-{report.id}",
                    status="failed",
                    started_at=c_start,
                    completed_at=c_end,
                    error_message=exc.message,
                )
            db.commit()

        if context_failed and (vision_failed or cached.image_status == "unavailable"):
            cached.analysis_status = "failed"
        elif context_failed or vision_failed:
            cached.analysis_status = "partially_completed"
        else:
            cached.analysis_status = "completed"
        db.commit()

        return vision_obj, vision_failed, context_obj, context_failed, errors

    def _select_candidates(
        self, db: Session, *, trigger_type: str, trigger_report: Any
    ) -> list[Any]:
        """Shortlist opposite-type active reports from SQLite."""
        opposite_cls = FoundItem if trigger_type == "lost" else LostItem
        rows = (
            db.query(opposite_cls)
            .filter(opposite_cls.status.notin_(EXCLUDED_REPORT_STATUSES))
            .order_by(opposite_cls.created_at.desc())
            .all()
        )
        rows.sort(
            key=lambda r: (
                _are_categories_related(trigger_report.category, r.category),
                -(r.created_at.timestamp() if r.created_at else 0.0),
            )
        )
        return rows[: settings.MAX_INVESTIGATION_CANDIDATES]

    def execute_investigation(
        self,
        investigation_id: str,
        session_factory: Callable[[], Session] = SessionLocal,
    ) -> None:
        """Execute a queued investigation end-to-end inside a dedicated DB session."""
        with session_factory() as db:
            inv = (
                db.query(Investigation)
                .filter(Investigation.investigation_id == investigation_id)
                .first()
            )
            if not inv:
                return

            run_start_perf = time.perf_counter()
            run_started_at = utc_now()
            inv.investigation_status = "running"
            inv.started_at = run_started_at
            inv.error_summary = None
            db.commit()

            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name=self.name,
                action="Orchestrator started",
                status="running",
                started_at=run_started_at,
                completed_at=run_started_at,
                output_summary=f"Analyzing {inv.trigger_report_type.upper()}-{inv.trigger_report_id}.",
            )

            trigger_cls = LostItem if inv.trigger_report_type == "lost" else FoundItem
            trigger_report = (
                db.query(trigger_cls)
                .filter(trigger_cls.id == inv.trigger_report_id)
                .first()
            )
            if not trigger_report or trigger_report.status in EXCLUDED_REPORT_STATUSES:
                now = utc_now()
                inv.investigation_status = "failed"
                inv.completed_at = now
                inv.error_summary = "Trigger report missing or closed."
                db.commit()
                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name=self.name,
                    action="Investigation failed",
                    status="failed",
                    started_at=run_started_at,
                    completed_at=now,
                    duration_ms=max(1, int((time.perf_counter() - run_start_perf) * 1000)),
                    error_message=inv.error_summary,
                )
                return

            if trigger_report.status == "Reported":
                trigger_report.status = "Under Investigation"
                db.commit()

            cand_start = utc_now()
            candidates = self._select_candidates(
                db,
                trigger_type=inv.trigger_report_type,
                trigger_report=trigger_report,
            )
            inv.candidate_count = len(candidates)
            db.commit()

            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name=self.name,
                action="Candidate selection completed",
                status="completed",
                started_at=cand_start,
                completed_at=utc_now(),
                duration_ms=0,
                output_summary=f"Selected {len(candidates)} opposite-type candidate(s) from SQLite.",
            )

            if not candidates:
                now = utc_now()
                inv.investigation_status = "completed"
                inv.completed_at = now
                inv.match_count = 0
                db.commit()
                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name=self.name,
                    action="Investigation completed",
                    status="completed",
                    started_at=run_started_at,
                    completed_at=now,
                    duration_ms=max(1, int((time.perf_counter() - run_start_perf) * 1000)),
                    output_summary="No eligible opposite-type candidate reports found in SQLite.",
                )
                return

            all_errors: list[str] = []
            trig_vis, trig_vis_fail, trig_ctx, trig_ctx_fail, trig_errs = (
                self._get_or_create_report_analysis(
                    db,
                    investigation_id=investigation_id,
                    report_type=inv.trigger_report_type,
                    report=trigger_report,
                )
            )
            all_errors.extend(trig_errs)

            persisted_matches = 0
            cand_type = "found" if inv.trigger_report_type == "lost" else "lost"

            for candidate in candidates:
                try:
                    # Verify trigger report and candidate still exist before evaluating pair
                    if db.query(trigger_cls).filter(trigger_cls.id == inv.trigger_report_id).first() is None:
                        inv.investigation_status = "failed"
                        inv.completed_at = utc_now()
                        inv.error_summary = "Trigger report was deleted while investigation was running."
                        db.commit()
                        return

                    opp_cls = FoundItem if inv.trigger_report_type == "lost" else LostItem
                    if db.query(opp_cls).filter(opp_cls.id == candidate.id).first() is None:
                        continue

                    lost_item = trigger_report if inv.trigger_report_type == "lost" else candidate
                    found_item = candidate if inv.trigger_report_type == "lost" else trigger_report

                    existing_match = (
                        db.query(Match)
                        .filter(
                            Match.lost_item_id == lost_item.id,
                            Match.found_item_id == found_item.id,
                        )
                        .first()
                    )
                    if existing_match and existing_match.status in RESOLVED_MATCH_STATUSES:
                        continue

                    cand_vis, cand_vis_fail, cand_ctx, cand_ctx_fail, cand_errs = (
                        self._get_or_create_report_analysis(
                            db,
                            investigation_id=investigation_id,
                            report_type=cand_type,
                            report=candidate,
                        )
                    )
                except ObjectDeletedError:
                    db.rollback()
                    continue
                all_errors.extend(cand_errs)

                lost_vis = trig_vis if inv.trigger_report_type == "lost" else cand_vis
                found_vis = cand_vis if inv.trigger_report_type == "lost" else trig_vis
                lost_ctx = trig_ctx if inv.trigger_report_type == "lost" else cand_ctx
                found_ctx = cand_ctx if inv.trigger_report_type == "lost" else trig_ctx
                lost_ctx_fail = trig_ctx_fail if inv.trigger_report_type == "lost" else cand_ctx_fail
                found_ctx_fail = cand_ctx_fail if inv.trigger_report_type == "lost" else trig_ctx_fail

                vision_cmp = None
                pair_vision_failed = trig_vis_fail or cand_vis_fail
                if lost_item.image_path and found_item.image_path and not pair_vision_failed:
                    vc_start = utc_now()
                    try:
                        vision_cmp, vc_ms, _ = self.vision_agent.compare_visual_evidence(
                            lost_image_filename=lost_item.image_path,
                            lost_vision=lost_vis,
                            found_image_filename=found_item.image_path,
                            found_vision=found_vis,
                            db=db,
                        )
                        _record_log(
                            db,
                            investigation_id=investigation_id,
                            agent_name="VisionAgent",
                            action=f"Pairwise image comparison LOST-{lost_item.id} vs FOUND-{found_item.id}",
                            status="completed",
                            started_at=vc_start,
                            completed_at=utc_now(),
                            duration_ms=vc_ms,
                            output_summary=f"Visual similarity: {vision_cmp.visual_similarity_score:.1f}%.",
                        )
                    except GeminiExecutionError as exc:
                        pair_vision_failed = True
                        all_errors.append(f"VisionComparison: {exc.message}")
                        _record_log(
                            db,
                            investigation_id=investigation_id,
                            agent_name="VisionAgent",
                            action=f"Pairwise image comparison failed LOST-{lost_item.id} vs FOUND-{found_item.id}",
                            status="failed",
                            started_at=vc_start,
                            completed_at=utc_now(),
                            error_message=exc.message,
                        )

                context_cmp = None
                pair_context_failed = (
                    lost_ctx_fail or found_ctx_fail or lost_ctx is None or found_ctx is None
                )
                if not pair_context_failed:
                    cc_start = utc_now()
                    try:
                        context_cmp, cc_ms = self.context_agent.compare_context(
                            lost_public=_public_dict_for_context("lost", lost_item),
                            lost_context=lost_ctx,
                            found_public=_public_dict_for_context("found", found_item),
                            found_context=found_ctx,
                            lost_coords=(lost_item.latitude, lost_item.longitude),
                            found_coords=(found_item.latitude, found_item.longitude),
                        )
                        _record_log(
                            db,
                            investigation_id=investigation_id,
                            agent_name="ContextAgent",
                            action=f"Pairwise context comparison LOST-{lost_item.id} vs FOUND-{found_item.id}",
                            status="completed",
                            started_at=cc_start,
                            completed_at=utc_now(),
                            duration_ms=cc_ms,
                            output_summary=f"Description similarity: {context_cmp.description_similarity:.1f}%.",
                        )
                    except GeminiExecutionError as exc:
                        pair_context_failed = True
                        all_errors.append(f"ContextComparison: {exc.message}")
                        _record_log(
                            db,
                            investigation_id=investigation_id,
                            agent_name="ContextAgent",
                            action=f"Pairwise context comparison failed LOST-{lost_item.id} vs FOUND-{found_item.id}",
                            status="failed",
                            started_at=cc_start,
                            completed_at=utc_now(),
                            error_message=exc.message,
                        )

                m_start_perf = time.perf_counter()
                m_start = utc_now()
                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name="MatchingAgent",
                    action=f"Matching started LOST-{lost_item.id} vs FOUND-{found_item.id}",
                    status="running",
                    started_at=m_start,
                    completed_at=m_start,
                )

                eval_res: MatchEvaluationResult = self.matching_agent.evaluate_pair(
                    lost_item_id=lost_item.id,
                    found_item_id=found_item.id,
                    vision_cmp=vision_cmp,
                    vision_failed=pair_vision_failed,
                    context_cmp=context_cmp,
                    context_failed=pair_context_failed,
                    analysis_model=gemini_service.model_name or None,
                )
                m_ms = max(1, int((time.perf_counter() - m_start_perf) * 1000))

                _record_log(
                    db,
                    investigation_id=investigation_id,
                    agent_name="MatchingAgent",
                    action=f"Similarity calculated LOST-{lost_item.id} vs FOUND-{found_item.id}",
                    status="completed",
                    started_at=m_start,
                    completed_at=utc_now(),
                    duration_ms=m_ms,
                    output_summary=f"{eval_res.overall_score:.1f}% ({eval_res.match_classification}).",
                )

                if eval_res.overall_score >= settings.QUALIFYING_MATCH_THRESHOLD:
                    if existing_match:
                        match_row = existing_match
                    else:
                        match_row = Match(
                            lost_item_id=lost_item.id,
                            found_item_id=found_item.id,
                        )
                        db.add(match_row)

                    match_row.image_similarity = eval_res.image_similarity
                    match_row.description_similarity = eval_res.description_similarity
                    match_row.location_similarity = eval_res.location_similarity
                    match_row.time_similarity = eval_res.time_similarity
                    match_row.overall_score = eval_res.overall_score
                    match_row.explanation = eval_res.explanation
                    match_row.available_evidence = json.dumps(eval_res.available_evidence)
                    match_row.missing_evidence = json.dumps(eval_res.missing_evidence)
                    match_row.matching_evidence = json.dumps(eval_res.matching_evidence)
                    match_row.conflicting_evidence = json.dumps(eval_res.conflicting_evidence)
                    match_row.match_classification = eval_res.match_classification
                    match_row.analysis_model = eval_res.analysis_model
                    match_row.scoring_version = eval_res.scoring_version
                    match_row.investigation_id = investigation_id
                    match_row.status = "Potential Match"

                    if lost_item.status in ("Reported", "Under Investigation"):
                        lost_item.status = "Potential Match Found"
                    if found_item.status in ("Reported", "Under Investigation"):
                        found_item.status = "Potential Match Found"

                    try:
                        db.commit()
                    except ObjectDeletedError:
                        db.rollback()
                        continue
                    db.refresh(match_row)
                    persisted_matches += 1

                    _record_log(
                        db,
                        investigation_id=investigation_id,
                        agent_name="MatchingAgent",
                        action=f"Match persisted (MATCH-{match_row.id})",
                        status="completed",
                        duration_ms=0,
                        output_summary=f"Saved MATCH-{match_row.id} at {eval_res.overall_score:.1f}%.",
                    )

                    n_start = utc_now()
                    notifs = self.notification_agent.notify_match_parties(
                        db, match=match_row, lost_item=lost_item, found_item=found_item
                    )
                    if notifs:
                        _record_log(
                            db,
                            investigation_id=investigation_id,
                            agent_name="NotificationAgent",
                            action=f"Notification created for MATCH-{match_row.id}",
                            status="completed",
                            started_at=n_start,
                            completed_at=utc_now(),
                            duration_ms=0,
                            output_summary=f"Dispatched {len(notifs)} in-app match alert(s).",
                        )

            total_ms = max(1, int((time.perf_counter() - run_start_perf) * 1000))
            completed_at = utc_now()
            inv.match_count = persisted_matches
            inv.completed_at = completed_at

            if all_errors:
                inv.error_summary = " | ".join(dict.fromkeys(all_errors))[:1000]
                inv.investigation_status = (
                    "partially_completed" if persisted_matches > 0 or not trig_ctx_fail else "failed"
                )
            else:
                inv.investigation_status = "completed"
            db.commit()

            _record_log(
                db,
                investigation_id=investigation_id,
                agent_name=self.name,
                action=f"Investigation {inv.investigation_status}",
                status=inv.investigation_status,
                started_at=run_started_at,
                completed_at=completed_at,
                duration_ms=total_ms,
                output_summary=f"Evaluated {len(candidates)} candidate(s); persisted {persisted_matches} match(es).",
                error_message=inv.error_summary,
            )

    def dispatch_investigation(
        self, background_tasks: Any, db: Session, investigation_id: str
    ) -> bool:
        """Execute investigation inline on serverless runtimes or queue in background."""
        session_factory = sessionmaker(
            autocommit=False, autoflush=False, bind=db.get_bind()
        )
        if settings.RUN_INVESTIGATIONS_INLINE:
            self.execute_investigation(investigation_id, session_factory)
            return True
        background_tasks.add_task(
            self.execute_investigation,
            investigation_id,
            session_factory,
        )
        return False

    async def dispatch_investigation_async(
        self, background_tasks: Any, db: Session, investigation_id: str
    ) -> bool:
        """Async variant of dispatch_investigation avoiding event-loop blocking."""
        session_factory = sessionmaker(
            autocommit=False, autoflush=False, bind=db.get_bind()
        )
        if settings.RUN_INVESTIGATIONS_INLINE:
            await run_in_threadpool(
                self.execute_investigation, investigation_id, session_factory
            )
            return True
        background_tasks.add_task(
            self.execute_investigation,
            investigation_id,
            session_factory,
        )
        return False

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Execute an investigation synchronously when invoked via BaseAgent contract."""
        inv_id = agent_input.case_id
        self.execute_investigation(inv_id)
        return AgentOutput(
            agent_name=self.name,
            status="completed",
            data={"investigation_id": inv_id},
            reasoning_summary=f"Executed investigation {inv_id}.",
        )


orchestrator_agent = OrchestratorAgent()
