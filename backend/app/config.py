"""Centralized environment and application configuration for Findora AI."""

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _is_vercel_runtime() -> bool:
    """Return True when executing inside Vercel serverless runtime."""
    return bool(os.getenv("VERCEL", "").strip() or os.getenv("VERCEL_ENV", "").strip())


def _env_flag(name: str, default: bool = False) -> bool:
    """Parse boolean environment variable with explicit fallback."""
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() == "true"


def _normalize_database_url(is_vercel: bool) -> str:
    """Normalize DATABASE_URL for SQLAlchemy + psycopg3 and writable serverless fallback."""
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        return "sqlite:////tmp/findora.db" if is_vercel else "sqlite:///./findora.db"
    if raw.startswith("postgres://"):
        return "postgresql+psycopg://" + raw[len("postgres://") :]
    if raw.startswith("postgresql://"):
        return "postgresql+psycopg://" + raw[len("postgresql://") :]
    return raw


_IS_VERCEL = _is_vercel_runtime()


class Settings:
    """Application settings loaded from environment variables."""

    APP_TITLE: str = "Findora AI API"
    APP_VERSION: str = "1.0.0"
    SERVICE_NAME: str = "Findora AI"

    IS_VERCEL: bool = _IS_VERCEL
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "").strip()

    DATABASE_URL: str = _normalize_database_url(_IS_VERCEL)
    UPLOAD_DIR: str = (
        os.getenv("UPLOAD_DIR", "").strip()
        or ("/tmp/uploads" if _IS_VERCEL else "uploads")
    )
    GCS_BUCKET: str = os.getenv("GCS_BUCKET", "").strip()
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:5173").strip()

    JWT_SECRET_KEY: str = (
        os.getenv("JWT_SECRET_KEY", "").strip() or secrets.token_urlsafe(32)
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256").strip() or "HS256"
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440") or "1440")
    AUTH_RATE_LIMIT_MAX_ATTEMPTS: int = int(
        os.getenv("AUTH_RATE_LIMIT_MAX_ATTEMPTS", "25") or "25"
    )
    AUTH_RATE_LIMIT_WINDOW_SECONDS: int = int(
        os.getenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60") or "60"
    )
    AUTH_COOKIE_NAME: str = "findora_access_token"
    COOKIE_SECURE: bool = _env_flag("COOKIE_SECURE", default=_IS_VERCEL)
    COOKIE_SAMESITE: str = (os.getenv("COOKIE_SAMESITE", "lax").strip().lower() or "lax")
    RUN_INVESTIGATIONS_INLINE: bool = _env_flag(
        "RUN_INVESTIGATIONS_INLINE", default=_IS_VERCEL
    )
    SERVE_FRONTEND: bool = os.getenv("SERVE_FRONTEND", "false").strip().lower() == "true"
    STATIC_DIR: str = os.getenv("STATIC_DIR", "/app/static").strip()
    MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024

    # Phase 4 AI & Investigation Settings
    GEMINI_TIMEOUT_SECONDS: int = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "30") or "30")
    GEMINI_MAX_RETRIES: int = int(os.getenv("GEMINI_MAX_RETRIES", "4") or "4")
    GEMINI_MAX_CONCURRENCY: int = int(os.getenv("GEMINI_MAX_CONCURRENCY", "3") or "3")
    MAX_INVESTIGATION_CANDIDATES: int = int(
        os.getenv("MAX_INVESTIGATION_CANDIDATES", "8") or "8"
    )
    QUALIFYING_MATCH_THRESHOLD: float = float(
        os.getenv("QUALIFYING_MATCH_THRESHOLD", "60.0") or "60.0"
    )

    # Phase 5 Ownership Verification & Secure QR Recovery Settings
    VERIFICATION_MAX_ATTEMPTS: int = int(os.getenv("VERIFICATION_MAX_ATTEMPTS", "3") or "3")
    VERIFICATION_CHALLENGE_EXPIRE_MINUTES: int = int(
        os.getenv("VERIFICATION_CHALLENGE_EXPIRE_MINUTES", "15") or "15"
    )
    VERIFICATION_PASS_THRESHOLD: float = float(
        os.getenv("VERIFICATION_PASS_THRESHOLD", "80.0") or "80.0"
    )
    VERIFICATION_INCONCLUSIVE_THRESHOLD: float = float(
        os.getenv("VERIFICATION_INCONCLUSIVE_THRESHOLD", "50.0") or "50.0"
    )
    RECOVERY_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("RECOVERY_TOKEN_EXPIRE_MINUTES", "30") or "30"
    )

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
