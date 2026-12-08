# Findora AI — REST API Contracts (Phase 5 Complete)

This document defines the active REST API contracts used by the frontend services (`frontend/src/services/`).

> **Status:** System, Authentication, Reports CRUD + AI Image Analysis, Combined Search, Dashboard & Admin Stats, Notifications, Autonomous Investigations, Explainable AI Matching, All 7 AI Agents, Grounded AI Detective Chat, Ownership Claims & Gemini Confidential Verification, Human Review, and Cryptographic Single-Use QR Recovery are active in Phase 5.

---

## 1. System Endpoints (Active)

- `GET /` — Returns service welcome message and version.
- `GET /api/health` — Performs live `SELECT 1` SQLite health check.
- `GET /api/ai/status` — Verifies Gemini configuration presence and live model availability without exposing API keys.

---

## 2. Authentication (`authService.js`)

- `POST /api/auth/register`
  - Body: `{ full_name, email, password, institution_name? }`
  - Response: `{ user: { id, full_name, email, institution_name, role }, access_token }`
- `POST /api/auth/login`
  - Body: `{ email, password, remember_me? }`
  - Response: `{ user, access_token }`
- `GET /api/auth/me`
  - Headers: `Authorization: Bearer <token>`

---

## 3. Reports (`reportService.js`)

- `POST /api/reports/lost` (`multipart/form-data`)
  - Fields: `item_name, category, description, colour, brand?, last_seen_location, latitude?, longitude?, date_lost, time_lost, distinguishing_features?, contact_preference, image? (JPG/JPEG/PNG/WEBP, <=5MB)`
- `POST /api/reports/found` (`multipart/form-data`)
  - Fields: `item_name, category, description, found_location, latitude?, longitude?, date_found, time_found, item_condition, storage_location, confidential_details, image?`
  - **Privacy & Security:** `confidential_details` and `storage_location` are excluded from public responses; public coordinates are rounded to 3 decimal places (~110m area).
- `GET /api/reports` — Public listings with query filters (`item_type, q, category, colour, location, date_from, date_to, status, sort, page, page_size`).
- `GET /api/reports/me` — Current user's lost and found reports (`GET /api/reports/lost` and `GET /api/reports/found` also available).
- `PATCH /api/reports/lost/{report_id}` / `PATCH /api/reports/found/{report_id}` — Update owned report (triggers updated autonomous investigation).
- `DELETE /api/reports/lost/{report_id}` / `DELETE /api/reports/found/{report_id}` — Delete owned report.
- `GET /api/reports/{report_type}/{report_id}/analysis` — Returns cached Gemini `VisionAgent` / `ContextAgent` structured analysis (`visual_attributes`, `context_profile`, `model_name`, `analyzed_at`) when available.

---

## 4. Autonomous Investigations & AI Matching (`investigationService.js`, `matchService.js`)

- `GET /api/investigations` — Lists owned investigations (or all for admin).
- `GET /api/investigations/{investigation_id}` — Detailed investigation state (`queued`, `running`, `completed`, `completed_with_warnings`, `failed`, `interrupted`), counts, summary, and agent logs.
- `GET /api/investigations/{investigation_id}/logs` — Chronological `AgentLog` timeline for the investigation.
- `GET /api/investigations/{investigation_id}/export` — Downloads sanitized CSV investigation report (owner/admin only; excludes confidential answers and raw tokens).
- `POST /api/investigations/retry/{investigation_id}` — Re-queues an investigation for the owner or admin.
- `GET /api/matches` — Candidate matches authorized for the current user (or all for admin).
- `GET /api/matches/report/{report_type}/{report_id}` — Candidate matches for a specific owned report.
- `GET /api/matches/{match_id}` — Detailed side-by-side comparison and weighted breakdown:
  - `image_similarity` (40% default weight; proportionally redistributed server-side when image or structured evidence is absent)
  - `description_similarity` (30%)
  - `location_similarity` (20%)
  - `timestamp_similarity` (10%)
  - `overall_score`, `match_classification`, `available_evidence`, `missing_evidence`, `matching_evidence`, `conflicting_evidence`, `explanation`, `analysis_model`, `scoring_version` (never treated as proof of ownership).

---

## 5. Multi-Agent Monitoring (`agentService.js`)

- `GET /api/agents/status` — Current status derived from actual persisted execution logs (`Waiting`, `Running`, `Completed`, `Failed`, or `pending_implementation` for Phase 5 Agents 6 & 7), duration, latest action, and summary for all 7 agents.

---

## 6. Ownership Claims & Confidential Verification (`claimService.js`, `verificationService.js`)

- `POST /api/claims` — Body: `{ match_id }`. Initiates an ownership claim for the authenticated lost-item owner.
- `GET /api/claims` / `GET /api/claims/me` / `GET /api/claims/review` / `GET /api/claims/{id}` — Authorized claim lists and details.
- `POST /api/claims/{id}/cancel` — Claimant cancels an active non-approved claim.
- `POST /api/claims/{id}/verification/start` — Gemini `VerificationAgent` generates non-public ownership questions (returns only IDs & question texts).
- `GET /api/claims/{id}/verification` — Fetch active challenge state, remaining attempts, and expiry.
- `POST /api/claims/{id}/verification/submit` — Body: `{ answers: [{ question_id, answer }] }`. Evaluates responses via Gemini and enforces 3-attempt / 15-minute limits.
- `POST /api/claims/{id}/request-review` — Escalates claim to `awaiting_review`.
- `POST /api/claims/{id}/approve` — Finder or administrator approves claim (claimant self-approval rejected `403`).
- `POST /api/claims/{id}/reject` — Body: `{ reason }`. Finder or administrator rejects claim.

---

## 7. Notifications (`notificationService.js`)

- `GET /api/notifications` — List user notifications (`match`, `claim_initiated`, `verification`, `verification_submitted`, `review_required`, `approval`, `rejection`, `recovery_ready`, `recovered`).
- `PATCH /api/notifications/{notification_id}/read`
- `PATCH /api/notifications/read-all`

---

## 8. Secure QR Recovery (`recoveryService.js`)

- `POST /api/claims/{id}/recovery/generate` — Issues a 256-bit single-use token + scannable QR PNG (`Cache-Control: no-store`); stores only SHA-256 hash in SQLite.
- `POST /api/claims/{id}/recovery/regenerate` — Revokes active token and issues fresh QR pass.
- `GET /api/claims/{id}/recovery/status` — Safe token metadata (never raw token or hash).
- `POST /api/claims/{id}/recovery/revoke` — Explicitly revokes active recovery tokens.
- `POST /api/recovery/validate` — Body: `{ token }`. Custodian/admin previews handover details without consuming token.
- `POST /api/recovery/confirm` — Body: `{ token }`. Atomically consumes token and marks claim, lost report, found report, and match `Recovered`.

---

## 9. AI Detective Chatbot (`chatbotService.js`)

- `POST /api/ai/chat` — Body: `{ message, history }`. Uses Gemini API server-side strictly grounded in the authenticated user's authorized database records (reports, matches, investigations, notifications). Never exposes confidential details or secrets.
