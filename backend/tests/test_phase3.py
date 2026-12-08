"""Phase 3 backend integration tests using an isolated temporary SQLite DB and upload dir."""

import io
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, event
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app import cli as admin_cli
from app.config import settings
from app.database import Base, get_db
from app.main import app as fastapi_app
from app.models.item import ConfidentialOwnershipDetail
from app.models.user import User
from app.models.workflow import Match, Notification
from app.routes import reports as reports_route


@pytest.fixture()
def isolated_env(tmp_path, monkeypatch):
    """Provide an isolated SQLite DB and temporary upload directory per test function."""
    test_db_path = tmp_path / "test_findora.db"
    test_upload_dir = tmp_path / "uploads"
    test_upload_dir.mkdir(parents=True, exist_ok=True)

    test_engine = create_engine(
        f"sqlite:///{test_db_path}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(test_engine, "connect")
    def _fk_on(dbapi_connection, _):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "UPLOAD_DIR", str(test_upload_dir))
    monkeypatch.setattr(reports_route, "AUTO_TRIGGER_INVESTIGATION", False)
    fastapi_app.dependency_overrides[get_db] = override_get_db

    with TestClient(fastapi_app) as client:
        yield client, TestingSessionLocal, test_upload_dir

    fastapi_app.dependency_overrides.clear()
    test_engine.dispose()


def _make_png_bytes(color=(109, 40, 217)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color).save(buf, format="PNG")
    return buf.getvalue()


def _make_jpeg_with_exif_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), (79, 70, 229))
    exif = Image.Exif()
    exif[0x010F] = "TestCameraMake"
    img.save(buf, format="JPEG", exif=exif.tobytes())
    return buf.getvalue()


def _register_and_login(client: TestClient, email: str, password: str = "StrongPass123!", full_name: str = "Test User"):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "institution_name": "Test Campus",
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    return reg.json()["user"], {"Authorization": f"Bearer {token}"}


def test_auth_lifecycle_and_security(isolated_env):
    client, _, _ = isolated_env

    # 1. Registration (always role='user', even if ignored/omitted)
    user, headers = _register_and_login(client, "UserOne@Example.com")
    assert user["email"] == "userone@example.com"
    assert user["role"] == "user"
    assert "password_hash" not in user

    # 2. Duplicate email rejection (case-insensitive normalization)
    dup = client.post(
        "/api/auth/register",
        json={"full_name": "Dup", "email": "userone@example.com", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # 3. Successful login
    login_ok = client.post(
        "/api/auth/login",
        json={"email": "USERONE@example.com", "password": "StrongPass123!"},
    )
    assert login_ok.status_code == 200
    assert login_ok.json()["user"]["email"] == "userone@example.com"

    # 4. Incorrect password rejection
    login_bad = client.post(
        "/api/auth/login",
        json={"email": "userone@example.com", "password": "WrongPassword"},
    )
    assert login_bad.status_code == 401

    # 5. Authenticated profile retrieval & safe profile update
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["full_name"] == "Test User"

    updated = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"full_name": "Updated User", "role": "admin"},
    )
    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Updated User"
    assert updated.json()["role"] == "user"

    # Re-fetch profile from SQLite to confirm persistence without role escalation
    me_after = client.get("/api/auth/me", headers=headers)
    assert me_after.status_code == 200
    assert me_after.json()["full_name"] == "Updated User"
    assert me_after.json()["role"] == "user"

    # 6. Invalid & expired JWT rejection
    bad_jwt = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.token.here"})
    assert bad_jwt.status_code == 401
    assert client.get("/api/reports/me", headers={"Authorization": "Bearer invalid.token.here"}).status_code == 401

    expired_token = jwt.encode(
        {
            "sub": str(user["id"]),
            "role": "user",
            "exp": int((datetime.now(timezone.utc) - timedelta(minutes=5)).timestamp()),
        },
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    expired_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert expired_res.status_code == 401


def test_reports_images_confidentiality_and_dashboard(isolated_env):
    client, _, upload_dir = isolated_env

    # 7. Unauthenticated report submission rejection
    unauth = client.post(
        "/api/reports/lost",
        data={
            "item_name": "Lost Keys",
            "category": "Keys",
            "description": "Silver keyring misplaced near hall.",
            "colour": "Silver",
            "last_seen_location": "Main Hall",
            "date_lost": "2026-12-08",
            "time_lost": "10:00",
            "contact_preference": "In-App Notification",
        },
    )
    assert unauth.status_code == 401

    _, user1_headers = _register_and_login(client, "owner@example.com", full_name="Owner One")
    _, user2_headers = _register_and_login(client, "finder@example.com", full_name="Finder Two")

    # 8. Lost report creation without image
    lost_res = client.post(
        "/api/reports/lost",
        headers=user1_headers,
        data={
            "item_name": "Black Leather Wallet",
            "category": "Wallets",
            "description": "Black leather bifold wallet misplaced near the library desk.",
            "colour": "Black",
            "brand": "Fossil",
            "last_seen_location": "Central Library",
            "date_lost": "2026-12-08",
            "time_lost": "09:30",
            "distinguishing_features": "Small scuff on corner",
            "contact_preference": "In-App Notification",
        },
    )
    assert lost_res.status_code == 201, lost_res.text
    lost_id = lost_res.json()["id"]
    assert lost_res.json()["image_url"] is None

    # 10. Invalid image rejection
    invalid_img = client.post(
        "/api/reports/found",
        headers=user2_headers,
        data={
            "item_name": "Wallet Found",
            "category": "Wallets",
            "description": "Leather wallet found near reading hall.",
            "found_location": "Library",
            "date_found": "2026-12-08",
            "time_found": "10:15",
            "item_condition": "Good",
            "storage_location": "Desk Locker A1",
            "confidential_details": "Blue subway card inside secret pocket",
        },
        files={"image": ("fake.png", b"not-an-image-payload", "image/png")},
    )
    assert invalid_img.status_code == 400

    # 11. Oversized image rejection (>5 MB)
    oversized = client.post(
        "/api/reports/found",
        headers=user2_headers,
        data={
            "item_name": "Wallet Found",
            "category": "Wallets",
            "description": "Leather wallet found near reading hall.",
            "found_location": "Library",
            "date_found": "2026-12-08",
            "time_found": "10:15",
            "item_condition": "Good",
            "storage_location": "Desk Locker A1",
            "confidential_details": "Blue subway card inside secret pocket",
        },
        files={"image": ("big.png", b"0" * (5 * 1024 * 1024 + 10), "image/png")},
    )
    assert oversized.status_code == 413

    # 9. Found report creation with valid JPEG (and EXIF stripped)
    jpeg_bytes = _make_jpeg_with_exif_bytes()
    found_res = client.post(
        "/api/reports/found",
        headers=user2_headers,
        data={
            "item_name": "Dark Bifold Wallet",
            "category": "Wallets",
            "description": "Dark leather wallet recovered near reading table.",
            "found_location": "Central Library",
            "date_found": "2026-12-08",
            "time_found": "10:15",
            "item_condition": "Good",
            "storage_location": "Desk Locker A1",
            "confidential_details": "Red inner stitching and library sticker",
        },
        files={"image": ("../../evil_name.jpg", jpeg_bytes, "image/jpeg")},
    )
    assert found_res.status_code == 201, found_res.text
    found_data = found_res.json()
    found_id = found_data["id"]
    assert found_data["image_url"].startswith("/api/uploads/")
    assert "evil_name" not in found_data["image_url"]
    assert "confidential_details" not in found_data

    # Verify stored image has no EXIF metadata and is served safely
    stored_files = list(upload_dir.iterdir())
    assert len(stored_files) == 1
    with Image.open(stored_files[0]) as saved_img:
        assert len(saved_img.getexif()) == 0

    served = client.get(found_data["image_url"])
    assert served.status_code == 200

    # 13 & 19. Public retrieval & confidential ownership data protection
    pub_found = client.get(f"/api/reports/found/{found_id}")
    assert pub_found.status_code == 200
    pub_json = pub_found.json()
    assert "confidential_details" not in pub_json
    assert "storage_location" not in pub_json

    pub_lost = client.get(f"/api/reports/lost/{lost_id}")
    assert pub_lost.status_code == 200
    assert "contact_preference" not in pub_lost.json()

    assert client.get("/api/reports/lost/99999").status_code == 404

    # 14. Combined search & category filtering
    search_res = client.get("/api/reports", params={"item_type": "all", "category": "Wallets", "q": "Library"})
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 2
    for item in search_res.json()["items"]:
        assert "confidential_details" not in item

    # 15. My Reports ownership isolation
    mine_u1 = client.get("/api/reports/me", headers=user1_headers).json()
    assert len(mine_u1["lost_reports"]) == 1
    assert len(mine_u1["found_reports"]) == 0

    mine_u2 = client.get("/api/reports/me", headers=user2_headers).json()
    assert len(mine_u2["lost_reports"]) == 0
    assert len(mine_u2["found_reports"]) == 1

    # 18. Unauthorised report modification & deletion rejection (both lost and found)
    assert (
        client.patch(
            f"/api/reports/lost/{lost_id}",
            headers=user2_headers,
            json={"item_name": "Hijacked"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/reports/lost/{lost_id}", headers=user2_headers).status_code == 403
    assert (
        client.patch(
            f"/api/reports/found/{found_id}",
            headers=user1_headers,
            json={"item_name": "Hijacked Found"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/reports/found/{found_id}", headers=user1_headers).status_code == 403

    # 16. Report update & SQLite persistence check (both lost and found)
    upd = client.patch(
        f"/api/reports/lost/{lost_id}",
        headers=user1_headers,
        json={"item_name": "Black Fossil Leather Wallet"},
    )
    assert upd.status_code == 200
    assert upd.json()["item_name"] == "Black Fossil Leather Wallet"
    assert client.get(f"/api/reports/lost/{lost_id}").json()["item_name"] == "Black Fossil Leather Wallet"

    upd_found = client.patch(
        f"/api/reports/found/{found_id}",
        headers=user2_headers,
        json={"item_name": "Dark Bifold Wallet (Verified)"},
    )
    assert upd_found.status_code == 200
    assert client.get(f"/api/reports/found/{found_id}").json()["item_name"] == "Dark Bifold Wallet (Verified)"

    # 20. Dashboard statistics accuracy & public schema isolation
    stats = client.get("/api/dashboard/stats")
    assert stats.status_code == 200
    sdata = stats.json()
    assert sdata["total_lost_reports"] == 1
    assert sdata["total_found_reports"] == 1
    assert sdata["total_ai_matches"] == 0
    assert sdata["total_recovered_items"] == 0
    assert len(sdata["recent_reports"]) == 2
    for rec in sdata["recent_reports"]:
        assert "confidential_details" not in rec
        assert "storage_location" not in rec
        assert "contact_preference" not in rec

    # 17. Report deletion cleans up stored image and cascade-deletes confidential details
    del_found = client.delete(f"/api/reports/found/{found_id}", headers=user2_headers)
    assert del_found.status_code == 200
    assert list(upload_dir.iterdir()) == []
    assert client.get(f"/api/reports/found/{found_id}").status_code == 404
    _, SessionMaker, _ = isolated_env
    with SessionMaker() as db:
        assert (
            db.query(ConfidentialOwnershipDetail)
            .filter(ConfidentialOwnershipDetail.found_item_id == found_id)
            .first()
            is None
        )


def test_notifications_and_admin_rbac(isolated_env):
    client, SessionMaker, _ = isolated_env

    user1, headers1 = _register_and_login(client, "alice@example.com", full_name="Alice")
    user2, headers2 = _register_and_login(client, "bob@example.com", full_name="Bob")

    # Seed isolated notification strictly in test DB
    with SessionMaker() as db:
        n1 = Notification(
            user_id=user1["id"],
            notification_type="system",
            title="Account Ready",
            message="Isolated test notification",
        )
        db.add(n1)
        db.commit()
        db.refresh(n1)
        n1_id = n1.id

    # 21. Notification ownership isolation
    u1_notifs = client.get("/api/notifications", headers=headers1).json()
    assert u1_notifs["unread_count"] == 1
    assert len(u1_notifs["notifications"]) == 1

    u2_notifs = client.get("/api/notifications", headers=headers2).json()
    assert u2_notifs["unread_count"] == 0
    assert len(u2_notifs["notifications"]) == 0

    assert client.patch(f"/api/notifications/{n1_id}/read", headers=headers2).status_code == 403
    assert client.patch("/api/notifications/read-all", headers=headers1).status_code == 200
    assert client.get("/api/notifications", headers=headers1).json()["unread_count"] == 0

    # 22. Administrator access restriction (403 for normal users)
    assert client.get("/api/admin/stats", headers=headers1).status_code == 403
    assert client.get("/api/admin/reports", headers=headers1).status_code == 403

    # Promote Alice in isolated test DB and re-login to obtain admin JWT
    with SessionMaker() as db:
        alice = db.query(User).filter(User.id == user1["id"]).first()
        alice.role = "admin"
        db.commit()

    admin_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    admin_stats = client.get("/api/admin/stats", headers=admin_headers)
    assert admin_stats.status_code == 200
    assert admin_stats.json()["total_users"] == 2


def test_cookie_csrf_protection_and_lost_image_lifecycle(isolated_env):
    client, _, upload_dir = isolated_env

    # Register sets HttpOnly access token cookie + readable CSRF cookie
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Cookie Tester",
            "email": "cookie@example.com",
            "password": "StrongPass123!",
        },
    )
    assert reg.status_code == 201
    csrf_token = client.cookies.get("findora_csrf_token")
    assert csrf_token

    # Cookie-authenticated state-changing requests WITHOUT X-CSRF-Token must fail with 403
    no_csrf_patch = client.patch("/api/auth/me", json={"full_name": "Blocked"})
    assert no_csrf_patch.status_code == 403

    bad_csrf_post = client.post(
        "/api/reports/lost",
        headers={"X-CSRF-Token": "invalid-csrf-token"},
        data={
            "item_name": "Test Keys",
            "category": "Keys",
            "description": "Silver keys misplaced near main gate.",
            "colour": "Silver",
            "last_seen_location": "Main Gate",
            "date_lost": "2026-12-08",
            "time_lost": "12:00",
            "contact_preference": "In-App Notification",
        },
    )
    assert bad_csrf_post.status_code == 403

    # With valid X-CSRF-Token and real PNG image, lost report succeeds and image persists
    valid_create = client.post(
        "/api/reports/lost",
        headers={"X-CSRF-Token": csrf_token},
        data={
            "item_name": "Purple Notebook",
            "category": "Books",
            "description": "Hardcover purple notebook left in lecture hall.",
            "colour": "Purple",
            "last_seen_location": "Lecture Hall 2",
            "date_lost": "2026-12-08",
            "time_lost": "12:30",
            "contact_preference": "In-App Notification",
        },
        files={"image": ("notebook.png", _make_png_bytes(), "image/png")},
    )
    assert valid_create.status_code == 201, valid_create.text
    created = valid_create.json()
    assert created["image_url"].startswith("/api/uploads/")

    # Confirm image stays accessible across subsequent GET requests
    assert client.get(f"/api/reports/lost/{created['id']}").json()["image_url"] == created["image_url"]
    assert client.get(created["image_url"]).status_code == 200
    assert len(list(upload_dir.iterdir())) == 1

    # Delete with valid CSRF token removes DB record and file
    deleted = client.delete(
        f"/api/reports/lost/{created['id']}",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert deleted.status_code == 200
    assert list(upload_dir.iterdir()) == []


def test_validation_edge_cases_cors_webp_search_and_cli(isolated_env, monkeypatch):
    client, SessionMaker, upload_dir = isolated_env

    # Invalid email & weak password validation
    assert (
        client.post(
            "/api/auth/register",
            json={"full_name": "Bad", "email": "not-an-email", "password": "StrongPass123!"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/auth/register",
            json={"full_name": "Weak", "email": "weak@example.com", "password": "123"},
        ).status_code
        == 422
    )
    # Unknown account login
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "unknown@example.com", "password": "StrongPass123!"},
        ).status_code
        == 401
    )

    # Registration attempting to inject role='admin' still assigns 'user' and sets HttpOnly SameSite cookie
    reg_res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Standard User",
            "email": "std@example.com",
            "password": "StrongPass123!",
            "role": "admin",
        },
    )
    assert reg_res.status_code == 201
    assert reg_res.json()["user"]["role"] == "user"
    set_cookie_headers = reg_res.headers.get_list("set-cookie")
    auth_cookie_header = next(h for h in set_cookie_headers if "findora_access_token=" in h)
    assert "httponly" in auth_cookie_header.lower()
    assert "samesite=lax" in auth_cookie_header.lower()
    headers = {"Authorization": f"Bearer {reg_res.json()['access_token']}"}

    # Inactive account rejection (403)
    with SessionMaker() as db:
        u = db.query(User).filter(User.email == "std@example.com").first()
        u.is_active = False
        db.commit()
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "std@example.com", "password": "StrongPass123!"},
        ).status_code
        == 403
    )
    with SessionMaker() as db:
        u = db.query(User).filter(User.email == "std@example.com").first()
        u.is_active = True
        db.commit()

    # Restricted CORS check
    evil_cors = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert evil_cors.headers.get("access-control-allow-origin") is None
    good_cors = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert good_cors.headers.get("access-control-allow-origin") == "http://localhost:5173"

    # WEBP upload + fake image extension + oversized dimension + traversal rejection
    webp_buf = io.BytesIO()
    Image.new("RGB", (64, 64), (16, 185, 129)).save(webp_buf, format="WEBP")
    webp_res = client.post(
        "/api/reports/lost",
        headers=headers,
        data={
            "item_name": "Green Umbrella",
            "category": "Accessories",
            "description": "Compact green umbrella left near auditorium.",
            "colour": "Green",
            "last_seen_location": "Auditorium",
            "date_lost": "2026-12-06",
            "time_lost": "14:00",
            "contact_preference": "In-App Notification",
        },
        files={"image": ("umbrella.webp", webp_buf.getvalue(), "image/webp")},
    )
    assert webp_res.status_code == 201, webp_res.text
    assert webp_res.json()["image_url"].endswith(".webp")

    # Fake .jpg extension with invalid binary payload
    assert (
        client.post(
            "/api/reports/lost",
            headers=headers,
            data={
                "item_name": "Fake Pic",
                "category": "Other",
                "description": "Testing fake image binary rejection.",
                "colour": "Red",
                "last_seen_location": "Hall",
                "date_lost": "2026-12-06",
                "time_lost": "14:00",
                "contact_preference": "In-App Notification",
            },
            files={"image": ("evil.jpg", b"not-a-real-jpeg", "image/jpeg")},
        ).status_code
        == 400
    )

    # Oversized dimension (> 8000 px) rejection
    huge_buf = io.BytesIO()
    Image.new("1", (8500, 10), 1).save(huge_buf, format="PNG")
    assert (
        client.post(
            "/api/reports/lost",
            headers=headers,
            data={
                "item_name": "Huge Dimension",
                "category": "Other",
                "description": "Testing oversized image dimension rejection.",
                "colour": "White",
                "last_seen_location": "Hall",
                "date_lost": "2026-12-06",
                "time_lost": "14:00",
                "contact_preference": "In-App Notification",
            },
            files={"image": ("huge.png", huge_buf.getvalue(), "image/png")},
        ).status_code
        == 400
    )

    # Path traversal on image serving returns 404
    assert client.get("/api/uploads/..%2F.env").status_code == 404

    # Add second found report for pagination, date range, sorting, and duplicate match checks
    found_res = client.post(
        "/api/reports/found",
        headers=headers,
        data={
            "item_name": "Silver Keyring",
            "category": "Keys",
            "description": "Silver keyring recovered near sports track.",
            "found_location": "Sports Track",
            "date_found": "2026-12-08",
            "time_found": "09:00",
            "item_condition": "Good",
            "storage_location": "Desk B",
            "confidential_details": "Engraved initials B.V. on tag",
        },
    )
    assert found_res.status_code == 201

    # Search, date range, pagination, sort, empty result, invalid param
    page1 = client.get("/api/reports", params={"page": 1, "page_size": 1, "sort": "oldest"})
    assert page1.status_code == 200
    assert page1.json()["total"] == 2
    assert page1.json()["total_pages"] == 2
    assert len(page1.json()["items"]) == 1

    date_filtered = client.get(
        "/api/reports",
        params={"date_from": "2026-12-07", "date_to": "2026-12-08", "q": "sports track"},
    )
    assert date_filtered.status_code == 200
    assert date_filtered.json()["total"] == 1
    assert date_filtered.json()["items"][0]["item_name"] == "Silver Keyring"

    empty_search = client.get("/api/reports", params={"q": "nonexistent_xyz_item"})
    assert empty_search.status_code == 200
    assert empty_search.json()["total"] == 0

    assert client.get("/api/reports", params={"item_type": "invalid_type"}).status_code == 422

    # Duplicate match pair constraint in SQLite
    with SessionMaker() as db:
        m1 = Match(lost_item_id=webp_res.json()["id"], found_item_id=found_res.json()["id"])
        db.add(m1)
        db.commit()
        m2 = Match(lost_item_id=webp_res.json()["id"], found_item_id=found_res.json()["id"])
        db.add(m2)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

    # Admin CLI create_admin and promote_admin in isolated test DB
    monkeypatch.setattr(admin_cli, "SessionLocal", SessionMaker)
    monkeypatch.setattr(admin_cli, "init_db", lambda: None)
    admin_cli.create_admin("CLI Admin", "cli_admin@example.com", "AdminPass123!")
    admin_cli.promote_admin("std@example.com")
    with SessionMaker() as db:
        assert db.query(User).filter(User.email == "cli_admin@example.com").first().role == "admin"
        assert db.query(User).filter(User.email == "std@example.com").first().role == "admin"
