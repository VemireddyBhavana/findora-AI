# Findora AI — Hackathon Presentation, Pitch & Judges Q&A

---

## 1. 60-Second Pitch

> "Every campus, transit hub, and conference faces the same Lost & Found bottleneck: bins full of unindexed items, vague spreadsheets, and zero reliable way to verify who truly owns a valuable belonging.
> **Findora AI — The Lost & Found Detective** solves this with **seven coordinated AI and security agents**. When a user reports a lost or found item, our **Orchestrator** dispatches **Vision Agent** and **Context Agent** powered by Google Gemini (`gemini-3.5-flash-lite`) alongside Haversine map proximity to score candidate matches transparently — 40% visual, 30% description, 20% location, 10% time.
> Crucially, **high AI similarity never auto-approves ownership**. Instead, **Verification Agent** generates confidential questions from non-public item traits, grades claimant responses against prompt-injection safeguards, and routes the verdict to an authorized human finder or administrator. Once approved, **Recovery Agent** mints a 256-bit single-use SHA-256 hashed QR pass validated at physical handover. You lose it. AI finds it."

---

## 2. Presentation Deck Outline (18 Slides / Talking Points)

1. **Title:** Findora AI — The Lost & Found Detective (*You lose it. AI finds it.* | Problem Statement PS01).
2. **Problem Statement:** Manual lost-and-found counters cannot scale photo matching, leading to unclaimed items and fraudulent pickups.
3. **Real-World Challenges:** Inconsistent descriptions (*"flask"* vs *"water bottle"*), missing images, privacy leaks on public noticeboards, and zero audit trails.
4. **Proposed Solution:** Full-stack autonomous Lost & Found investigation, explainable matching, confidential AI verification, and cryptographic QR handover.
5. **Target Users:** University campuses, corporate offices, airports/transit hubs, hospitals, and large conferences/festivals.
6. **Key Features:** Dual Lost/Found reporting with EXIF-stripped photos & optional OpenStreetMap pins, AI Matches breakdown, 7-Agent Monitor, Claim Review Queue, QR Recovery (`jsQR` + manual fallback), Recharts Analytics, CSV Export, and Findora Detective chat.
7. **Seven-Agent Architecture:**
   - **Gemini AI-Powered:** Vision Agent, Context Agent (semantics), Verification Agent, Findora Detective chatbot.
   - **Deterministic Engineering:** Orchestrator Agent (state/caching/logs), Haversine distance & time math, Matching Agent (40/30/20/10 scorer), Notification Agent, Recovery Agent (`secrets` + SHA-256 + `qrcode`).
8. **Technology Stack:** React 18, Vite, Tailwind CSS, Leaflet, Recharts, jsQR | FastAPI, SQLAlchemy, SQLite (12 tables), Google GenAI (`gemini-3.5-flash-lite`), `qrcode`, Argon2, JWT.
9. **System Architecture:** See [ARCHITECTURE.md](ARCHITECTURE.md) Mermaid diagrams (Same-origin FastAPI + SPA container on Railway with persistent `/app/data` volume).
10. **Complete Application Workflow:** Registration → Lost Report → Found Report (+ confidential traits) → Auto-Investigation → Potential Match → Ownership Verification Q&A → Human Approval → QR Pass Generation → Custodian Scan/Validate → Atomic Handover → Dashboard Analytics.
11. **Weighted Explainable Matching:** `40% Image + 30% Description + 20% Location + 10% Time`; weights redistribute proportionally when an optional image is absent, while AI outages never inflate scores as "missing."
12. **Confidential Ownership Verification:** Private `confidential_ownership_details` table excluded from public APIs; Gemini generates ~3 questions, enforces 3-attempt / 15-minute limits, and resists prompt injection.
13. **Secure Single-Use QR Recovery:** 256-bit CSPRNG token hashed with SHA-256 in SQLite; `Cache-Control: no-store`; atomic transaction marks Lost, Found, Match, and Claim `Recovered` and rejects replay (`409`).
14. **Innovation & Differentiation:** Clean separation between heuristic AI evidence and mandatory human authorization + cryptographic handover.
15. **Live Application Walkthrough:** Capture live screenshots from your running session during the demo (`/` Landing, `/app/overview` Analytics, `/app/map`, `/app/matches`, `/app/verification`, `/app/claims`, `/app/recovery`, `/app/investigation`).
16. **Verification & Testing:** Real Gemini E2E executions + security tests (`pytest` suite covering auth, RBAC, prompt injection, CSV formula neutralization, concurrency, and Haversine math) + `npm run build` + `0` npm audit vulnerabilities.
17. **Scalability & Future Scope:** Migrate SQLite to PostgreSQL + external Redis/Celery worker queue for multi-replica horizontal scaling, add university SSO (SAML/OIDC), and multi-campus geo-sharding.
18. **Conclusion:** Practical, privacy-preserving, audit-ready AI recovery — ready for campus deployment.

---

## 3. Concise 3–5 Minute Demo Script
1. **Landing (`/`):** Show branding, problem solved, and 7-agent privacy architecture (20s).
2. **Submit Lost & Found (`/app/report-lost`, `/app/report-found`):** Submit matching item reports with photos & confidential marks (`Storage Location` + hidden trait) (60s).
3. **Investigation & Matches (`/app/investigation`, `/app/matches`):** Show live agent execution logs, similarity breakdown (`40/30/20/10`), and click **Download CSV** (45s).
4. **Confidential Verification & Human Approval (`/app/verification`, `/app/claims`):** Answer AI-generated questions (show score goes to `awaiting_review`, never auto-approved), then approve as finder/admin (60s).
5. **QR Recovery & Dashboard (`/app/recovery`, `/app/overview`, `/app/detective`):** Generate QR PNG, decode/validate as custodian, confirm handover, refresh Dashboard to show `+1` physical recovery, and ask Findora Detective for live status (45s).

---

## 4. 15 Judges' Questions & Technical Answers

1. **Why use a multi-agent architecture instead of one monolithic prompt?**
   Separating concerns enforces least privilege and auditability: `VisionAgent` inspects images without ever seeing confidential owner notes, `ContextAgent` handles semantics + Haversine geo math, deterministic `MatchingAgent` computes transparent auditable weights, and `RecoveryAgent` uses pure cryptography (`secrets` + SHA-256) with zero LLM involvement.
2. **Which agents actually call Google Gemini, and which are deterministic?**
   `VisionAgent`, `ContextAgent` (description normalization/comparison), `VerificationAgent`, and the `Findora Detective` endpoint call `gemini-3.5-flash-lite`. `OrchestratorAgent`, `MatchingAgent`, `NotificationAgent`, `RecoveryAgent`, Haversine distance, and timestamp checks are 100% deterministic.
3. **Why shouldn't high AI similarity automatically approve a claim?**
   Two mass-produced items (e.g., identical Sony headphones or HydroFlask bottles) can look 95% similar visually and geographically. AI matching is strictly a heuristic filter; final custody requires confidential verification + human decision.
4. **How are confidential ownership details protected from claimants and the chatbot?**
   They are isolated in `confidential_ownership_details` and excluded from all public serializers, match cards, notification messages, CSV exports, and chatbot prompts. During verification, claimants receive only `question_id` and `question_text` — never `private_evidence_reference` or `evaluation_criteria`.
5. **How do you handle a report missing an uploaded image?**
   `MatchingAgent` proportionally redistributes missing optional weights (e.g., 30/20/10 = 60 denominator) instead of forcing zero, while explicitly listing `image` under `missing_evidence`. Crucially, if visual analysis *failed* due to an AI outage, the 40% weight stays in the denominator so errors never inflate similarity scores.
6. **What happens if Gemini returns a `503` or `429` during verification?**
   `GeminiService` retries transient API/transport errors with jittered exponential backoff (`GEMINI_MAX_RETRIES=4`). If upstream remains unavailable, the backend returns HTTP `503` honestly and **does not consume** any verification attempt or generate fake scores.
7. **How is the recovery QR code protected against forgery or replay attacks?**
   `RecoveryAgent` generates 256 bits via `secrets.token_urlsafe(32)`, stores only its SHA-256 digest in `recovery_tokens`, returns the raw token with `Cache-Control: no-store`, enforces a 30-minute TTL, blocks claimant self-redemption (`403`), and performs a conditional atomic SQL update (`WHERE used_at IS NULL AND revoked_at IS NULL`) so concurrent or repeated scans return `409 Conflict`.
8. **How do you prevent race conditions if two claimants claim the same found item?**
   SQLite partial unique indexes enforce at most one active claim per `(claimant_id, match_id)` and at most one `approved`/`recovery_ready`/`recovered` claim per physical `found_item_id`.
9. **How do you defend against prompt injection in descriptions or verification answers?**
   Untrusted strings are wrapped in `<untrusted_data>` XML boundaries with explicit system instructions ignoring override commands; Gemini outputs are validated via strict Pydantic schemas; and `VerificationAgent` never lets scores bypass human approval.
10. **What prevents spreadsheet formula injection in CSV exports?**
    Every cell passes through `_safe_csv_cell`, prefixing a single quote `'` before leading `=`, `+`, `-`, `@`, `\t`, or `\r` characters, and authorization rejects unrelated users (`403`).
11. **How is authentication & CSRF handled?**
    Passwords use Argon2id (`pwdlib[argon2]`). Sessions use signed JWTs inside `HttpOnly` cookies paired with a double-submit `findora_csrf_token` cookie validated on mutating requests.
12. **How do you handle location privacy on the interactive map?**
    Coordinates are optional (`latitude`/`longitude`), browser geolocation requires an explicit button click, private `storage_location` stays off public endpoints, and public coordinates are rounded to 3 decimal places (~110 m).
13. **Why is one recovered physical item counted once on the dashboard even though two reports close?**
    While both the `LostItem` and `FoundItem` statuses become `Recovered`, `completed_recoveries` queries distinct recovered `OwnershipClaim` records (`1` physical handover), preventing double counting.
14. **What are the current limitations of this MVP?**
    SQLite + FastAPI `BackgroundTasks` require single-replica deployment unless migrated to PostgreSQL + Redis workers; Gemini preview endpoint latency/503s depend on upstream Google API stability; and physical webcam QR scanning was not exercised in headless QA (`jsQR` image upload & manual token validation are verified).
15. **How would you scale Findora AI for multi-campus production?**
    Move from SQLite to managed PostgreSQL with PostGIS geospatial indexing, offload `OrchestratorAgent` jobs to Celery/RQ or Cloud Tasks workers, store uploaded media in S3/GCS with signed URLs, and add institutional OIDC/SAML SSO.
