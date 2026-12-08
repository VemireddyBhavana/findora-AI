# Findora AI — Hackathon Demo Guide (3–5 Minutes)

> **"You lose it. AI finds it."**

Use this concise walkthrough to demonstrate Findora AI end-to-end during judging with real AI execution and database persistence.

---

## Pre-Demo Checklist
1. Ensure backend (`http://127.0.0.1:8000`) and frontend (`http://localhost:5173`) are running.
2. Confirm `GET /api/health` returns `healthy` and `GET /api/ai/status` confirms `gemini-3.5-flash-lite` is `operational`.
3. Keep two clear item photographs ready on disk (e.g., Lost photo and Found photo of a distinctive water bottle, headphones, or wallet).

---

## Live Demo Flow

### Step 1: Problem & Architecture Overview (30 sec)
- Open the Landing Page (`/`).
- Highlight the seven coordinated agents, strict confidential data isolation, and human-in-the-loop approval before item handover.

### Step 2: Real Lost & Found Submissions (60 sec)
- Register or log in as **User A (Owner)** → open **Report Lost Item** (`/app/report-lost`).
- Upload photo, enter item description & optional OpenStreetMap pin, submit → notice real `LOST-*` ID persisted in SQLite.
- In a private/second browser window, log in as **User B (Finder)** → open **Report Found Item** (`/app/report-found`).
- Upload matching photo, set `Storage Location` and **Confidential Ownership Details** (e.g., engraved initials / hidden sticker), submit → point out confidential details are never shown on **Explore Items** or **Location Map**.

### Step 3: Autonomous Multi-Agent Investigation & Match (45 sec)
- Open **AI Investigation** (`/app/investigation`) → point out live execution logs from Orchestrator, Vision, Context (Haversine geo + text), Matching, and Notification agents.
- Open **AI Matches** (`/app/matches`) → show side-by-side images, weighted score breakdown (`40/30/20/10`), evidence bullets, and click **Download CSV** on Investigation Monitor if showing audit export.

### Step 4: Confidential Ownership Verification & Approval (60 sec)
- As **User A**, click **Verify Ownership** on the match → **VerificationAgent** calls Gemini to generate non-public questions without revealing the answer.
- Submit answers → Gemini evaluates alignment and records score & attempt count (`awaiting_review`), emphasizing that AI score never auto-approves ownership.
- Switch to **User B** (or Admin) on **Ownership Claims → Review Queue** (`/app/claims`) → inspect submitted answers and click **Approve Claim**.

### Step 5: Secure Single-Use QR Recovery & Analytics (45 sec)
- As **User A**, open **Recovery & QR** (`/app/recovery`) → generate the 256-bit single-use QR pass (`Cache-Control: no-store`).
- As **User B**, paste/scan or upload the QR PNG on **Custodian Scanner** → click **Validate Token** to preview safe handover details, then click **Confirm Physical Handover & Mark Recovered**.
- Refresh **Overview Dashboard** (`/app/overview`) → show updated recovered items count, Recharts analytics, all 7 operational agents, and **Findora Detective** (`/app/detective`) answering cleanly from the live DB.

> **Demo Fallback Note:** If live Gemini latency is momentarily high during venue Wi-Fi spikes, inspect a previously completed investigation from the Investigation selector dropdown — clearly noting it is an earlier recorded investigation rather than a new live run.
