"""Matches, Verification, Notifications, Recovery Tokens, and Agent Logs SQLAlchemy models."""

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
    status = Column(String(40), nullable=False, default="Potential Match", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    lost_item = relationship("LostItem", back_populates="matches")
    found_item = relationship("FoundItem", back_populates="matches")


class VerificationChallenge(Base):
    """Protected ownership verification challenge for a candidate match (Phase 5)."""

    __tablename__ = "verification_challenges"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(
        Integer, ForeignKey("matches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    claimant_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    protected_questions_json = Column(Text, nullable=False)
    protected_answers_json = Column(Text, nullable=False)
    attempt_count = Column(Integer, nullable=False, default=0)
    max_attempts = Column(Integer, nullable=False, default=3)
    verification_status = Column(String(40), nullable=False, default="Pending", index=True)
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
    match_id = Column(
        Integer, ForeignKey("matches.id", ondelete="CASCADE"), nullable=False, index=True
    )
    approved_user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash = Column(String(255), nullable=False, unique=True, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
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
