"""Pydantic schemas package."""

from app.schemas.auth import (
    AuthResponse,
    UserLoginRequest,
    UserPublicResponse,
    UserRegisterRequest,
    UserUpdateRequest,
)
from app.schemas.report import (
    ActivityTrendItem,
    AdminStatsResponse,
    CategoryCountItem,
    CombinedReportItem,
    DashboardStatsResponse,
    FoundItemOwnerResponse,
    FoundItemPublicResponse,
    FoundItemUpdateRequest,
    LostItemOwnerResponse,
    LostItemPublicResponse,
    LostItemUpdateRequest,
    MyReportsResponse,
    NotificationListResponse,
    NotificationResponse,
    PaginatedReportsResponse,
)

__all__ = [
    "AuthResponse",
    "UserLoginRequest",
    "UserPublicResponse",
    "UserRegisterRequest",
    "UserUpdateRequest",
    "ActivityTrendItem",
    "AdminStatsResponse",
    "CategoryCountItem",
    "CombinedReportItem",
    "DashboardStatsResponse",
    "FoundItemOwnerResponse",
    "FoundItemPublicResponse",
    "FoundItemUpdateRequest",
    "LostItemOwnerResponse",
    "LostItemPublicResponse",
    "LostItemUpdateRequest",
    "MyReportsResponse",
    "NotificationListResponse",
    "NotificationResponse",
    "PaginatedReportsResponse",
]
