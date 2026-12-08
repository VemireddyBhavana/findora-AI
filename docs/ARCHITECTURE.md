# Findora AI — System Architecture

## 1. Overall System Architecture

```mermaid
flowchart TB
    Browser["React + Vite + Tailwind UI\n(Leaflet Map, Recharts, jsQR, Axios)"]
    Proxy["Nginx Same-Origin Reverse Proxy\n(Production) / Vite Dev (5173)"]
    API["FastAPI Backend (8000)\nAuth, Reports, Claims, Recovery, Export"]
    DB["SQLite + SQLAlchemy\n(12 Tables, Foreign Keys ON)"]
    Storage["Local Validated Image Storage\n(EXIF Stripped, Safe Filenames)"]
    Gemini["Google Gemini API\n(gemini-3.5-flash-lite)"]
    Agents["7-Agent Pipeline\n(AI + Deterministic Coordination)"]

    Browser --> Proxy
    Proxy --> API
    API --> DB
    API --> Storage
    API --> Agents
    Agents --> DB
    Agents --> Storage
    Agents --> Gemini
```

---

## 2. Seven-Agent Pipeline (AI vs Deterministic Components)

```mermaid
flowchart LR
    Report["Lost / Found Report Saved"] --> A1["1. Orchestrator Agent\n[Deterministic + DB Cache]"]
    A1 --> A2["2. Vision Agent\n[Gemini Multimodal AI]"]
    A1 --> A3["3. Context Agent\n[Gemini Semantics + Haversine Geo/Time]"]
    A2 --> A4["4. Matching Agent\n[Deterministic Weighted Scorer 40/30/20/10]"]
    A3 --> A4
    A4 -->|"Score >= 60%"| A5["5. Notification Agent\n[Deterministic Alert Dispatcher]"]
    A5 --> Claim["Claim Initiated by Lost Owner"]
    Claim --> A6["6. Verification Agent\n[Gemini Q&A + Attempt/Expiry Guards]"]
    A6 --> Human{"Explicit Human Review\n(Finder or Admin Decision)"}
    Human -->|"Approved"| A7["7. Recovery Agent\n[Deterministic 256-bit Token + SHA-256 + QR PNG]"]
    Human -->|"Rejected"| EndRejected["Claim Closed (Rejected)"]
    A7 --> Handover["Custodian Validates & Confirms\n(Atomic SQLite Transaction)"]
```

---

## 3. Ownership Verification & State Machine

```mermaid
stateDiagram-v2
    [*] --> pending_verification : Claimant opens claim
    pending_verification --> verification_in_progress : Gemini generates private questions
    pending_verification --> awaiting_review : Insufficient private evidence
    verification_in_progress --> awaiting_review : Passed (>=80%) or Inconclusive (50-79.9%)
    verification_in_progress --> verification_failed : Insufficient alignment (<50%)
    verification_failed --> verification_in_progress : Retry (<3 attempts)
    verification_failed --> awaiting_review : Manual review escalation
    awaiting_review --> approved : Human Finder/Admin Approve
    awaiting_review --> rejected : Human Finder/Admin Reject
    approved --> recovery_ready : RecoveryAgent issues hashed QR token
    recovery_ready --> recovered : Custodian atomic handover confirmation
```

---

## 4. Secure QR Recovery Handover Sequence

```mermaid
sequenceDiagram
    participant Claimant
    participant Frontend
    participant Backend as FastAPI + RecoveryAgent
    participant DB as SQLite (recovery_tokens)
    participant Custodian as Finder / Admin

    Claimant->>Frontend: Request Recovery QR Pass
    Frontend->>Backend: POST /api/claims/{id}/recovery/generate
    Backend->>DB: Verify approved claim & no active conflict
    Backend->>DB: Store SHA-256(token), revoke prior active tokens
    Backend-->>Frontend: Raw 256-bit Token + PNG QR (Cache-Control: no-store)
    Claimant->>Custodian: Present QR or Manual Token at Pickup
    Custodian->>Backend: POST /api/recovery/validate {token}
    Backend-->>Custodian: Safe Preview (never auto-recovers)
    Custodian->>Backend: POST /api/recovery/confirm {token}
    Backend->>DB: Atomic update used_at, claim, lost/found items, match -> Recovered
    Backend-->>Custodian: Recovery Confirmed
```

---

## 5. Core Database Relationships (12 SQLite Tables)

```mermaid
erDiagram
    users ||--o{ lost_items : reports
    users ||--o{ found_items : finds
    found_items ||--|| confidential_ownership_details : isolates
    lost_items ||--o{ matches : candidate_for
    found_items ||--o{ matches : candidate_for
    matches ||--o{ ownership_claims : initiates
    ownership_claims ||--o{ verification_challenges : creates
    ownership_claims ||--o{ recovery_tokens : authorizes
    users ||--o{ notifications : receives
    investigations ||--o{ agent_logs : records
```
