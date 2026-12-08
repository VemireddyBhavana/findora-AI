# Findora AI — The Lost & Found Detective

> **"You lose it. AI finds it."**

Findora AI is a full-stack, multi-agent Lost & Found platform built for campuses, institutions, public venues, and events. It coordinates seven specialized backend agents powered by Google Gemini (`gemini-3.5-flash-lite`) alongside deterministic cryptographic recovery logic so lost and found reports are analyzed multimodally, matched with transparent evidence explanations, verified through confidential Q&A, reviewed by human custodians, and recovered via single-use QR codes.

---

## Problem Statement

Traditional campus and venue Lost & Found operations depend on unindexed storage bins and manual spreadsheets. Genuine owners struggle to describe items reliably, staff cannot cross-compare dozens of photos and reports manually, and high-value items risk fraudulent claims without verifiable ownership checks.

## Proposed Solution & Key Features

1. **Structured Lost & Found Reporting** — Authenticated submission of lost and found items with validated JPEG/PNG/WEBP image uploads (EXIF stripped, 5 MB cap), optional OpenStreetMap pin coordinates, and isolated confidential ownership details (`confidential_ownership_details`).
2. **Seven-Agent Autonomous Investigation Pipeline** — Automatic background analysis across visual, contextual, location (text + Haversine distance), and temporal signals with real `AgentLog` audit trails.
3. **Explainable Weighted AI Matching** — Evaluates `40% image + 30% description + 20% location + 10% time` with proportional missing-evidence redistribution and contradiction guards. Similarity scores are explicitly presented as heuristic estimates rather than proof of ownership.
4. **Confidential Ownership Verification (`VerificationAgent`)** — Dynamically generates non-public verification questions from private finder notes, evaluates answers with prompt-injection guards, enforces 3-attempt and 15-minute limits, and escalates to human review without auto-approving.
5. **Human Approval & Secure QR Recovery (`RecoveryAgent`)** — Authorized finders or administrators review submitted answers before approving. Approved claims generate a 256-bit cryptographically random token (only the SHA-256 hash is stored in SQLite) rendered as a PNG QR code (`Cache-Control: no-store`). Handover supports live camera QR scanning (`jsQR`), QR image decoding, or manual token validation, followed by atomic single-use confirmation.
6. **Analytics, Location Map, CSV Export & Findora Detective** — Real SQLite analytics (Recharts), Leaflet OpenStreetMap pin explorer with public 3-decimal privacy rounding, sanitized CSV investigation export (formula-injection protected), live notification polling, and a grounded Gemini Detective chatbot.

---

## Seven-Agent Architecture

| Agent | Role | Engine | Key Responsibilities |
| --- | --- | --- | --- |
| **1. Orchestrator Agent** | Workflow Coordinator | Deterministic + DB | Queues background investigations, caches `ReportAnalysis`, shortlists candidates, persists `AgentLog` timings, handles restart recovery |
| **2. Vision Analysis Agent** | Multimodal Visual Analyst | Gemini (`gemini-3.5-flash-lite`) | Extracts item category, colour, brand, material, markings, and compares item photographs (no facial recognition) |
| **3. Context Analysis Agent** | Spatio-Temporal Analyst | Gemini + Haversine Math | Normalizes semantics, compares descriptions, calculates Haversine + text location proximity and timestamp plausibility |
| **4. Matching Agent** | Cross-Item Ranker | Deterministic Weighted Engine | Combines signals (40/30/20/10), redistributes missing weights, prevents failed-AI score inflation, enforces conflict caps |
| **5. Notification Agent** | Alert Coordinator | Deterministic + DB | Dispatches deduplicated in-app alerts for matches, claims, verification, approvals, rejections, QR passes, and recoveries |
| **6. Ownership Verification Agent** | Anti-Fraud Verifier | Gemini + State Machine | Generates confidential questions, evaluates answers against hidden evidence, enforces attempt/expiry rules, routes manual reviews |
| **7. Recovery Coordination Agent** | Handover Coordinator | `secrets` + SHA-256 + `qrcode` | Issues 256-bit single-use tokens, renders QR PNGs, validates custodian previews, performs atomic item handover |

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React, Leaflet & React Leaflet, jsQR
- **Backend:** Python, FastAPI, Uvicorn, SQLAlchemy, SQLite (`PRAGMA foreign_keys=ON`), Pydantic, Google GenAI SDK (`google-genai`), `qrcode`, Pillow, PyJWT, `pwdlib[argon2]`
- **Database Schema (12 SQLite Tables):** `users`, `lost_items`, `found_items`, `confidential_ownership_details`, `investigations`, `report_analyses`, `matches`, `ownership_claims`, `verification_challenges`, `recovery_tokens`, `notifications`, `agent_logs`

---

## Prerequisites & Local Setup

- Python `3.11+`
- Node.js `18+` & `npm`
- Google Gemini API key

### 1. Backend Installation & Environment

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and set your secrets:

```env
GEMINI_API_KEY=your_google_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
JWT_SECRET_KEY=replace_with_strong_64_char_secret
FRONTEND_URL=http://localhost:5173
```

Initialize SQLite tables cleanly:

```powershell
python -c "from app.database import init_db; init_db()"
```

Create an authorized administrator account (public `/api/auth/register` never grants admin roles):

```powershell
python -m app.cli create-admin --email admin@example.com --full-name "Findora Admin" --password "StrongAdminPassword123!"
```

Start the FastAPI backend:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Installation & Startup

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Frontend runs on `http://localhost:5173`. For production bundle build:

```powershell
npm run build
```

---

## Testing Instructions

Run the complete automated pytest suite (uses isolated temporary SQLite DBs; real Gemini tests execute live API calls using `backend/.env`):

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Deployment Notes & Docker Configuration

Deployment files (`backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`) are provided for containerized same-origin production deployment:
- **HTTPS Cookies:** Set `COOKIE_SECURE=true` and keep same-origin reverse proxying (`/api/` routed by Nginx to FastAPI) so HttpOnly JWT cookies and `findora_csrf_token` work seamlessly without cross-site cookie issues.
- **Persistent Storage:** SQLite (`findora.db`) and uploaded images (`backend/uploads`) MUST reside on persistent volumes (`findora_sqlite_data` and `findora_uploads`). Never deploy SQLite/uploads to an ephemeral container filesystem without persistent volume mounts.
- *(Note: Docker was not installed on the local development host, so Docker Compose files are configuration-ready templates; local production builds were verified directly with Vite and Uvicorn.)*

---

## Security & Known Limitations

- **Secrets & Privacy:** `.env`, `*.db`, and `backend/uploads/*` are `.gitignore`d. Confidential finder answers, private storage locations, raw recovery tokens, and password hashes are excluded from public routes, notifications, CSV exports (with spreadsheet formula neutralization), and chatbot prompts.
- **Heuristic Matching Disclaimer:** Similarity scores are weighted MVP estimates, not proof of ownership. Human approval is mandatory before recovery QR issuance.
- **Physical Webcam Limitation:** Physical webcam streaming via `getUserMedia` was not exercised inside headless browser QA; QR PNG decoding (`jsQR`) and manual token recovery workflows were verified end-to-end.
