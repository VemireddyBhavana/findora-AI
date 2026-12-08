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


def test_gcs_storage_backend_upload_read_and_delete(tmp_path, monkeypatch):
    """When GCS_BUCKET is set, validated images upload, serve, read for Vision, and delete via GCS."""
    import asyncio
    import io

    from PIL import Image
    from starlette.datastructures import UploadFile

    from app.utils import image_storage

    store: dict[str, bytes] = {}

    class _FakeBlob:
        def __init__(self, key: str):
            self.key = key

        def upload_from_string(self, data: bytes, content_type: str | None = None):
            store[self.key] = data

        def exists(self) -> bool:
            return self.key in store

        def download_as_bytes(self) -> bytes:
            return store[self.key]

        def delete(self):
            store.pop(self.key, None)

    class _FakeBucket:
        def blob(self, key: str) -> _FakeBlob:
            return _FakeBlob(key)

    _build_client(tmp_path, monkeypatch)
    monkeypatch.setattr(settings, "GCS_BUCKET", "findora-test-bucket")
    monkeypatch.setattr(image_storage, "_get_gcs_bucket", lambda: _FakeBucket())
    try:
        buf = io.BytesIO()
        Image.new("RGB", (32, 32), (10, 40, 200)).save(buf, format="PNG")
        buf.seek(0)
        uf = UploadFile(file=buf, filename="photo.png")
        saved_name = asyncio.run(image_storage.validate_and_save_image(uf))
        assert saved_name.endswith(".png")
        assert f"uploads/{saved_name}" in store

        loaded = image_storage.read_stored_image_bytes(saved_name)
        assert loaded is not None and loaded[1] == "image/png" and len(loaded[0]) > 0

        with TestClient(fastapi_app) as client:
            res = client.get(f"/api/uploads/{saved_name}")
            assert res.status_code == 200
            assert res.headers.get("content-type") == "image/png"
            assert client.get("/api/uploads/..%2Fsecret.png").status_code == 404

        image_storage.delete_stored_image(saved_name)
        assert f"uploads/{saved_name}" not in store
    finally:
        fastapi_app.dependency_overrides.clear()


def test_database_init_db_uses_portable_inspector(tmp_path):
    """init_db initializes all tables, additive columns, and indexes cleanly using SQLAlchemy inspect."""
    from sqlalchemy import inspect

    from app.database import init_db

    db_path = tmp_path / "portable_init.db"
    eng = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    init_db(target_engine=eng)
    insp = inspect(eng)
    for table in ("users", "lost_items", "found_items", "matches", "recovery_tokens", "agent_logs"):
        assert insp.has_table(table)
    eng.dispose()


def test_agents_status_endpoint_and_claim_cancel_authorization(tmp_path, monkeypatch):
    """Verify /api/agents/status returns all 7 agents cleanly and claim cancellation enforces ownership."""
    SessionLocal, _ = _build_client(tmp_path, monkeypatch)
    try:
        with TestClient(fastapi_app) as client:
            ua = client.post(
                "/api/auth/register",
                json={"full_name": "Agent User A", "email": "ag_a@example.com", "password": "StrongPassword123!"},
            ).json()
            ub = client.post(
                "/api/auth/register",
                json={"full_name": "Agent User B", "email": "ag_b@example.com", "password": "StrongPassword123!"},
            ).json()
            ha = {"Authorization": f"Bearer {ua['access_token']}"}
            hb = {"Authorization": f"Bearer {ub['access_token']}"}

            agents = client.get("/api/agents/status", headers=ha)
            assert agents.status_code == 200
            agent_list = agents.json()
            assert len(agent_list) == 7
            assert all(a["implemented"] is True for a in agent_list)

            lost = client.post(
                "/api/reports/lost",
                headers=ha,
                data={
                    "item_name": "Black Leather Wallet",
                    "category": "Wallets",
                    "description": "Black bifold wallet with silver corner clip.",
                    "colour": "Black",
                    "last_seen_location": "Student Union",
                    "date_lost": "2026-12-08",
                    "time_lost": "14:00",
                    "contact_preference": "In-App Only",
                },
            ).json()
            found = client.post(
                "/api/reports/found",
                headers=hb,
                data={
                    "item_name": "Black Wallet",
                    "category": "Wallets",
                    "description": "Found black leather wallet near union cafe.",
                    "found_location": "Student Union Cafe",
                    "date_found": "2026-12-08",
                    "time_found": "14:30",
                    "item_condition": "Good",
                    "storage_location": "Locker 5",
                    "confidential_details": "Library card ending 4421 inside",
                },
            ).json()

            with SessionLocal() as db:
                match = Match(
                    lost_item_id=lost["id"],
                    found_item_id=found["id"],
                    description_similarity=82.0,
                    overall_score=84.0,
                    status="Potential Match",
                )
                db.add(match)
                db.commit()
                db.refresh(match)
                match_id = match.id

            claim = client.post("/api/claims", headers=ha, json={"match_id": match_id}).json()
            # Finder cannot cancel claimant's claim (403); claimant can cancel (200)
            assert client.post(f"/api/claims/{claim['id']}/cancel", headers=hb).status_code == 403
            cancelled = client.post(f"/api/claims/{claim['id']}/cancel", headers=ha)
            assert cancelled.status_code == 200 and cancelled.json()["claim_status"] == "cancelled"
            # Cancelling already cancelled claim rejects cleanly (400)
            assert client.post(f"/api/claims/{claim['id']}/cancel", headers=ha).status_code == 400
    finally:
        fastapi_app.dependency_overrides.clear()


def test_normalize_database_url_postgres_and_vercel_fallback(monkeypatch):
    """Database URL helper normalizes Postgres schemes to psycopg3 and uses writable /tmp on Vercel."""
    from app.config import _normalize_database_url

    monkeypatch.setenv("DATABASE_URL", "postgres://user:pass@db.example.com:5432/findora")
    assert _normalize_database_url(True) == "postgresql+psycopg://user:pass@db.example.com:5432/findora"

    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@db.example.com:5432/findora?sslmode=require")
    assert (
        _normalize_database_url(False)
        == "postgresql+psycopg://user:pass@db.example.com:5432/findora?sslmode=require"
    )

    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert _normalize_database_url(True) == "sqlite:////tmp/findora.db"
    assert _normalize_database_url(False) == "sqlite:///./findora.db"


def test_db_backed_image_serves_after_local_disk_eviction(tmp_path, monkeypatch):
    """Uploaded images remain servable from StoredImage DB fallback if serverless disk cache is wiped."""
    import io

    from PIL import Image

    _build_client(tmp_path, monkeypatch)
    try:
        with TestClient(fastapi_app) as client:
            u = client.post(
                "/api/auth/register",
                json={"full_name": "Img Owner", "email": "img_owner@example.com", "password": "StrongPassword123!"},
            ).json()
            headers = {"Authorization": f"Bearer {u['access_token']}"}
            buf = io.BytesIO()
            Image.new("RGB", (40, 40), (30, 90, 210)).save(buf, format="PNG")
            res = client.post(
                "/api/reports/lost",
                headers=headers,
                data={
                    "item_name": "Serverless Water Bottle",
                    "category": "Accessories",
                    "description": "Blue water bottle stored across ephemeral disk restarts.",
                    "colour": "Blue",
                    "last_seen_location": "Tech Hub",
                    "date_lost": "2026-12-08",
                    "time_lost": "09:15",
                    "contact_preference": "In-App Only",
                },
                files={"image": ("bottle.png", buf.getvalue(), "image/png")},
            )
            assert res.status_code == 201
            report = res.json()
            image_url = report["image_url"]
            assert image_url and image_url.startswith("/api/uploads/")

            for cached in (tmp_path / "uploads").glob("*"):
                cached.unlink()

            fetched = client.get(image_url)
            assert fetched.status_code == 200
            assert fetched.headers.get("content-type", "").startswith("image/png")

            deleted = client.delete(f"/api/reports/lost/{report['id']}", headers=headers)
            assert deleted.status_code == 200
            assert client.get(image_url).status_code == 404
    finally:
        fastapi_app.dependency_overrides.clear()


def test_inline_investigation_dispatch_completes_synchronously(tmp_path, monkeypatch):
    """When RUN_INVESTIGATIONS_INLINE is enabled, report creation finishes investigation before returning."""
    _build_client(tmp_path, monkeypatch)
    monkeypatch.setattr(reports_route, "AUTO_TRIGGER_INVESTIGATION", True)
    monkeypatch.setattr(settings, "RUN_INVESTIGATIONS_INLINE", True)
    try:
        with TestClient(fastapi_app) as client:
            u = client.post(
                "/api/auth/register",
                json={"full_name": "Inline User", "email": "inline_u@example.com", "password": "StrongPassword123!"},
            ).json()
            headers = {"Authorization": f"Bearer {u['access_token']}"}
            res = client.post(
                "/api/reports/lost",
                headers=headers,
                data={
                    "item_name": "Inline Bottle",
                    "category": "Accessories",
                    "description": "Testing synchronous serverless investigation dispatch on Vercel.",
                    "colour": "Silver",
                    "last_seen_location": "Hall B",
                    "date_lost": "2026-12-08",
                    "time_lost": "11:00",
                    "contact_preference": "In-App Only",
                },
            )
            assert res.status_code == 201
            invs = client.get("/api/investigations", headers=headers).json()
            assert len(invs) == 1
            assert invs[0]["investigation_status"] in ("completed", "partially_completed", "failed")
    finally:
        fastapi_app.dependency_overrides.clear()
