"""Matches, Investigations, ReportAnalysis, Verification, Notifications, Recovery Tokens, and Agent Logs models."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class Investigation(Base):
    """Autonomous multi-agent investigation run triggered by a lost or found report."""

    __tablename__ = "investigations"

    id = Column(Integer, primary_key=True, index=True)
    investigation_id = Column(String(64), unique=True, nullable=False, index=True)
    trigger_report_id = Column(Integer, nullable=False, index=True)
    trigger_report_type = Column(String(20), nullable=False, index=True)
    trigger_version_hash = Column(String(64), nullable=False, index=True)
    triggered_by = Column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    investigation_status = Column(String(30), nullable=False, default="queued", index=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    candidate_count = Column(Integer, nullable=False, default=0)
    match_count = Column(Integer, nullable=False, default=0)
    error_summary = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class ReportAnalysis(Base):
    """Cached Gemini multimodal image and context analysis per report version."""

    __tablename__ = "report_analyses"
    __table_args__ = (
        UniqueConstraint(
            "report_type",
            "report_id",
            "content_hash",
            name="uq_report_analysis_version",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(Integer, nullable=False, index=True)
    report_type = Column(String(20), nullable=False, index=True)
    content_hash = Column(String(64), nullable=False, index=True)
    image_analysis = Column(Text, nullable=True)
    context_analysis = Column(Text, nullable=True)
    image_status = Column(String(30), nullable=False, default="pending")
    context_status = Column(String(30), nullable=False, default="pending")
    analysis_status = Column(String(30), nullable=False, default="pending", index=True)
    model_name = Column(String(80), nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )


class Match(Base):
    """Candidate match between a lost item and a found item (Phase 4)."""

    __tablename__ = "matches"
    __table_args__ = (
        UniqueConstraint("lost_item_id", "found_item_id", name="uq_lost_found_match"),
    )

    id = Column(Integer, primary_key=True, index=True)
    lost_item_id = Column(
        Integer, ForeignKey("lost_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    found_item_id = Column(
        Integer, ForeignKey("found_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    image_similarity = Column(Float, nullable=True)
    description_similarity = Column(Float, nullable=True)
    location_similarity = Column(Float, nullable=True)
    time_similarity = Column(Float, nullable=True)
    overall_score = Column(Float, nullable=True)
    explanation = Column(Text, nullable=True)
    available_evidence = Column(Text, nullable=True)
    missing_evidence = Column(Text, nullable=True)
    matching_evidence = Column(Text, nullable=True)
    conflicting_evidence = Column(Text, nullable=True)
    match_classification = Column(String(60), nullable=True)
    analysis_model = Column(String(80), nullable=True)
    scoring_version = Column(String(40), nullable=True)
    investigation_id = Column(String(64), nullable=True, index=True)
    status = Column(String(40), nullable=False, default="Potential Match", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    lost_item = relationship("LostItem", back_populates="matches")
    found_item = relationship("FoundItem", back_populates="matches")


class OwnershipClaim(Base):
    """Controlled ownership verification & human approval claim lifecycle (Phase 5)."""

    __tablename__ = "ownership_claims"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(
        Integer, ForeignKey("matches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lost_item_id = Column(
        Integer, ForeignKey("lost_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    found_item_id = Column(
        Integer, ForeignKey("found_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    claimant_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    finder_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    claim_status = Column(
        String(40), nullable=False, default="pending_verification", index=True
    )
    verification_status = Column(
        String(40), nullable=False, default="not_started", index=True
    )
    verification_score = Column(Float, nullable=True)
    verification_summary = Column(Text, nullable=True)
    conflicting_evidence_json = Column(Text, nullable=True)
    attempt_count = Column(Integer, nullable=False, default=0)
    reviewed_by = Column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    review_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )
    recovered_at = Column(DateTime(timezone=True), nullable=True)


class VerificationChallenge(Base):
    """Protected ownership verification challenge for a candidate match & claim (Phase 5)."""

    __tablename__ = "verification_challenges"

    id = Column(Integer, primary_key=True, index=True)
    challenge_id = Column(String(64), unique=True, nullable=True, index=True)
    claim_id = Column(
        Integer, ForeignKey("ownership_claims.id", ondelete="CASCADE"), nullable=True, index=True
    )
    match_id = Column(
        Integer, ForeignKey("matches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    claimant_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    protected_questions_json = Column(Text, nullable=False)
    protected_answers_json = Column(Text, nullable=False)
    submitted_answers_json = Column(Text, nullable=True)
    last_evaluation_json = Column(Text, nullable=True)
    last_score = Column(Float, nullable=True)
    attempt_count = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=3)
    verification_status = Column(String(40), nullable=False, default="pending", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    expires_at = Column(DateTime(timezone=True), nullable=True)


class Notification(Base):
    """User notification record."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    notification_type = Column(String(40), nullable=False, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    related_entity_id = Column(String(64), nullable=True)
    is_read = Column(Boolean, nullable=False, default=False, index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)

    user = relationship("User", back_populates="notifications")


class RecoveryToken(Base):
    """Hashed single-use collection recovery token issued after claim approval (Phase 5)."""

    __tablename__ = "recovery_tokens"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(
        Integer, ForeignKey("ownership_claims.id", ondelete="CASCADE"), nullable=True, index=True
    )
    match_id = Column(
        Integer, ForeignKey("matches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    found_item_id = Column(
        Integer, ForeignKey("found_items.id", ondelete="CASCADE"), nullable=True, index=True
    )
    approved_user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash = Column(String(255), nullable=False, unique=True, index=True)
    token_prefix = Column(String(16), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    revoked_reason = Column(String(160), nullable=True)
    confirmed_by = Column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)


class AgentLog(Base):
    """Execution audit log for multi-agent investigations (Phase 4+)."""

    __tablename__ = "agent_logs"

    id = Column(Integer, primary_key=True, index=True)
    investigation_id = Column(String(64), nullable=False, index=True)
    agent_name = Column(String(80), nullable=False, index=True)
    action = Column(String(200), nullable=False)
    status = Column(String(40), nullable=False, index=True)
    started_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    duration_ms = Column(Integer, nullable=True)
    output_summary = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
