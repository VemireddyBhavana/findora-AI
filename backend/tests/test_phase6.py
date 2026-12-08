"""Phase 6 verification suite: map coordinates, Haversine matching, analytics, colour filter, and CSV export."""

import csv
import io

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.agents.context_agent import compute_location_similarity, haversine_distance_km
from app.config import settings
from app.database import get_db, init_db
from app.main import app as fastapi_app
from app.models.workflow import AgentLog, Investigation, Match, OwnershipClaim
from app.routes import reports as reports_route


@pytest.fixture()
def phase6_env(tmp_path, monkeypatch):
    """Isolated SQLite database and upload directory for Phase 6 tests."""
    test_db_path = tmp_path / "phase6_test.db"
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
    init_db(test_engine)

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
        yield client, TestingSessionLocal

    fastapi_app.dependency_overrides.clear()
    test_engine.dispose()


def _register(client: TestClient, email: str, name: str):
    r = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "StrongPass123!",
            "institution_name": "Findora Campus",
        },
    )
    assert r.status_code == 201, r.text
    data = r.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def test_map_coordinates_privacy_rounding_and_colour_filter(phase6_env):
    client, _ = phase6_env
    _, h_a = _register(client, "map_a@example.com", "Map User A")
    _, h_b = _register(client, "map_b@example.com", "Map User B")

    # Invalid coordinate pair rejected
    bad_coord = client.post(
        "/api/reports/lost",
        headers=h_a,
        data={
            "item_name": "Bad Pin Item",
            "category": "Accessories",
            "description": "Black wallet lost near main hall.",
            "colour": "Black",
            "last_seen_location": "Main Hall",
            "latitude": "17.385123",
            "date_lost": "2026-12-08",
            "time_lost": "09:00",
            "contact_preference": "In-App Only",
        },
    )
    assert bad_coord.status_code == 422

    # Valid lost report with fine coordinates
    r_lost = client.post(
        "/api/reports/lost",
        headers=h_a,
        data={
            "item_name": "Cobalt Umbrella",
            "category": "Accessories",
            "description": "Compact cobalt blue folding umbrella left near north gate.",
            "colour": "Cobalt Blue",
            "last_seen_location": "North Campus Gate",
            "latitude": "17.385489",
            "longitude": "78.486712",
            "date_lost": "2026-12-08",
            "time_lost": "09:30",
            "contact_preference": "In-App Only",
        },
    )
    assert r_lost.status_code == 201, r_lost.text
    lost_id = r_lost.json()["id"]

    # Valid found report WITHOUT coordinates
    r_found = client.post(
        "/api/reports/found",
        headers=h_b,
        data={
            "item_name": "Red Leather Wallet",
            "category": "Wallets",
            "description": "Red wallet found near student cafeteria table.",
            "found_location": "Student Cafeteria",
            "date_found": "2026-12-08",
            "time_found": "12:00",
            "item_condition": "Good",
            "storage_location": "Secret Drawer 9",
            "confidential_details": "Library card ending 8821 inside",
        },
    )
    assert r_found.status_code == 201, r_found.text

    # Public explore returns privacy-rounded coordinates (~3 decimals) and preserves None when missing
    pub_all = client.get("/api/reports").json()["items"]
    lost_pub = next(i for i in pub_all if i["report_key"] == f"LOST-{lost_id}")
    assert lost_pub["latitude"] == pytest.approx(17.385)
    assert lost_pub["longitude"] == pytest.approx(78.487)

    found_pub = next(i for i in pub_all if i["item_name"] == "Red Leather Wallet")
    assert found_pub["latitude"] is None
    assert found_pub["longitude"] is None
    assert "Secret Drawer 9" not in str(found_pub)

    # Colour filter works cleanly
    blue_only = client.get("/api/reports", params={"colour": "Cobalt"}).json()["items"]
    assert len(blue_only) == 1 and blue_only[0]["report_key"] == f"LOST-{lost_id}"


def test_haversine_distance_and_location_similarity():
    # ~100 meters apart
    d_close = haversine_distance_km(17.3850, 78.4867, 17.3856, 78.4872)
    assert 0.05 <= d_close <= 0.2

    close_score, matches, conflicts, _ = compute_location_similarity(
        "North Gate",
        "North Library Entrance",
        lost_coords=(17.3850, 78.4867),
        found_coords=(17.3856, 78.4872),
    )
    assert close_score is not None and close_score >= 70.0
    assert any("km apart" in m for m in matches)
    assert conflicts == []

    # ~25 km apart
    far_score, _, far_conflicts, _ = compute_location_similarity(
        "North Gate",
        "North Gate",
        lost_coords=(17.3850, 78.4867),
        found_coords=(17.5850, 78.6867),
    )
    assert far_score is not None and far_score <= 55.0
    assert any("distant map coordinates" in c.lower() for c in far_conflicts)


def test_dashboard_analytics_and_csv_investigation_export(phase6_env):
    client, SessionLocal = phase6_env
    user_a, h_a = _register(client, "exp_a@example.com", "Export Owner")
    user_b, h_b = _register(client, "exp_b@example.com", "Export Finder")
    _, h_c = _register(client, "exp_c@example.com", "Outsider User")

    lost_id = client.post(
        "/api/reports/lost",
        headers=h_a,
        data={
            "item_name": "Black Headphones",
            "category": "Electronics",
            "description": "Wireless matte black headphones left in study room.",
            "colour": "Black",
            "last_seen_location": "Room 304",
            "date_lost": "2026-12-08",
            "time_lost": "14:00",
            "contact_preference": "In-App Only",
        },
    ).json()["id"]

    found_id = client.post(
        "/api/reports/found",
        headers=h_b,
        data={
            "item_name": "Sony Matte Black Headphones",
            "category": "Electronics",
            "description": "Found matte black over-ear wireless headphones in Room 304.",
            "found_location": "Room 304 Desk",
            "date_found": "2026-12-08",
            "time_found": "14:30",
            "item_condition": "Good",
            "storage_location": "PRIVATE_LOCKER_Z",
            "confidential_details": "SECRET_STICKER_Q77",
        },
    ).json()["id"]

    inv_id = "INV-EXPORT-001"
    with SessionLocal() as db:
        inv = Investigation(
            investigation_id=inv_id,
            trigger_report_id=lost_id,
            trigger_report_type="lost",
            trigger_version_hash="hash_exp_1",
            triggered_by=user_a["id"],
            investigation_status="completed",
            candidate_count=1,
            match_count=1,
        )
        match = Match(
            lost_item_id=lost_id,
            found_item_id=found_id,
            image_similarity=None,
            description_similarity=94.0,
            location_similarity=90.0,
            time_similarity=95.0,
            overall_score=93.0,
            match_classification="Strong potential match",
            explanation="Strong description and room alignment without images.",
            investigation_id=inv_id,
            status="Recovered",
        )
        db.add_all([inv, match])
        db.flush()
        claim = OwnershipClaim(
            match_id=match.id,
            lost_item_id=lost_id,
            found_item_id=found_id,
            claimant_id=user_a["id"],
            finder_id=user_b["id"],
            claim_status="recovered",
            verification_status="passed",
            verification_score=96.0,
        )
        log = AgentLog(
            investigation_id=inv_id,
            agent_name="OrchestratorAgent",
            action="Investigation completed",
            status="completed",
            duration_ms=420,
            output_summary="Evaluated 1 candidate; persisted 1 match.",
        )
        db.add_all([claim, log])
        db.commit()

    # Outsider receives 403 on CSV export
    assert client.get(f"/api/investigations/{inv_id}/export", headers=h_c).status_code == 403

    # Authorized owner exports CSV safely
    exp_res = client.get(f"/api/investigations/{inv_id}/export", headers=h_a)
    assert exp_res.status_code == 200
    assert "text/csv" in exp_res.headers["content-type"]
    csv_text = exp_res.text
    assert inv_id in csv_text
    assert "Black Headphones" in csv_text
    assert "SECRET_STICKER_Q77" not in csv_text
    assert "PRIVATE_LOCKER_Z" not in csv_text

    rows = list(csv.reader(io.StringIO(csv_text)))
    assert len(rows) >= 5

    # Dashboard analytics reflect actual database records without double counting physical recovery
    dash = client.get("/api/dashboard/stats").json()
    assert dash["completed_investigations"] == 1
    assert dash["total_claims"] == 1
    assert dash["completed_recoveries"] == 1
    assert dash["recovery_rate"] == 100.0
    assert len(dash["match_score_distribution"]) == 3
    assert len(dash["agent_execution_stats"]) >= 1
