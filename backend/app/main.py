"""Main FastAPI entry point for Findora AI."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.agents.orchestrator import mark_interrupted_investigations
from app.config import settings
from app.database import SessionLocal, init_db
from app.routes import (
    admin,
    agents,
    auth,
    chatbot,
    claims,
    dashboard,
    health,
    investigations,
    matches,
    notifications,
    recovery,
    reports,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize database tables, upload storage, and recover interrupted investigations."""
    if settings.DATABASE_URL.startswith("sqlite:///"):
        db_file = settings.DATABASE_URL.replace("sqlite:///", "", 1)
        if db_file and db_file != ":memory:":
            Path(db_file).parent.mkdir(parents=True, exist_ok=True)
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    init_db()
    with SessionLocal() as db:
        mark_interrupted_investigations(db)
    yield


app = FastAPI(
    title=settings.APP_TITLE,
    version=settings.APP_VERSION,
    description="Findora AI — Autonomous AI-Powered Lost & Found Detective API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Attach defensive browser security headers to every HTTP response."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy",
        "camera=(self), microphone=(), geolocation=(self)",
    )
    response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    forwarded_proto = request.headers.get("X-Forwarded-Proto", "").lower()
    if settings.COOKIE_SECURE or forwarded_proto == "https":
        response.headers.setdefault(
            "Strict-Transport-Security",
            "max-age=31536000; includeSubDomains",
        )
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception):
    """Return a safe error response without exposing sensitive details."""
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An internal server error occurred.",
            "error_type": type(exc).__name__,
        },
    )


_static_root = Path(settings.STATIC_DIR)
_serve_spa = settings.SERVE_FRONTEND and (_static_root / "index.html").is_file()

if not _serve_spa:

    @app.get("/", tags=["Root"])
    def read_root():
        """Return basic API metadata."""
        return {
            "message": "Welcome to Findora AI API",
            "version": settings.APP_VERSION,
        }


app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(investigations.router, prefix="/api")
app.include_router(matches.router, prefix="/api")
app.include_router(agents.router, prefix="/api")
app.include_router(chatbot.router, prefix="/api")
app.include_router(claims.router, prefix="/api")
app.include_router(recovery.router, prefix="/api")

if _serve_spa:
    if (_static_root / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=str(_static_root / "assets")), name="frontend_assets")

    @app.get("/", include_in_schema=False)
    def serve_spa_index():
        """Serve the built React SPA entrypoint."""
        return FileResponse(_static_root / "index.html")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa_fallback(full_path: str):
        """Serve static SPA files safely or fall back to index.html for client routes."""
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        static_resolved = _static_root.resolve()
        candidate = (static_resolved / full_path).resolve()
        if candidate.is_relative_to(static_resolved) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_static_root / "index.html")
