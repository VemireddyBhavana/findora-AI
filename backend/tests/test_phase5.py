"""Phase 5 verification suite: ownership claims, confidential Gemini verification, human review, and atomic QR recovery."""

import base64
import io
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Tuple

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.agents.recovery_agent import hash_recovery_token
from app.agents.verification_agent import (
    AnswerEvaluationSchema,
    GeneratedQuestionItem,
    QuestionEvaluationItem,
    QuestionGenerationSchema,
)
from app.config import settings
from app.database import get_db, init_db
from app.main import app as fastapi_app
from app.models.item import ConfidentialOwnershipDetail, FoundItem, LostItem
from app.models.workflow import Match, OwnershipClaim, RecoveryToken, VerificationChallenge
from app.routes import reports as reports_route
from app.services.gemini_service import GeminiExecutionError, gemini_service


@pytest.fixture()
def phase5_env(tmp_path, monkeypatch):
    """Isolated SQLite DB (with Phase 5 partial unique indexes) and temp upload dir."""
    test_db_path = tmp_path / "phase5_test.db"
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
        yield client, TestingSessionLocal, test_upload_dir

    fastapi_app.dependency_overrides.clear()
    test_engine.dispose()


def _register_user(
    client: TestClient, email: str, full_name: str, password: str = "StrongPass123!"
) -> Tuple[dict, dict]:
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
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def _seed_match(
    client: TestClient,
    SessionLocal,
    headers_lost: dict,
    headers_found: dict,
    *,
    confidential_details: str = "Engraved initials R.K. inside the metal battery cap and gold lightning sticker on the bottom.",
) -> Tuple[int, int, int]:
    """Create lost report, found report with confidential detail, and a Match row cleanly."""
    r_lost = client.post(
        "/api/reports/lost",
        headers=headers_lost,
        data={
            "item_name": "Blue Water Flask",
            "category": "Accessories",
            "description": "Blue stainless water bottle misplaced near central study hall.",
            "colour": "Blue",
            "last_seen_location": "Central Study Hall",
            "date_lost": "2026-12-08",
            "time_lost": "10:00",
            "distinguishing_features": "Gold lightning sticker on bottom base",
            "contact_preference": "In-App Only",
        },
    )
    assert r_lost.status_code == 201, r_lost.text
    lost_id = r_lost.json()["id"]

    r_found = client.post(
        "/api/reports/found",
        headers=headers_found,
        data={
            "item_name": "Insulated Blue Flask",
            "category": "Accessories",
            "description": "Found blue metal water bottle near main study hall desk.",
            "found_location": "Central Study Hall Desk",
            "date_found": "2026-12-08",
            "time_found": "11:00",
            "item_condition": "Good",
            "storage_location": "Custodian Locker C-14",
            "confidential_details": confidential_details,
        },
    )
    assert r_found.status_code == 201, r_found.text
    found_id = r_found.json()["id"]

    with SessionLocal() as db:
        m = Match(
            lost_item_id=lost_id,
            found_item_id=found_id,
            description_similarity=90.0,
            location_similarity=92.0,
            time_similarity=95.0,
            overall_score=91.5,
            explanation="Strong textual and spatiotemporal alignment.",
            match_classification="Strong potential match",
            status="Potential Match",
        )
        db.add(m)
        db.commit()
        db.refresh(m)
        match_id = m.id

    return lost_id, found_id, match_id


def _make_bottle_png(shift: int = 0) -> bytes:
    img = Image.new("RGB", (260, 260), (242, 245, 250))
    d = ImageDraw.Draw(img)
    x = 85 + shift
    d.rectangle([x + 20, 30, x + 65, 58], fill=(180, 190, 200))
    d.rounded_rectangle([x, 62, x + 85, 220], radius=14, fill=(28, 78, 205))
    d.rectangle([x + 3, 120, x + 82, 140], fill=(248, 250, 252))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Part 1: Controlled State Machine, Limits, Auth, Failure & QR Security Tests
# ---------------------------------------------------------------------------


def test_claim_initiation_authorization_and_deduplication(phase5_env):
    client, SessionLocal, _ = phase5_env
    _, h_owner = _register_user(client, "owner5@example.com", "Owner User")
    _, h_finder = _register_user(client, "finder5@example.com", "Finder User")
    _, h_outsider = _register_user(client, "outsider5@example.com", "Outsider User")

    _, _, match_id = _seed_match(client, SessionLocal, h_owner, h_finder)

    # Outsider cannot initiate claim
    r_out = client.post("/api/claims", headers=h_outsider, json={"match_id": match_id})
    assert r_out.status_code == 403

    # Finder cannot initiate claim on someone else's lost report
    r_fnd = client.post("/api/claims", headers=h_finder, json={"match_id": match_id})
    assert r_fnd.status_code == 403

    # Owner initiates claim
    r_ok = client.post("/api/claims", headers=h_owner, json={"match_id": match_id})
    assert r_ok.status_code == 201, r_ok.text
    claim = r_ok.json()
    assert claim["claim_status"] == "pending_verification"
    # Private storage_location MUST NOT be disclosed to unapproved claimant
    assert claim["storage_location"] is None

    # Duplicate active claim rejected cleanly
    r_dup = client.post("/api/claims", headers=h_owner, json={"match_id": match_id})
    assert r_dup.status_code == 409

    # Notifications generated for both claimant and finder
    assert any(n["notification_type"] == "claim_initiated" for n in client.get("/api/notifications", headers=h_owner).json()["notifications"])
    assert any(n["notification_type"] == "claim_initiated" for n in client.get("/api/notifications", headers=h_finder).json()["notifications"])

    # Cancel claim works cleanly
    r_cancel = client.post(f"/api/claims/{claim['id']}/cancel", headers=h_owner)
    assert r_cancel.status_code == 200
    assert r_cancel.json()["claim_status"] == "cancelled"


def test_insufficient_private_evidence_routes_to_manual_review(phase5_env):
    client, SessionLocal, _ = phase5_env
    _, h_owner = _register_user(client, "insuff_o@example.com", "Owner Insuff")
    _, h_finder = _register_user(client, "insuff_f@example.com", "Finder Insuff")

    lost_id, found_id, match_id = _seed_match(
        client, SessionLocal, h_owner, h_finder, confidential_details="none available"
    )
    with SessionLocal() as db:
        db.query(LostItem).filter(LostItem.id == lost_id).update({"distinguishing_features": None})
        db.query(ConfidentialOwnershipDetail).filter(
            ConfidentialOwnershipDetail.found_item_id == found_id
        ).update({"confidential_details": "none"})
        db.commit()

    claim_id = client.post("/api/claims", headers=h_owner, json={"match_id": match_id}).json()["id"]
    start_res = client.post(f"/api/claims/{claim_id}/verification/start", headers=h_owner)
    assert start_res.status_code == 200
    body = start_res.json()
    assert body["questions"] == []
    assert body["verification_status"] == "manual_review_required"
    assert body["claim_status"] == "awaiting_review"


def test_challenge_limits_expiration_cross_user_and_gemini_failure(phase5_env, monkeypatch):
    client, SessionLocal, _ = phase5_env
    _, h_owner = _register_user(client, "lim_o@example.com", "Owner Lim")
    _, h_finder = _register_user(client, "lim_f@example.com", "Finder Lim")
    _, h_other = _register_user(client, "lim_x@example.com", "Other Lim")

    _, _, match_id = _seed_match(client, SessionLocal, h_owner, h_finder)
    claim_id = client.post("/api/claims", headers=h_owner, json={"match_id": match_id}).json()["id"]

    # Mock Gemini failure during start -> honest 503
    def fail_ai(*args, **kwargs):
        raise GeminiExecutionError("Simulated Gemini outage", retryable=False)

    monkeypatch.setattr(gemini_service, "generate_structured_json", fail_ai)
    r_fail_start = client.post(f"/api/claims/{claim_id}/verification/start", headers=h_owner)
    assert r_fail_start.status_code == 503

    # Controlled deterministic mock for question generation & failing evaluation to test 3-attempt limit
    def fake_gen_or_eval(*, response_schema, **kwargs):
        if response_schema is QuestionGenerationSchema:
            return (
                QuestionGenerationSchema(
                    sufficient_evidence=True,
                    questions=[
                        GeneratedQuestionItem(
                            question_id="q1",
                            question_text="What initials are engraved under the metal cap?",
                            question_type="engraving",
                            private_evidence_reference="SECRET_REF_RK_INITIALS",
                            evaluation_criteria="Must mention R.K.",
                        )
                    ],
                ),
                10,
            )
        raise GeminiExecutionError("Simulated eval outage", retryable=False)

    monkeypatch.setattr(gemini_service, "generate_structured_json", fake_gen_or_eval)
    start_res = client.post(f"/api/claims/{claim_id}/verification/start", headers=h_owner)
    assert start_res.status_code == 200
    start_json = start_res.json()
    # Confidential reference & evaluation criteria MUST NOT appear in claimant response
    assert "SECRET_REF_RK_INITIALS" not in json.dumps(start_json)
    assert "Must mention R.K." not in json.dumps(start_json)

    # Cross-user access rejected
    assert client.get(f"/api/claims/{claim_id}/verification", headers=h_other).status_code == 403
    assert (
        client.post(
            f"/api/claims/{claim_id}/verification/submit",
            headers=h_other,
            json={"answers": [{"question_id": "q1", "answer": "R.K."}]},
        ).status_code
        == 403
    )

    # Gemini failure during submit -> 503 and DOES NOT consume an attempt!
    r_eval_fail = client.post(
        f"/api/claims/{claim_id}/verification/submit",
        headers=h_owner,
        json={"answers": [{"question_id": "q1", "answer": "Something"}]},
    )
    assert r_eval_fail.status_code == 503
    assert client.get(f"/api/claims/{claim_id}", headers=h_owner).json()["attempt_count"] == 0

    # Now make Gemini return low score (<50) to burn all 3 attempts
    def low_score_eval(*, response_schema, **kwargs):
        if response_schema is AnswerEvaluationSchema:
            return (
                AnswerEvaluationSchema(
                    question_results=[
                        QuestionEvaluationItem(
                            question_id="q1",
                            answer_similarity=10.0,
                            evidence_consistency="inconsistent",
                            contradiction_detected=True,
                            evaluation_summary="Does not align.",
                        )
                    ],
                    overall_summary="Wrong trait.",
                ),
                10,
            )
        return fake_gen_or_eval(response_schema=response_schema, **kwargs)

    monkeypatch.setattr(gemini_service, "generate_structured_json", low_score_eval)
    for i in range(3):
        sub = client.post(
            f"/api/claims/{claim_id}/verification/submit",
            headers=h_owner,
            json={"answers": [{"question_id": "q1", "answer": "Wrong guess"}]},
        )
        assert sub.status_code == 200
        assert sub.json()["attempt_count"] == i + 1
        assert sub.json()["verification_status"] == "failed"

    # 4th attempt rejected cleanly (429), and repeated /start cannot bypass limit
    assert (
        client.post(
            f"/api/claims/{claim_id}/verification/submit",
            headers=h_owner,
            json={"answers": [{"question_id": "q1", "answer": "R.K."}]},
        ).status_code
        == 429
    )
    assert client.post(f"/api/claims/{claim_id}/verification/start", headers=h_owner).status_code == 429

    # Test challenge expiration directly
    with SessionLocal() as db:
        ch = db.query(VerificationChallenge).filter(VerificationChallenge.claim_id == claim_id).first()
        ch.attempt_count = 0
        ch.expires_at = datetime.now(timezone.utc) - timedelta(minutes=2)
        db.query(OwnershipClaim).filter(OwnershipClaim.id == claim_id).update({"attempt_count": 0})
        db.commit()

    r_exp = client.post(
        f"/api/claims/{claim_id}/verification/submit",
        headers=h_owner,
        json={"answers": [{"question_id": "q1", "answer": "R.K."}]},
    )
    assert r_exp.status_code == 400
    assert "expired" in r_exp.json()["detail"].lower()


def test_human_review_token_security_regeneration_expiry_and_concurrency(phase5_env):
    client, SessionLocal, _ = phase5_env
    _, h_owner = _register_user(client, "sec_o@example.com", "Owner Sec")
    _, h_finder = _register_user(client, "sec_f@example.com", "Finder Sec")
    _, h_other = _register_user(client, "sec_x@example.com", "Outsider Sec")

    lost_id, found_id, match_id = _seed_match(client, SessionLocal, h_owner, h_finder)
    claim_id = client.post("/api/claims", headers=h_owner, json={"match_id": match_id}).json()["id"]

    # Cannot generate QR token BEFORE human approval
    assert client.post(f"/api/claims/{claim_id}/recovery/generate", headers=h_owner).status_code == 400

    # Escalate to awaiting_review cleanly
    client.post(f"/api/claims/{claim_id}/request-review", headers=h_owner, json={"notes": "Ready"})

    # Claimant self-approval MUST fail 403; outsider MUST fail 403
    assert client.post(f"/api/claims/{claim_id}/approve", headers=h_owner).status_code == 403
    assert client.post(f"/api/claims/{claim_id}/approve", headers=h_other).status_code == 403

    # Finder approves cleanly
    r_app = client.post(f"/api/claims/{claim_id}/approve", headers=h_finder, json={"notes": "Verified ID"})
    assert r_app.status_code == 200
    assert r_app.json()["claim_status"] == "approved"

    # Issue 256-bit token + scannable QR PNG with Cache-Control: no-store
    r_gen = client.post(f"/api/claims/{claim_id}/recovery/generate", headers=h_owner)
    assert r_gen.status_code == 200, r_gen.text
    assert r_gen.headers.get("cache-control") == "no-store"
    gen_data = r_gen.json()
    raw_token_1 = gen_data["recovery_token"]
    assert len(raw_token_1) >= 40
    assert gen_data["qr_code_data_url"].startswith("data:image/png;base64,")
    assert gen_data["storage_location"] == "Custodian Locker C-14"

    # Decode base64 QR bytes -> valid PNG image
    png_bytes = base64.b64decode(gen_data["qr_code_data_url"].split(",", 1)[1])
    img = Image.open(io.BytesIO(png_bytes))
    assert img.format == "PNG" and img.width >= 100

    # Verify ONLY token hash stored in SQLite (raw token NEVER in DB!)
    with SessionLocal() as db:
        tok_row = db.query(RecoveryToken).filter(RecoveryToken.claim_id == claim_id).first()
        assert tok_row is not None
        assert tok_row.token_hash == hash_recovery_token(raw_token_1)
        assert tok_row.token_hash != raw_token_1

    # Regenerate token -> revokes raw_token_1 and issues raw_token_2
    r_regen = client.post(f"/api/claims/{claim_id}/recovery/regenerate", headers=h_owner)
    assert r_regen.status_code == 200
    raw_token_2 = r_regen.json()["recovery_token"]
    assert raw_token_2 != raw_token_1

    # Old revoked token rejected cleanly
    assert client.post("/api/recovery/validate", headers=h_finder, json={"token": raw_token_1}).status_code == 400
    # Invalid random token rejected
    assert client.post("/api/recovery/validate", headers=h_finder, json={"token": "invalid_random_token_1234567890"}).status_code == 404

    # Claimant cannot redeem own token as custodian (403); outsider cannot validate (403)
    assert client.post("/api/recovery/validate", headers=h_owner, json={"token": raw_token_2}).status_code == 403
    assert client.post("/api/recovery/confirm", headers=h_owner, json={"token": raw_token_2}).status_code == 403
    assert client.post("/api/recovery/validate", headers=h_other, json={"token": raw_token_2}).status_code == 403

    # Finder validates preview cleanly (token still active)
    r_val = client.post("/api/recovery/validate", headers=h_finder, json={"token": raw_token_2})
    assert r_val.status_code == 200
    assert r_val.json()["valid"] is True
    assert r_val.json()["claim_id"] == claim_id

    # Concurrent double-redemption prevention: exactly 1 succeeds, 1 is rejected (409)
    def confirm_call(_):
        return client.post("/api/recovery/confirm", headers=h_finder, json={"token": raw_token_2}).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = list(pool.map(confirm_call, [1, 2]))
    assert sorted(codes) == [200, 409]

    # Reuse rejected
    assert client.post("/api/recovery/confirm", headers=h_finder, json={"token": raw_token_2}).status_code == 409

    # Verify DB statuses and dashboard recovered count updated atomically
    dash = client.get("/api/dashboard/stats").json()
    assert dash["completed_recoveries"] == 1
    assert dash["total_recovered_items"] == 2  # Lost + Found both Recovered


def test_human_rejection_blocks_recovery_token(phase5_env):
    client, SessionLocal, _ = phase5_env
    _, h_owner = _register_user(client, "rej_o@example.com", "Owner Rej")
    _, h_finder = _register_user(client, "rej_f@example.com", "Finder Rej")
    _, _, match_id = _seed_match(client, SessionLocal, h_owner, h_finder)
    claim_id = client.post("/api/claims", headers=h_owner, json={"match_id": match_id}).json()["id"]

    r_rej = client.post(
        f"/api/claims/{claim_id}/reject",
        headers=h_finder,
        json={"reason": "Owner failed in-person description check."},
    )
    assert r_rej.status_code == 200
    assert r_rej.json()["claim_status"] == "rejected"
    assert client.post(f"/api/claims/{claim_id}/recovery/generate", headers=h_owner).status_code == 400


# ---------------------------------------------------------------------------
# Part 2: Real Gemini Full End-to-End Phase 5 Workflow
# ---------------------------------------------------------------------------


def test_real_gemini_phase5_verification_approval_and_qr_recovery_e2e(phase5_env, monkeypatch):
    """Real Gemini Phase 4+5 E2E: Match -> Claim -> Real Gemini Q&A (Wrong & Correct) -> Approval -> QR -> Recovery."""
    monkeypatch.setattr(reports_route, "AUTO_TRIGGER_INVESTIGATION", True)
    client, SessionLocal, _ = phase5_env

    _, h_alice = _register_user(client, "alice_p5@example.com", "Alice Owner")
    _, h_bob = _register_user(client, "bob_p5@example.com", "Bob Finder")

    secret_trait = "Engraved inside silver cap with initials A.V.92 and a small yellow star sticker on the base"

    r_lost = client.post(
        "/api/reports/lost",
        headers=h_alice,
        data={
            "item_name": "Cobalt Blue Water Bottle",
            "category": "Accessories",
            "description": "Cobalt blue metal bottle with silver lid and white stripe.",
            "colour": "Blue",
            "last_seen_location": "Main Library Floor 2",
            "date_lost": "2026-12-08",
            "time_lost": "10:00",
            "distinguishing_features": "Yellow star sticker on bottom",
            "contact_preference": "In-App Only",
        },
        files={"image": ("lost.png", _make_bottle_png(0), "image/png")},
    )
    assert r_lost.status_code == 201

    r_found = client.post(
        "/api/reports/found",
        headers=h_bob,
        data={
            "item_name": "Blue Metal Flask with White Band",
            "category": "Accessories",
            "description": "Blue insulated bottle with silver cap and white center band.",
            "found_location": "Main Library Floor 2 Desk",
            "date_found": "2026-12-08",
            "time_found": "11:10",
            "item_condition": "Good",
            "storage_location": "Library Security Room 2B",
            "confidential_details": secret_trait,
        },
        files={"image": ("found.png", _make_bottle_png(5), "image/png")},
    )
    assert r_found.status_code == 201

    matches = client.get("/api/matches", headers=h_alice).json()
    assert len(matches) >= 1
    match_id = matches[0]["id"]

    # Step 1: Alice initiates claim
    claim = client.post("/api/claims", headers=h_alice, json={"match_id": match_id}).json()
    claim_id = claim["id"]

    # Step 2: Real Gemini VerificationAgent generates confidential questions
    ch = client.post(f"/api/claims/{claim_id}/verification/start", headers=h_alice)
    assert ch.status_code == 200, ch.text
    ch_data = ch.json()
    assert len(ch_data["questions"]) >= 1
    # Must NOT leak raw confidential answer strings to claimant challenge response
    assert "A.V.92" not in json.dumps(ch_data)
    assert "Library Security Room 2B" not in json.dumps(ch_data)

    # Step 3a: Submit intentionally WRONG answers first -> must fail / remain unapproved!
    wrong_answers = [
        {"question_id": q["question_id"], "answer": "Black matte sticker and initials M.Z.01"}
        for q in ch_data["questions"]
    ]
    sub_wrong = client.post(
        f"/api/claims/{claim_id}/verification/submit",
        headers=h_alice,
        json={"answers": wrong_answers},
    )
    assert sub_wrong.status_code == 200, sub_wrong.text
    wrong_body = sub_wrong.json()
    assert wrong_body["verification_score"] < 80.0
    assert wrong_body["claim_status"] != "approved"

    # Cannot generate QR token when failed/unapproved
    assert client.post(f"/api/claims/{claim_id}/recovery/generate", headers=h_alice).status_code == 400

    # Step 3b: Submit TRUE confidential answers -> real Gemini evaluates alignment cleanly
    correct_answers = [
        {
            "question_id": q["question_id"],
            "answer": "Initials A.V.92 are engraved inside the silver cap and there is a small yellow star sticker on the bottom base.",
        }
        for q in ch_data["questions"]
    ]
    sub_ok = client.post(
        f"/api/claims/{claim_id}/verification/submit",
        headers=h_alice,
        json={"answers": correct_answers},
    )
    assert sub_ok.status_code == 200, sub_ok.text
    ok_body = sub_ok.json()
    assert ok_body["verification_score"] >= 70.0
    assert ok_body["claim_status"] == "awaiting_review"

    # High AI score NEVER auto-approves ownership!
    assert client.post(f"/api/claims/{claim_id}/recovery/generate", headers=h_alice).status_code == 400

    # Step 4: Bob (finder) reviews & approves claim
    review_list = client.get("/api/claims/review", headers=h_bob).json()
    assert any(c["id"] == claim_id for c in review_list)
    app_res = client.post(f"/api/claims/{claim_id}/approve", headers=h_bob, json={"notes": "All details match."})
    assert app_res.status_code == 200
    assert app_res.json()["claim_status"] == "approved"

    # Step 5: Alice generates secure QR pass
    qr_res = client.post(f"/api/claims/{claim_id}/recovery/generate", headers=h_alice).json()
    raw_token = qr_res["recovery_token"]
    assert qr_res["qr_code_data_url"].startswith("data:image/png;base64,")

    # Step 6: Bob validates token and confirms atomic handover
    val_res = client.post("/api/recovery/validate", headers=h_bob, json={"token": raw_token}).json()
    assert val_res["valid"] is True
    conf_res = client.post("/api/recovery/confirm", headers=h_bob, json={"token": raw_token}).json()
    assert conf_res["recovered"] is True
    assert conf_res["claim_status"] == "recovered"

    # Step 7: All 7 agents show implemented=True in /api/agents/status
    agents_status = client.get("/api/agents/status", headers=h_bob).json()
    assert all(a["implemented"] is True for a in agents_status)

    # Step 8: AI Detective answers strictly grounded claim question
    chat_res = client.post(
        "/api/ai/chat",
        headers=h_alice,
        json={"message": "What is the current status of my ownership claim?", "history": []},
    )
    assert chat_res.status_code == 200, chat_res.text
    assert "recovered" in chat_res.json()["reply"].lower() or f"CLAIM-{claim_id}" in chat_res.json()["reply"]
    assert raw_token not in chat_res.json()["reply"]
