"""Health and AI configuration status endpoints."""

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import check_db_connection
from app.services.gemini_service import gemini_service

router = APIRouter(tags=["System Health"])


@router.get("/health")
def health_check():
    """Return service health and verified SQLite database connectivity."""
    db_connected = check_db_connection()
    if not db_connected:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "unhealthy",
                "service": settings.SERVICE_NAME,
                "database": "disconnected",
            },
        )

    return {
        "status": "healthy",
        "service": settings.SERVICE_NAME,
        "database": "connected",
    }


@router.get("/ai/status")
def ai_status():
    """Return whether Gemini API configuration is present and operational."""
    return gemini_service.get_status()
