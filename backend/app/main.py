"""Main FastAPI entry point for Findora AI."""

from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import init_db
from app.routes import admin, auth, dashboard, health, notifications, reports


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize required database tables and local storage directories."""
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    init_db()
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
