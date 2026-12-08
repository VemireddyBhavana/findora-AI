"""Deterministic tests for security headers, auth rate limiting, offline AI behavior, and query correctness."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.config import settings
from app.database import Base, get_db
from app.main import app as fastapi_app
from app.models.workflow import Match
from app.routes import reports as reports_route


def _build_client(tmp_path, monkeypatch):
    db_path = tmp_path / "sec_test.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{db_path}", connect_args={"check_same_thread": False}
    )

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_connection, _):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "UPLOAD_DIR", str(upload_dir))
    monkeypatch.setattr(reports_route, "AUTO_TRIGGER_INVESTIGATION", False)
    fastapi_app.dependency_overrides[get_db] = override_db
    return SessionLocal, engine


def test_security_headers_present_and_hsts_on_https(tmp_path, monkeypatch):
    """All HTTP responses include defensive security headers and HSTS when HTTPS is signalled."""
    _build_client(tmp_path, monkeypatch)
    try:
        with TestClient(fastapi_app) as client:
            res = client.get("/api/health")
            assert res.status_code == 200
            assert res.headers.get("X-Content-Type-Options") == "nosniff"
            assert res.headers.get("X-Frame-Options") == "DENY"
            assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
            assert "camera=(self)" in (res.headers.get("Permissions-Policy") or "")
            assert res.headers.get("Cross-Origin-Opener-Policy") == "same-origin"

            https_res = client.get("/api/health", headers={"X-Forwarded-Proto": "https"})
            assert "max-age=" in (https_res.headers.get("Strict-Transport-Security") or "")
    finally:
        fastapi_app.dependency_overrides.clear()


def test_auth_login_rate_limiting_enforced(tmp_path, monkeypatch):
    """Repeated auth login requests from the same client IP trigger HTTP 429 with Retry-After."""
    _build_client(tmp_path, monkeypatch)
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_MAX_ATTEMPTS", 3)
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_WINDOW_SECONDS", 60)
    try:
        with TestClient(fastapi_app) as client:
            for _ in range(3):
                r = client.post(
                    "/api/auth/login",
                    json={"email": "nobody@example.com", "password": "WrongPassword123!"},
                    headers={"X-Forwarded-For": "203.0.113.50"},
                )
                assert r.status_code == 401
            blocked = client.post(
                "/api/auth/login",
                json={"email": "nobody@example.com", "password": "WrongPassword123!"},
                headers={"X-Forwarded-For": "203.0.113.50"},
            )
            assert blocked.status_code == 429
            assert int(blocked.headers.get("Retry-After", "0")) >= 1
    finally:
        fastapi_app.dependency_overrides.clear()


def test_unconfigured_gemini_reports_honest_unavailable_status(tmp_path, monkeypatch):
    """Fresh evaluator without GEMINI_API_KEY gets honest unavailable status rather than fabricated AI output."""
    _build_client(tmp_path, monkeypatch)
    from app.services.gemini_service import gemini_service

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(gemini_service, "_api_key", "")
    try:
        with TestClient(fastapi_app) as client:
            ai_status = client.get("/api/ai/status")
            assert ai_status.status_code == 200
            data = ai_status.json()
            assert data["configured"] is False
            assert data["operational"] is False
            assert data["status"] == "pending"

            u = client.post(
                "/api/auth/register",
                json={
                    "full_name": "Offline Eval",
                    "email": "offline_eval@example.com",
                    "password": "StrongPassword123!",
                },
            ).json()
            chat_res = client.post(
                "/api/ai/chat",
                headers={"Authorization": f"Bearer {u['access_token']}"},
                json={"message": "Any matches?", "history": []},
            )
            assert chat_res.status_code == 503
    finally:
        fastapi_app.dependency_overrides.clear()


def test_batch_report_counts_and_match_list_authorization(tmp_path, monkeypatch):
    """Batch report match counts and authorized match listing return accurate counts without leaking other users' matches."""
    SessionLocal, _ = _build_client(tmp_path, monkeypatch)
    try:
        with TestClient(fastapi_app) as client:
            ua = client.post(
                "/api/auth/register",
                json={"full_name": "User A", "email": "ba@example.com", "password": "StrongPassword123!"},
            ).json()
            ub = client.post(
                "/api/auth/register",
                json={"full_name": "User B", "email": "bb@example.com", "password": "StrongPassword123!"},
            ).json()
            uc = client.post(
                "/api/auth/register",
                json={"full_name": "User C", "email": "bc@example.com", "password": "StrongPassword123!"},
            ).json()
            ha = {"Authorization": f"Bearer {ua['access_token']}"}
            hb = {"Authorization": f"Bearer {ub['access_token']}"}
            hc = {"Authorization": f"Bearer {uc['access_token']}"}

            lost = client.post(
                "/api/reports/lost",
                headers=ha,
                data={
                    "item_name": "Canvas Laptop Backpack",
                    "category": "Bags",
                    "description": "Navy canvas backpack with brass zipper pulls.",
                    "colour": "Blue",
                    "last_seen_location": "Engineering Hall",
                    "date_lost": "2026-12-08",
                    "time_lost": "09:15",
                    "contact_preference": "In-App Only",
                },
            ).json()
            found = client.post(
                "/api/reports/found",
                headers=hb,
                data={
                    "item_name": "Navy Canvas Backpack",
                    "category": "Bags",
                    "description": "Found navy backpack near engineering staircase.",
                    "found_location": "Engineering Hall Lobby",
                    "date_found": "2026-12-08",
                    "time_found": "10:00",
                    "item_condition": "Good",
                    "storage_location": "Desk Locker A",
                    "confidential_details": "Keychain inside side mesh pocket",
                },
            ).json()

            with SessionLocal() as db:
                db.add(
                    Match(
                        lost_item_id=lost["id"],
                        found_item_id=found["id"],
                        description_similarity=85.0,
                        location_similarity=90.0,
                        time_similarity=92.0,
                        overall_score=87.6,
                        status="Potential Match",
                    )
                )
                db.commit()

            explore = client.get("/api/reports").json()
            assert explore["total"] == 2
            assert all(item["match_count"] == 1 for item in explore["items"])

            assert len(client.get("/api/matches", headers=ha).json()) == 1
            assert len(client.get("/api/matches", headers=hb).json()) == 1
            assert len(client.get("/api/matches", headers=hc).json()) == 0
    finally:
        fastapi_app.dependency_overrides.clear()
