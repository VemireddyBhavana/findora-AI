# Findora AI — System Architecture

## 1. Overview

**Findora AI** ("You lose it. AI finds it.") is an autonomous Lost & Found investigation platform designed for educational institutions, public venues, and large events. It pairs a React + Tailwind CSS frontend with a FastAPI backend, SQLite persistence, and a modular multi-agent AI pipeline powered by the Google Gemini API (`google-genai`).

## 2. High-Level Architecture

```text
+-----------------------+        REST / JSON        +-------------------------+
|   React + Vite UI     | <-----------------------> |      FastAPI API        |
| (Tailwind, Axios,     |   VITE_API_BASE_URL       |  CORS, Validation,      |
|  Router, Recharts)    |                           |  Auth, Uploads, QR      |
+-----------------------+                           +------------+------------+
                                                                 |
                                    +----------------------------+----------------------------+
                                    |                                                         |
                                    v                                                         v
                        +-----------------------+                               +---------------------------+
                        |   SQLite / SQLAlchemy |                               |  Multi-Agent Orchestrator |
                        |  Items, Claims, Logs  |                               |   (google-genai SDK)      |
                        +-----------------------+                               +-------------+-------------+
                                                                                              |
                                  +-----------------+-----------------+-----------------+-----+-----------+
                                  v                 v                 v                 v                 v
                           [VisionAgent]     [ContextAgent]    [MatchingAgent]  [VerificationAgent] [RecoveryAgent]
                                                                                       |
                                                                               [NotificationAgent]
```

## 3. Multi-Agent Responsibilities

1. **OrchestratorAgent (`app/agents/orchestrator.py`)** — Coordinates the end-to-end investigation pipeline, manages state transitions, and logs real agent execution steps.
2. **VisionAgent (`app/agents/vision_agent.py`)** — Uses Gemini multimodal vision to extract structured visual traits (category, color, brand, marks, condition) from item photos.
3. **ContextAgent (`app/agents/context_agent.py`)** — Normalizes free-text descriptions, campus/venue locations, and timestamps while isolating confidential owner details.
4. **MatchingAgent (`app/agents/matching_agent.py`)** — Compares candidate lost/found items across visual, semantic, spatial, and temporal signals to produce explainable match scores.
5. **VerificationAgent (`app/agents/verification_agent.py`)** — Generates confidential ownership verification questions and evaluates claimant responses to prevent fraud.
6. **NotificationAgent (`app/agents/notification_agent.py`)** — Creates actionable in-app alerts for candidate matches, verification updates, and collection readiness.
7. **RecoveryAgent (`app/agents/recovery_agent.py`)** — Generates single-use collection codes and QR payloads for admin-approved item handovers.

## 4. Security & Privacy Principles

- Gemini API credentials remain strictly server-side in `backend/.env` and are never exposed to the browser or committed to Git.
- Ownership is never auto-approved solely on AI similarity; confidential verification and human/admin approval gate final recovery.
- Uploaded media is stored outside Git tracking and validated before persistence.
