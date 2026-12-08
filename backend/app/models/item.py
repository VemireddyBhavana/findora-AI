"""LostItem, FoundItem, and ConfidentialOwnershipDetail SQLAlchemy models."""

from datetime import UTC, datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class LostItem(Base):
    """Lost item report submitted by a user."""

    __tablename__ = "lost_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_name = Column(String(160), nullable=False, index=True)
    category = Column(String(60), nullable=False, index=True)
    description = Column(Text, nullable=False)
    colour = Column(String(60), nullable=False)
    brand = Column(String(80), nullable=True)
    last_seen_location = Column(String(200), nullable=False, index=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    date_lost = Column(String(20), nullable=False, index=True)
    time_lost = Column(String(20), nullable=False)
    distinguishing_features = Column(Text, nullable=True)
    image_path = Column(String(255), nullable=True)
    contact_preference = Column(String(80), nullable=False)
    status = Column(String(40), nullable=False, default="Reported", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    reporter = relationship("User", back_populates="lost_items")
    matches = relationship(
        "Match", back_populates="lost_item", cascade="all, delete-orphan"
    )


class FoundItem(Base):
    """Found item report submitted by a user."""

    __tablename__ = "found_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    item_name = Column(String(160), nullable=False, index=True)
    category = Column(String(60), nullable=False, index=True)
    description = Column(Text, nullable=False)
    found_location = Column(String(200), nullable=False, index=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    date_found = Column(String(20), nullable=False, index=True)
    time_found = Column(String(20), nullable=False)
    image_path = Column(String(255), nullable=True)
    item_condition = Column(String(60), nullable=False)
    storage_location = Column(String(200), nullable=False)
    status = Column(String(40), nullable=False, default="Reported", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    finder = relationship("User", back_populates="found_items")
    confidential_detail = relationship(
        "ConfidentialOwnershipDetail",
        back_populates="found_item",
        uselist=False,
        cascade="all, delete-orphan",
    )
    matches = relationship(
        "Match", back_populates="found_item", cascade="all, delete-orphan"
    )


class ConfidentialOwnershipDetail(Base):
    """Private ownership verification details isolated from public API responses."""

    __tablename__ = "confidential_ownership_details"

    id = Column(Integer, primary_key=True, index=True)
    found_item_id = Column(
        Integer,
        ForeignKey("found_items.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    confidential_details = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    found_item = relationship("FoundItem", back_populates="confidential_detail")


class StoredImage(Base):
    """Database-backed binary image store for serverless deployments without shared disk."""

    __tablename__ = "stored_images"

    filename = Column(String(64), primary_key=True)
    mime_type = Column(String(64), nullable=False)
    data = Column(LargeBinary, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
