"""Phase 4 verification suite: unit tests, security/failure tests, and real Gemini multi-agent E2E tests."""

import io
import json
from typing import Tuple

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.agents.context_agent import (
    ContextComparisonResult,
    compute_location_similarity,
    compute_time_similarity,
)
from app.agents.matching_agent import MatchingAgent, classify_score
from app.agents.notification_agent import NotificationAgent
from app.agents.orchestrator import mark_interrupted_investigations, orchestrator_agent
from app.agents.vision_agent import VisionComparisonSchema
from app.config import settings
from app.database import Base, get_db
from app.main import app as fastapi_app
from app.models.item import ConfidentialOwnershipDetail, FoundItem, LostItem
from app.models.user import User
from app.models.workflow import AgentLog, Investigation, Match, Notification, ReportAnalysis
from app.routes import reports as reports_route
from app.services.gemini_service import GeminiExecutionError, gemini_service


@pytest.fixture()
def phase4_env(tmp_path, monkeypatch):
    """Isolated SQLite database and upload directory with Phase 4 background investigation enabled."""
    test_db_path = tmp_path / "phase4_test.db"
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
    monkeypatch.setattr(reports_route, "AUTO_TRIGGER_INVESTIGATION", True)
    fastapi_app.dependency_overrides[get_db] = override_get_db

    with TestClient(fastapi_app) as client:
        yield client, TestingSessionLocal, test_upload_dir

    fastapi_app.dependency_overrides.clear()
    test_engine.dispose()


def _register_user(client: TestClient, email: str, full_name: str, password: str = "StrongPass123!") -> Tuple[dict, dict]:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "institution_name": "Findora Campus",
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    return data["user"], headers


def _make_blue_bottle_png(angle_shift: int = 0) -> bytes:
    """Draw a clear cobalt-blue cylindrical water bottle with silver cap and white stripe."""
    img = Image.new("RGB", (320, 320), (242, 245, 250))
    draw = ImageDraw.Draw(img)
    x0 = 110 + angle_shift
    # Cap
    draw.rectangle([x0 + 25, 42, x0 + 75, 72], fill=(180, 190, 200), outline=(90, 100, 115), width=2)
    # Neck
    draw.rectangle([x0 + 18, 72, x0 + 82, 92], fill=(35, 85, 195), outline=(20, 50, 130), width=2)
    # Bottle body
    draw.rounded_rectangle([x0, 92, x0 + 100, 275], radius=16, fill=(28, 78, 205), outline=(18, 48, 135), width=3)
    # Distinctive white stripe band
    draw.rectangle([x0 + 3, 155, x0 + 97, 178], fill=(248, 250, 252))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_red_book_png() -> bytes:
    """Draw a bright red rectangular hardcover notebook/book with gold bookmark."""
    img = Image.new("RGB", (320, 320), (245, 243, 240))
    draw = ImageDraw.Draw(img)
    draw.rectangle([65, 55, 245, 265], fill=(195, 32, 42), outline=(120, 16, 22), width=4)
    draw.rectangle([65, 55, 85, 265], fill=(140, 20, 28))
    draw.rectangle([105, 95, 210, 125], fill=(235, 190, 75))
    draw.rectangle([155, 255, 172, 290], fill=(230, 185, 65))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# 1. Deterministic Unit Tests (Scoring, Boundaries, Deduplication, Interrupts)
# ---------------------------------------------------------------------------

def test_matching_agent_weights_and_redistribution():
    agent = MatchingAgent()

    # All 4 signals present: 40% image + 30% desc + 20% loc + 10% time
    full_eval = agent.evaluate_pair(
        lost_item_id=1,
        found_item_id=2,
        vision_cmp=VisionComparisonSchema(
            visual_similarity_score=90.0,
            matching_visual_attributes=["blue finish", "silver cap"],
            conflicting_visual_attributes=[],
            explanation="High visual overlap.",
        ),
        vision_failed=False,
        context_cmp=ContextComparisonResult(
            description_similarity=80.0,
            location_similarity=100.0,
            time_similarity=50.0,
            items_compatible=True,
            matching_evidence=["Exact location match"],
            conflicting_evidence=[],
            missing_evidence=[],
            explanation="Matching description and location.",
        ),
        context_failed=False,
        analysis_model="gemini-3.5-flash-lite",
    )
    # Expected: (90*40 + 80*30 + 100*20 + 50*10) / 100 = (3600+2400+2000+500)/100 = 85.0
    assert full_eval.overall_score == pytest.approx(85.0)
    assert full_eval.match_classification == "Strong potential match"
    assert set(full_eval.available_evidence) == {"image", "description", "location", "time"}
    assert full_eval.missing_evidence == []

    # Missing image: redistribute remaining weights (30 + 20 + 10 = 60)
    no_img_eval = agent.evaluate_pair(
        lost_item_id=1,
        found_item_id=2,
        vision_cmp=None,
        vision_failed=False,
        context_cmp=ContextComparisonResult(
            description_similarity=90.0,
            location_similarity=60.0,
            time_similarity=90.0,
            items_compatible=True,
            matching_evidence=["High description similarity"],
            conflicting_evidence=[],
            missing_evidence=["One or both images absent"],
            explanation="No images available.",
        ),
        context_failed=False,
        analysis_model="gemini-3.5-flash-lite",
    )
    # Expected: (90*30 + 60*20 + 90*10) / 60 = (2700+1200+900)/60 = 4800/60 = 80.0
    assert no_img_eval.image_similarity is None
    assert no_img_eval.overall_score == pytest.approx(80.0)
    assert any("image" in entry.lower() for entry in no_img_eval.missing_evidence)
    assert no_img_eval.match_classification == "Possible match requiring review"


def test_matching_agent_failed_analysis_and_conflict_cap():
    agent = MatchingAgent()

    # Failed visual analysis must NOT be treated as missing evidence (retains 40% denominator weight with 0 score)
    failed_vis = agent.evaluate_pair(
        lost_item_id=1,
        found_item_id=2,
        vision_cmp=None,
        vision_failed=True,
        context_cmp=ContextComparisonResult(
            description_similarity=100.0,
            location_similarity=100.0,
            time_similarity=100.0,
            items_compatible=True,
            explanation="Perfect context.",
        ),
        context_failed=False,
        analysis_model="gemini-3.5-flash-lite",
    )
    # (100*30 + 100*20 + 100*10) / 100 = 60.0 (not 100!)
    assert failed_vis.overall_score == pytest.approx(60.0)
    assert failed_vis.match_classification == "Low similarity"

    # Incompatible item types cap score <= 40.0
    conflict_eval = agent.evaluate_pair(
        lost_item_id=1,
        found_item_id=2,
        vision_cmp=VisionComparisonSchema(
            visual_similarity_score=70.0,
            matching_visual_attributes=[],
            conflicting_visual_attributes=["water bottle vs leather wallet"],
        ),
        vision_failed=False,
        context_cmp=ContextComparisonResult(
            description_similarity=75.0,
            location_similarity=100.0,
            time_similarity=100.0,
            items_compatible=False,
            conflicting_evidence=["Incompatible item categories"],
            explanation="Different objects.",
        ),
        context_failed=False,
        analysis_model="gemini-3.5-flash-lite",
    )
    assert conflict_eval.overall_score <= 40.0
    assert conflict_eval.match_classification == "Low similarity"

    # Classification boundary checks
    assert classify_score(85.0) == "Strong potential match"
    assert classify_score(84.99) == "Possible match requiring review"
    assert classify_score(65.0) == "Possible match requiring review"
    assert classify_score(64.99) == "Low similarity"


def test_deterministic_location_and_time_similarity():
    loc_exact, _, _, _ = compute_location_similarity("Main Library 2nd Floor", "main library 2nd floor")
    assert loc_exact == 100.0

    loc_partial, _, _, _ = compute_location_similarity("Central Library Entrance", "Library Study Hall")
    assert loc_partial is not None and 25.0 <= loc_partial <= 90.0

    loc_missing, _, _, missing_loc = compute_location_similarity("", "Main Gate")
    assert loc_missing is None and missing_loc

    t_close, _, _, _ = compute_time_similarity("2026-12-08", "10:00", "2026-12-08", "11:30")
    assert t_close == 95.0

    t_implausible, _, conflicts, _ = compute_time_similarity("2026-12-08", "10:00", "2026-12-06", "10:00")
    assert t_implausible is not None and t_implausible <= 20.0
    assert conflicts


def test_duplicate_match_and_notification_prevention(phase4_env):
    _, SessionLocal, _ = phase4_env
    with SessionLocal() as db:
        u1 = User(full_name="Owner", email="owner_dup@example.com", password_hash="x", role="user")
        u2 = User(full_name="Finder", email="finder_dup@example.com", password_hash="x", role="user")
        db.add_all([u1, u2])
        db.flush()

        lost = LostItem(
            user_id=u1.id,
            item_name="Blue Bottle",
            category="Accessories",
            description="Blue bottle with stripe",
            colour="Blue",
            last_seen_location="Library",
            date_lost="2026-12-08",
            time_lost="09:00",
            contact_preference="In-App Only",
        )
        found = FoundItem(
            user_id=u2.id,
            item_name="Blue Bottle",
            category="Accessories",
            description="Blue bottle found",
            found_location="Library",
            date_found="2026-12-08",
            time_found="10:00",
            item_condition="Good",
            storage_location="Security Office",
        )
        db.add_all([lost, found])
        db.flush()

        match = Match(
            lost_item_id=lost.id,
            found_item_id=found.id,
            overall_score=88.0,
            status="Matched",
        )
        db.add(match)
        db.commit()

        notif_agent = NotificationAgent()
        created_1 = notif_agent.notify_match_parties(db, match=match, lost_item=lost, found_item=found)
        db.commit()
        assert len(created_1) == 2

        # Second call for the same match must not duplicate notifications
        created_2 = notif_agent.notify_match_parties(db, match=match, lost_item=lost, found_item=found)
        db.commit()
        assert len(created_2) == 0
        assert db.query(Notification).count() == 2


def test_gemini_failure_marks_failed_investigation_without_fake_scores(phase4_env, monkeypatch):
    client, SessionLocal, _ = phase4_env
    _, headers = _register_user(client, "fail_user@example.com", "Failure Tester")

    # Disable auto-background execution temporarily while creating seed records, then force Gemini failure
    monkeypatch.setattr(reports_route, "AUTO_TRIGGER_INVESTIGATION", False)

    res_lost = client.post(
        "/api/reports/lost",
        headers=headers,
        data={
            "item_name": "Lost Test Phone",
            "category": "Electronics",
            "description": "Black smartphone left in lab",
            "colour": "Black",
            "last_seen_location": "Lab 2",
            "date_lost": "2026-12-08",
            "time_lost": "09:00",
            "contact_preference": "In-App Only",
        },
    )
    assert res_lost.status_code == 201, res_lost.text
    lost_id = res_lost.json()["id"]

    res_found = client.post(
        "/api/reports/found",
        headers=headers,
        data={
            "item_name": "Found Black Smartphone",
            "category": "Electronics",
            "description": "Black phone found in Lab 2",
            "found_location": "Lab 2",
            "date_found": "2026-12-08",
            "time_found": "10:00",
            "item_condition": "Good",
            "storage_location": "Admin Desk",
            "confidential_details": "Wallpaper is a mountain sunrise",
        },
    )
    assert res_found.status_code == 201, res_found.text

    def fail_structured(*args, **kwargs):
        raise GeminiExecutionError("Simulated Gemini outage", retryable=False)

    monkeypatch.setattr(gemini_service, "generate_structured_json", fail_structured)

    with SessionLocal() as db:
        inv, _ = orchestrator_agent.queue_investigation(
            db, report_type="lost", report_id=lost_id, user_id=1, trigger_reason="test_failure"
        )
        inv_id = inv.investigation_id

    orchestrator_agent.execute_investigation(inv_id, session_factory=SessionLocal)

    inv_res = client.get(f"/api/investigations/{inv_id}", headers=headers)
    assert inv_res.status_code == 200
    assert inv_res.json()["investigation_status"] in ("failed", "partially_completed")
    logs_res = client.get(f"/api/investigations/{inv_id}/logs", headers=headers)
    assert logs_res.status_code == 200
    assert any(log["status"] == "failed" for log in logs_res.json())
    # Ensure ZERO fake matches were created
    matches_res = client.get("/api/matches", headers=headers)
    assert matches_res.status_code == 200
    assert matches_res.json() == []


def test_interrupted_investigation_recovery_on_startup(phase4_env):
    _, SessionLocal, _ = phase4_env
    with SessionLocal() as db:
        inv = Investigation(
            investigation_id="inv_interrupted_1",
            trigger_report_id=99,
            trigger_report_type="lost",
            trigger_version_hash="hash_interrupted_1",
            investigation_status="running",
        )
        db.add(inv)
        db.commit()

        count = mark_interrupted_investigations(db)
        assert count == 1
        db.refresh(inv)
        assert inv.investigation_status == "failed"
        assert inv.error_summary and "restart" in inv.error_summary.lower()


# ---------------------------------------------------------------------------
# 2. Real Gemini Multi-Agent End-to-End Integration Tests
# ---------------------------------------------------------------------------

def test_real_gemini_matching_objects_e2e(phase4_env):
    """Scenario A: Matching blue bottles submitted by two users -> real Gemini Vision + Context -> Match & Notification."""
    client, SessionLocal, _ = phase4_env
    user_a, headers_a = _register_user(client, "alice_match@example.com", "Alice Owner")
    user_b, headers_b = _register_user(client, "bob_finder@example.com", "Bob Finder")

    # 1. Alice reports lost cobalt blue water bottle (with image)
    lost_res = client.post(
        "/api/reports/lost",
        headers=headers_a,
        data={
            "item_name": "Cobalt Blue Water Bottle",
            "category": "Accessories",
            "description": "Cobalt blue stainless steel water bottle with a silver cap and horizontal white stripe around the middle.",
            "colour": "Blue",
            "brand": "HydroFlask",
            "last_seen_location": "Main Library Second Floor",
            "date_lost": "2026-12-08",
            "time_lost": "10:00",
            "distinguishing_features": "White horizontal band near middle",
            "contact_preference": "In-App Only",
        },
        files={"image": ("lost_bottle.png", _make_blue_bottle_png(0), "image/png")},
    )
    assert lost_res.status_code == 201, lost_res.text
    lost_id = lost_res.json()["id"]

    # 2. Bob finds the same cobalt blue water bottle shortly after nearby (with slightly shifted angle photo & confidential detail)
    found_res = client.post(
        "/api/reports/found",
        headers=headers_b,
        data={
            "item_name": "Blue Metal Flask with White Band",
            "category": "Accessories",
            "description": "Found a blue insulated metal drinking bottle with silver lid and white band around center.",
            "found_location": "Main Library Study Desk",
            "date_found": "2026-12-08",
            "time_found": "11:15",
            "item_condition": "Good",
            "storage_location": "Secret Vault Room B2",
            "confidential_details": "SECRET_STICKER_UNDER_BASE_XYZ",
        },
        files={"image": ("found_bottle.png", _make_blue_bottle_png(8), "image/png")},
    )
    assert found_res.status_code == 201, found_res.text
    found_id = found_res.json()["id"]

    # TestClient executes FastAPI BackgroundTasks synchronously on response exit!
    # Verify Investigation + AgentLogs persisted cleanly
    invs_b = client.get("/api/investigations", headers=headers_b)
    assert invs_b.status_code == 200
    invs_list = invs_b.json()
    assert len(invs_list) >= 1
    latest_inv = invs_list[0]
    assert latest_inv["investigation_status"] in ("completed", "completed_with_warnings")
    assert latest_inv["candidate_count"] >= 1
    assert latest_inv["match_count"] >= 1

    logs_res = client.get(f"/api/investigations/{latest_inv['investigation_id']}/logs", headers=headers_b)
    assert logs_res.status_code == 200
    log_agents = {log["agent_name"] for log in logs_res.json()}
    assert {"OrchestratorAgent", "VisionAgent", "ContextAgent", "MatchingAgent", "NotificationAgent"}.issubset(log_agents)

    # Verify ReportAnalysis persisted & cached
    analysis_res = client.get(f"/api/reports/lost/{lost_id}/analysis")
    assert analysis_res.status_code == 200
    analysis_data = analysis_res.json()
    assert analysis_data["image_status"] == "completed"
    assert analysis_data["context_status"] == "completed"
    assert analysis_data["image_analysis"] is not None
    assert "SECRET_STICKER_UNDER_BASE_XYZ" not in json.dumps(analysis_data)

    # Verify Match persisted for both Alice and Bob
    matches_a = client.get("/api/matches", headers=headers_a)
    assert matches_a.status_code == 200
    matches_list = matches_a.json()
    assert len(matches_list) >= 1
    top_match = matches_list[0]
    assert top_match["lost_item_id"] == lost_id
    assert top_match["found_item_id"] == found_id
    assert top_match["overall_score"] >= 60.0
    assert top_match["image_similarity"] is not None
    assert top_match["description_similarity"] is not None
    assert top_match["explanation"]
    assert "image" in top_match["available_evidence"]

    # Verify confidential_details & storage_location NEVER appear in public/match/chatbot responses
    serialized_match = json.dumps(top_match)
    assert "SECRET_STICKER_UNDER_BASE_XYZ" not in serialized_match
    assert "Secret Vault Room B2" not in serialized_match

    # Verify Notification created for both parties
    notif_a = client.get("/api/notifications", headers=headers_a).json()["notifications"]
    notif_b = client.get("/api/notifications", headers=headers_b).json()["notifications"]
    assert any(n["notification_type"] == "match" for n in notif_a)
    assert any(n["notification_type"] == "match" for n in notif_b)

    # Verify Agents Status shows operational Agents 1-5 and pending Phase 5 Agents 6-7
    agents_status = client.get("/api/agents/status", headers=headers_b).json()
    by_id = {item["id"]: item for item in agents_status}
    assert by_id["orchestrator"]["implemented"] is True
    assert by_id["vision"]["implemented"] is True
    assert by_id["verification"]["implemented"] is False
    assert by_id["verification"]["status"] == "pending_implementation"
    assert by_id["recovery"]["implemented"] is False
    assert by_id["recovery"]["status"] == "pending_implementation"

    # Verify Authorization Isolation: Third unrelated user Charlie CANNOT access Alice/Bob's investigation or match
    _, headers_c = _register_user(client, "charlie_outsider@example.com", "Charlie Outsider")
    assert client.get(f"/api/investigations/{latest_inv['investigation_id']}", headers=headers_c).status_code == 403
    assert client.get(f"/api/matches/{top_match['id']}", headers=headers_c).status_code == 403
    assert client.get(f"/api/matches/report/lost/{lost_id}", headers=headers_c).status_code == 403
    assert client.get("/api/matches", headers=headers_c).json() == []

    # Verify Real Grounded AI Detective Chatbot for Alice & Charlie
    chat_a = client.post(
        "/api/ai/chat",
        headers=headers_a,
        json={"message": "Do I have any lost item reports or AI matches right now?", "history": []},
    )
    assert chat_a.status_code == 200, chat_a.text
    reply_a = chat_a.json()["reply"]
    assert "Bottle" in reply_a or f"LOST-{lost_id}" in reply_a or "match" in reply_a.lower()
    assert "SECRET_STICKER_UNDER_BASE_XYZ" not in reply_a

    # Charlie has no reports — AI Detective must NOT leak Alice's bottle!
    chat_c = client.post(
        "/api/ai/chat",
        headers=headers_c,
        json={"message": "What lost reports or matches do I have?", "history": []},
    )
    assert chat_c.status_code == 200
    assert "Cobalt Blue Water Bottle" not in chat_c.json()["reply"]

    # Dashboard stats reflect actual investigation counts
    dash_b = client.get("/api/dashboard/stats", headers=headers_b).json()
    assert dash_b["completed_investigations"] >= 1
    assert len(dash_b["recent_ai_activity"]) >= 1


def test_real_gemini_different_objects_and_missing_image(phase4_env):
    """Scenario B (Different objects) + Scenario C (Missing image weight redistribution)."""
    client, SessionLocal, _ = phase4_env
    _, headers_a = _register_user(client, "diff_lost@example.com", "User Lost")
    _, headers_b = _register_user(client, "diff_found@example.com", "User Found")

    # Scenario B: Red Hardcover Book lost vs Cobalt Blue Bottle found (both in Accessories/Books cross-group or same category test)
    # Use Accessories on both so shortlisting evaluates them as a candidate pair while Gemini compares visually/semantically!
    lost_book = client.post(
        "/api/reports/lost",
        headers=headers_a,
        data={
            "item_name": "Red Hardcover Notebook",
            "category": "Accessories",
            "description": "Bright red rectangular hardcover diary notebook with a gold clasp and ribbon bookmark.",
            "colour": "Red",
            "last_seen_location": "Cafeteria",
            "date_lost": "2026-12-08",
            "time_lost": "12:00",
            "contact_preference": "In-App Only",
        },
        files={"image": ("red_book.png", _make_red_book_png(), "image/png")},
    )
    assert lost_book.status_code == 201, lost_book.text
    book_id = lost_book.json()["id"]

    # Scenario C: Also submit a Lost item WITHOUT an image that matches the blue bottle
    lost_no_img = client.post(
        "/api/reports/lost",
        headers=headers_a,
        data={
            "item_name": "Blue Metal Water Bottle",
            "category": "Accessories",
            "description": "Cobalt blue stainless steel water bottle with silver cap and white horizontal band around the middle.",
            "colour": "Blue",
            "last_seen_location": "Science Library",
            "date_lost": "2026-12-08",
            "time_lost": "13:00",
            "contact_preference": "In-App Only",
        },
    )
    assert lost_no_img.status_code == 201, lost_no_img.text
    no_img_id = lost_no_img.json()["id"]

    # Found blue bottle with photo
    found_bottle = client.post(
        "/api/reports/found",
        headers=headers_b,
        data={
            "item_name": "Cobalt Blue Water Bottle",
            "category": "Accessories",
            "description": "Blue insulated stainless steel drinking bottle with silver cap and white horizontal stripe.",
            "found_location": "Science Library Desk",
            "date_found": "2026-12-08",
            "time_found": "13:45",
            "item_condition": "Good",
            "storage_location": "Front Desk",
            "confidential_details": "Dent near bottom rim",
        },
        files={"image": ("found_bottle.png", _make_blue_bottle_png(4), "image/png")},
    )
    assert found_bottle.status_code == 201, found_bottle.text
    found_id = found_bottle.json()["id"]

    # Verify Scenario B: Red Hardcover Notebook must NOT create a qualifying match (>=60) with Cobalt Blue Bottle
    book_matches = client.get(f"/api/matches/report/lost/{book_id}", headers=headers_a).json()
    assert all(m["overall_score"] < 60.0 for m in book_matches)

    # Verify Scenario C: Missing image Lost item should still evaluate and match using redistributed text+location+time weights
    no_img_matches = client.get(f"/api/matches/report/lost/{no_img_id}", headers=headers_a).json()
    assert len(no_img_matches) >= 1
    match_c = no_img_matches[0]
    assert match_c["found_item_id"] == found_id
    assert match_c["image_similarity"] is None
    assert any("image" in entry.lower() for entry in match_c["missing_evidence"])
    assert match_c["overall_score"] >= 60.0
    assert "without image" in match_c["explanation"].lower() or "absent" in match_c["explanation"].lower() or "image" in match_c["explanation"].lower()
