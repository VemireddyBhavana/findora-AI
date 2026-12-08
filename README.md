# Findora AI — The Lost & Found Detective

> **"You lose it. AI finds it."**

An intelligent, autonomous Lost & Found platform for educational institutions, public spaces, and large events. Findora AI combines multimodal image understanding, spatio-temporal context analysis, explainable matching, confidential ownership verification, and QR-based secure handover through a collaborative multi-agent AI architecture.

---

## Problem Statement

Traditional campus and event Lost & Found desks rely on manual spreadsheets, unindexed photo bins, and ad-hoc social media posts. Owners struggle to describe items accurately, staff lack time to cross-check hundreds of reports, and high-value items risk fraudulent claims due to weak ownership verification.

## Project Objective

Build an autonomous, privacy-conscious Lost & Found platform that:
1. Extracts structured visual and contextual clues from lost/found reports.
2. Automatically discovers and explains cross-matches between lost and found items.
3. Protects owners against fraud through confidential AI-assisted verification and human/admin approval.
4. Coordinates secure recovery via single-use collection codes and QR handovers.

---

## Technology Stack

- **Frontend:** React.js (Vite), JavaScript, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts
- **Backend:** Python, FastAPI, Uvicorn, SQLAlchemy, SQLite, Pydantic, Python Multipart, Python Dotenv
- **AI & Multi-Agent:** Google Gemini API (`google-genai` SDK), multimodal image understanding, structured JSON outputs, modular Python multi-agent orchestration
- **Utilities:** Local image storage, QR code generation (`qrcode`), Git

---

## Project Structure

```text
findora-ai/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.js
├── backend/
│   ├── app/
│   │   ├── agents/
│   │   │   ├── __init__.py
│   │   │   ├── base.py
│   │   │   ├── orchestrator.py
│   │   │   ├── vision_agent.py
│   │   │   ├── context_agent.py
│   │   │   ├── matching_agent.py
│   │   │   ├── verification_agent.py
│   │   │   ├── notification_agent.py
│   │   │   └── recovery_agent.py
│   │   ├── routes/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── database.py
│   │   ├── config.py
│   │   └── main.py
│   ├── uploads/
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── docs/
│   ├── ARCHITECTURE.md
│   └── DEVELOPMENT_PLAN.md
├── .gitignore
└── README.md
```

---

## Planned Multi-Agent Architecture

1. **Orchestrator Agent** — Coordinates the end-to-end investigation workflow and execution logs.
2. **Vision Agent** — Analyzes uploaded item photos via Gemini multimodal vision to extract structured visual traits.
3. **Context Agent** — Normalizes descriptions, locations, and timestamps while separating confidential owner details.
4. **Matching Agent** — Compares lost and found candidates across visual, semantic, spatial, and temporal signals with explainable confidence scores.
5. **Verification Agent** — Generates and evaluates confidential ownership verification questions to prevent fraudulent claims.
6. **Notification Agent** — Creates match, verification, and collection readiness alerts.
7. **Recovery Agent** — Issues single-use collection codes and QR codes for approved item handovers.

---

## Environment Configuration

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure your values:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=your_configured_gemini_model
DATABASE_URL=sqlite:///./findora.db
UPLOAD_DIR=uploads
FRONTEND_URL=http://localhost:5173
```

> **Note:** Never commit `.env` files or expose `GEMINI_API_KEY` to the frontend. The backend starts cleanly even before a Gemini key is configured and reports AI status as pending until verified.

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env` if customizing the API URL:

```env
VITE_API_BASE_URL=http://localhost:8000
```

---

## Setup & Startup Instructions (Windows PowerShell)

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API Root: http://localhost:8000/
- Health Endpoint: http://localhost:8000/api/health
- AI Status Endpoint: http://localhost:8000/api/ai/status
- Swagger Docs: http://localhost:8000/docs

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

- Frontend App: http://localhost:5173
