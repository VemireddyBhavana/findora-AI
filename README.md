# Findora AI — The Lost & Found Detective

> **"You lose it. AI finds it."** *(Challenge PS01)*

Findora AI is a full-stack, multi-agent Lost & Found platform designed for university campuses, transit hubs, public venues, and events. It coordinates **seven specialized agents** combining Google Gemini (`gemini-3.5-flash-lite`) multimodal reasoning with deterministic spatial/temporal scoring, privacy-preserving verification, mandatory human approval, and single-use cryptographic QR handover.

---

## Problem Statement (PS01) & Proposed Solution

Campus and venue Lost & Found desks rely on unindexed bins and spreadsheets where owners describe items differently from finders, photos sit uncompared, and high-value returns lack verifiable ownership proof.

Findora AI automates end-to-end item recovery cleanly:
1. **Lost & Found Reporting:** Validated JPEG/PNG/WEBP image uploads (EXIF/GPS stripped, UUID filenames, 5 MB limit), optional OpenStreetMap coordinates (`latitude`/`longitude` rounded to 3 decimals on public endpoints), and isolated private details (`confidential_ownership_details`).
2. **Autonomous Seven-Agent Investigation:** Automatically triggered on eligible report creation/edits; compares candidate pairs across visual, semantic description, Haversine distance, and timestamp signals.
3. **Explainable Weighted Scoring (`40/30/20/10`):** Computes `40% Image + 30% Description + 20% Location + 10% Time` with proportional missing-image redistribution, contradiction caps, and honest fail-closed behavior if AI is unavailable. Match scores are presented explicitly as **heuristic similarity estimates**, never proof of ownership.
4. **Confidential Ownership Verification & Human Approval:** `VerificationAgent` generates non-public questions from hidden finder notes, grades answers against prompt-injection defenses (3-attempt / 15-minute limits), and routes passing claims to an authorized finder or administrator — never auto-approving.
5. **Single-Use Cryptographic QR Handover:** After human approval, `RecoveryAgent` mints a 256-bit `secrets` token stored only as a SHA-256 hash (`Cache-Control: no-store`), rendered as a PNG QR code (`qrcode`), validated via live camera scan (`jsQR`), image upload decode, or manual fallback, and confirmed in an atomic single-use transaction (`409 Conflict` on replay).

---

## Seven-Agent Architecture

```mermaid
flowchart LR
    R[Lost / Found Report] --> O[1. Orchestrator Agent<br/>Deterministic]
    O --> V[2. Vision Agent<br/>Gemini Multimodal]
    O --> C[3. Context Agent<br/>Gemini Semantics + Haversine Math]
    V --> M[4. Matching Agent<br/>Deterministic 40/30/20/10]
    C --> M
    M --> N[5. Notification Agent<br/>Deterministic Alerts]
    N --> VER[6. Verification Agent<br/>Gemini Confidential Q&A]
    VER -->|Human Approval Mandatory| REC[7. Recovery Agent<br/>Deterministic 256-bit SHA-256 QR]
```

See [docs/PROBLEM_STATEMENT_ALIGNMENT.md](docs/PROBLEM_STATEMENT_ALIGNMENT.md) for the complete PS01 traceability matrix mapping every requirement to code, endpoints, UI routes, and tests.

---

## Technology Stack

- **Frontend:** React 18, Vite 6 (route-level `React.lazy` code splitting + vendor chunks), Tailwind CSS v4, React Router DOM v7, Axios, Recharts, Lucide React, Leaflet & React Leaflet, jsQR
- **Backend:** Python 3.11+, FastAPI, Uvicorn, SQLAlchemy, SQLite (`PRAGMA foreign_keys=ON`), Pydantic v2, Google GenAI SDK (`google-genai`), `qrcode`, Pillow, PyJWT, `pwdlib[argon2]`
- **Database Schema (12 Tables):** `users`, `lost_items`, `found_items`, `confidential_ownership_details`, `investigations`, `report_analyses`, `matches`, `ownership_claims`, `verification_challenges`, `recovery_tokens`, `notifications`, `agent_logs`

---

## Quick Start (Linux / macOS & Windows)

### Prerequisites
- Python `3.11+`
- Node.js `18+` (Node `22` recommended) and `npm`
- Optional for live AI endpoints: a Google Gemini API key (`GEMINI_API_KEY`) — deterministic unit/integration tests run cleanly with no private API key.

### 1. Backend Setup

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
```

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` (required only for live Gemini & custom secrets):
```env
GEMINI_API_KEY=your_google_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
JWT_SECRET_KEY=replace_with_a_strong_64_char_secret
FRONTEND_URL=http://localhost:5173
```

Initialize SQLite tables and optionally seed an admin user (`/api/auth/register` always creates `role="user"`):
```bash
python -c "from app.database import init_db; init_db()"
python -m app.cli create-admin --email admin@example.com --full-name "Findora Admin" --password "StrongAdminPassword123!"
uvicorn app.main:app --host 127.0.0.1 --port 8000
```
API docs (Swagger): `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

```bash
cd frontend
npm ci
cp .env.example .env   # Windows PowerShell: copy .env.example .env
npm run dev            # Runs at http://localhost:5173
```

Production build check:
```bash
npm run build
```

---

## Reproducible Verification & Testing

Deterministic tests are cleanly separated from live Gemini tests via the `live_ai` pytest marker in [backend/pyproject.toml](backend/pyproject.toml), allowing external evaluators to verify the codebase without private credentials.

### Deterministic Backend Suite (Default `pytest`, No API Key Required)
```bash
cd backend
pip install -r requirements.txt -r requirements-dev.txt
ruff check app tests
pytest --cov=app --cov-report=term-missing -v
pip-audit
```
*(In `backend/pyproject.toml`, `addopts = "-m 'not live_ai'"` ensures plain `pytest` runs all deterministic tests cleanly with no external credentials.)*

### Live Gemini Integration Tests (Requires Valid `GEMINI_API_KEY`)
```bash
cd backend
pytest -o addopts="" -m live_ai -v
# Or run all 31 backend tests together:
pytest -o addopts="" -v --cov=app --cov-report=term-missing
```

### Frontend Lint, Accessibility (`axe-core`) Tests & Build
```bash
cd frontend
npm run lint
npm test
npm run build
npm audit
```

### Latest Verified Results
- **Live Vercel Web Application:** [`https://findoraai.vercel.app`](https://findoraai.vercel.app) (full 7-agent cookie+CSRF E2E verified live: `INV-6C825662AAB9 completed`, `MATCH-1: 93.86`, QR `jsQR` decode, atomic confirm + `409` replay rejection, `+1` dashboard recovery).
- **Deterministic Backend Suite (`pytest`, keyless):** `30 passed, 4 deselected in 13.92s` (`80%` deterministic coverage with `GEMINI_API_KEY=""`).
- **Complete Backend Suite (`pytest -o addopts="" -v --cov=app`):** `31/31` passed prior to adding the 3 additional PostgreSQL/GCS/agent tests (`87%` full-suite coverage on that run).
- **Backend Lint & Vulnerability Audit:** `ruff check app tests` (`All checks passed!`), `pip-audit` (`No known vulnerabilities found`).
- **Frontend Lint, Tests & Build:** `eslint src` (`0` errors), `vitest run` (`7 passed` incl. `ErrorBoundary` & `axe-core` WCAG 2.2 AA scans), `npm audit` (`0 vulnerabilities`), `vite build` (`102.69 kB` app shell + code-split chunks).

---

## Security, Efficiency & Accessibility Highlights

- **Security:** Argon2id password hashing, HttpOnly JWT + double-submit CSRF cookies, sliding-window IP rate limiting (`429` + `Retry-After`) on login/register, security response headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS behind HTTPS), `Path.is_relative_to` traversal protection, EXIF stripping, spreadsheet formula neutralization in CSV exports, and prompt-injection delimiters.
- **Efficiency:** Composite SQLite indexes on hot tables, SQL `joinedload` & `GROUP BY` batch lookups eliminating N+1 queries on `/api/matches`, `/api/claims`, and `/api/reports`, visibility-aware notification polling, and route-level lazy loading splitting `leaflet`, `recharts`, and `jsqr` out of the initial JS bundle.
- **Accessibility:** Skip-to-content links (`#main-content`), keyboard focus-visible rings, `@media (prefers-reduced-motion: reduce)`, `Modal` focus restoration + `Escape` dismissal + `aria-labelledby`, `aria-invalid`/`aria-describedby` form errors, `aria-live="polite"` statuses/toasts, screen-reader chart summaries, manual Latitude/Longitude coordinate inputs on maps, and manual token fallback alongside QR camera/image decode.

---

## Deployment Notes (Railway & Google Cloud Run)

- **Single-Service Container:** Root [Dockerfile](Dockerfile) builds React (`npm ci` + `vite build`) and serves both static SPA and FastAPI from one origin on `0.0.0.0:${PORT:-8000}` (`COOKIE_SECURE=true`, `SERVE_FRONTEND=true`).
- **Google Cloud Run Persistence & Background Execution:** See [docs/CLOUD_RUN_DEPLOYMENT.md](docs/CLOUD_RUN_DEPLOYMENT.md) for `--no-cpu-throttling` (required for post-response FastAPI `BackgroundTasks`), persistent GCS volume mount vs. Cloud SQL guidance (never store durable SQLite/uploads on ephemeral Cloud Run paths), and `gcloud` deployment commands.
- **Documentation Index:**
  - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
  - [docs/API_CONTRACT.md](docs/API_CONTRACT.md)
  - [docs/PROBLEM_STATEMENT_ALIGNMENT.md](docs/PROBLEM_STATEMENT_ALIGNMENT.md)
  - [docs/CLOUD_RUN_DEPLOYMENT.md](docs/CLOUD_RUN_DEPLOYMENT.md)
  - [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)
  - [docs/PRESENTATION_GUIDE.md](docs/PRESENTATION_GUIDE.md)

---

## Known Limitations

- **Physical Webcam Hardware (`NOT TESTED` headless):** Live `getUserMedia` camera scanning on [RecoveryPage.jsx](frontend/src/pages/RecoveryPage.jsx) requires physical camera hardware; PNG QR decoding via `jsQR` and manual token validation are verified end-to-end.
- **Third-Party Gemini Burst Limits:** Heavy burst concurrency against free/standard Gemini endpoints can occasionally return upstream `HTTP 503`; mitigated via `BoundedSemaphore` (`GEMINI_MAX_CONCURRENCY=3`) and exponential jittered retries (`GEMINI_MAX_RETRIES=4`).
- **Local Docker Desktop CLI:** `docker` CLI was not installed on the local Windows workstation; container builds are verified via Railway remote builds and the unified root [Dockerfile](Dockerfile).
