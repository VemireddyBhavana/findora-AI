"""Pydantic schemas for lost/found reports, dashboard statistics, notifications, and admin."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.ai import AgentLogResponse


class LostItemPublicResponse(BaseModel):
    """Public-safe schema for a lost item report (excludes private contact info)."""

    id: int
    user_id: int
    type: str = "lost"
    item_name: str
    category: str
    description: str
    colour: str
    brand: str | None = None
    last_seen_location: str
    latitude: float | None = None
    longitude: float | None = None
    date_lost: str
    time_lost: str
    distinguishing_features: str | None = None
    image_url: str | None = None
    status: str
    match_count: int = 0
    created_at: datetime
    updated_at: datetime


class LostItemOwnerResponse(LostItemPublicResponse):
    """Owner/admin schema including contact preference."""

    contact_preference: str


class LostItemUpdateRequest(BaseModel):
    """Permitted fields for updating a lost item report."""

    item_name: str | None = Field(default=None, min_length=2, max_length=160)
    category: str | None = Field(default=None, min_length=2, max_length=60)
    description: str | None = Field(default=None, min_length=10)
    colour: str | None = Field(default=None, min_length=1, max_length=60)
    brand: str | None = Field(default=None, max_length=80)
    last_seen_location: str | None = Field(default=None, min_length=2, max_length=200)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    date_lost: str | None = Field(default=None, min_length=4, max_length=20)
    time_lost: str | None = Field(default=None, min_length=3, max_length=20)
    distinguishing_features: str | None = None
    contact_preference: str | None = Field(default=None, min_length=2, max_length=80)


class FoundItemPublicResponse(BaseModel):
    """Public-safe schema for a found item report (strictly excludes confidential_details and exact storage)."""

    id: int
    user_id: int
    type: str = "found"
    item_name: str
    category: str
    description: str
    found_location: str
    latitude: float | None = None
    longitude: float | None = None
    date_found: str
    time_found: str
    image_url: str | None = None
    item_condition: str
    status: str
    match_count: int = 0
    created_at: datetime
    updated_at: datetime


class FoundItemOwnerResponse(FoundItemPublicResponse):
    """Owner/admin schema including storage location (confidential_details still excluded unless explicitly needed)."""

    storage_location: str
    has_confidential_details: bool = True


class FoundItemUpdateRequest(BaseModel):
    """Permitted fields for updating a found item report."""

    item_name: str | None = Field(default=None, min_length=2, max_length=160)
    category: str | None = Field(default=None, min_length=2, max_length=60)
    description: str | None = Field(default=None, min_length=10)
    found_location: str | None = Field(default=None, min_length=2, max_length=200)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    date_found: str | None = Field(default=None, min_length=4, max_length=20)
    time_found: str | None = Field(default=None, min_length=3, max_length=20)
    item_condition: str | None = Field(default=None, min_length=2, max_length=60)
    storage_location: str | None = Field(default=None, min_length=2, max_length=200)


class CombinedReportItem(BaseModel):
    """Unified public item representation for Explore Items search & filtering."""

    id: int
    report_key: str
    type: str
    item_name: str
    category: str
    description: str
    location: str
    latitude: float | None = None
    longitude: float | None = None
    event_date: str
    event_time: str
    colour: str | None = None
    brand: str | None = None
    item_condition: str | None = None
    image_url: str | None = None
    status: str
    match_count: int = 0
    created_at: datetime


class PaginatedReportsResponse(BaseModel):
    """Paginated response for public item search."""

    items: list[CombinedReportItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class MyReportsResponse(BaseModel):
    """Authenticated user's lost and found reports."""

    lost_reports: list[LostItemOwnerResponse]
    found_reports: list[FoundItemOwnerResponse]


class CategoryCountItem(BaseModel):
    """Database-derived lost vs found count per category."""

    category: str
    lost: int
    found: int


class ActivityTrendItem(BaseModel):
    """Database-derived daily report activity."""

    date: str
    lost: int
    found: int
    recovered: int


class InvestigationStatusItem(BaseModel):
    """Database-derived count per investigation status."""

    status: str
    count: int


class MatchScoreBucketItem(BaseModel):
    """Database-derived match distribution across similarity score bands."""

    bucket: str
    count: int


class AgentExecutionStatItem(BaseModel):
    """Aggregated real execution metrics per AI agent."""

    agent_name: str
    total_runs: int
    completed_runs: int
    failed_runs: int
    avg_duration_ms: int | None = None


class DashboardStatsResponse(BaseModel):
    """Real SQLite-derived dashboard statistics."""

    total_lost_reports: int
    total_found_reports: int
    total_ai_matches: int
    total_recovered_items: int
    active_investigations: int = 0
    completed_investigations: int = 0
    failed_investigations: int = 0
    total_claims: int = 0
    active_claims: int = 0
    pending_verification_claims: int = 0
    pending_review_claims: int = 0
    approved_claims: int = 0
    completed_recoveries: int = 0
    recovery_rate: float | None = None
    category_distribution: list[CategoryCountItem]
    activity_over_time: list[ActivityTrendItem]
    investigation_status_distribution: list[InvestigationStatusItem] = Field(default_factory=list)
    match_score_distribution: list[MatchScoreBucketItem] = Field(default_factory=list)
    agent_execution_stats: list[AgentExecutionStatItem] = Field(default_factory=list)
    recent_reports: list[CombinedReportItem]
    recent_ai_activity: list[AgentLogResponse] = Field(default_factory=list)


class NotificationResponse(BaseModel):
    """User notification schema."""

    id: int
    notification_type: str
    title: str
    message: str
    related_entity_id: str | None = None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationListResponse(BaseModel):
    """List of user notifications with unread count."""

    notifications: list[NotificationResponse]
    unread_count: int


class AdminStatsResponse(BaseModel):
    """Administrator-only database statistics."""

    total_users: int
    total_lost_reports: int
    total_found_reports: int
    total_matches: int
    total_recoveries: int
    active_claims: int = 0
    pending_verification_claims: int = 0
    pending_review_claims: int = 0
    approved_claims: int = 0
    completed_recoveries: int = 0
    recent_reports: list[CombinedReportItem]
