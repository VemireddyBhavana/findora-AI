"""Centralized environment and application configuration for Findora AI."""

import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    """Application settings loaded from environment variables."""

    APP_TITLE: str = "Findora AI API"
    APP_VERSION: str = "1.0.0"
    SERVICE_NAME: str = "Findora AI"

    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "").strip()

    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./findora.db").strip()
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "uploads").strip()
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:5173").strip()

    JWT_SECRET_KEY: str = (
        os.getenv("JWT_SECRET_KEY", "").strip() or secrets.token_urlsafe(32)
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256").strip() or "HS256"
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440") or "1440")
    AUTH_COOKIE_NAME: str = "findora_access_token"
    MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        """Resolve the local upload directory path relative to backend root."""
        path = Path(self.UPLOAD_DIR)
        if not path.is_absolute():
            path = BASE_DIR / path
        return path

    @property
    def cors_origins(self) -> list[str]:
        """Return allowed CORS origins from FRONTEND_URL."""
        origins = [
            origin.strip().rstrip("/")
            for origin in self.FRONTEND_URL.split(",")
            if origin.strip()
        ]
        return origins or ["http://localhost:5173"]


settings = Settings()
