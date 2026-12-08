# Findora AI — Google Cloud Run Deployment & Persistence Guide

This document describes Google Cloud Run compatibility for **Findora AI**, compares it against the existing single-service Railway deployment, analyzes **ephemeral storage** and **background task** constraints honestly, and provides exact deployment commands.

---

## 1. Current Container Compatibility (`Dockerfile`)

The repository root [Dockerfile](file:///d:/projects/Findora%20AI/Dockerfile) already builds a unified single-service container compatible with both Railway and Cloud Run:

1. **Stage 1 (`node:22-alpine`):** Installs frontend dependencies via `npm ci` and builds the code-split Vite SPA (`VITE_API_BASE_URL=""` for same-origin `/api/*` requests).
2. **Stage 2 (`python:3.12-slim`):** Installs `backend/requirements.txt`, copies `backend/app` and `/frontend/dist` -> `/app/static`, and serves both API + SPA on `0.0.0.0:${PORT:-8000}`:
   ```sh
   uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
   ```
3. **Same-Origin HTTPS Cookies & Proxy Headers:**
   - `SERVE_FRONTEND=true`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax` work identically over Cloud Run TLS termination (`*.run.app`), avoiding third-party cookie blocking.
   - `app.main:add_security_headers` detects `X-Forwarded-Proto: https` (set automatically by Cloud Run / Railway proxies) and emits `Strict-Transport-Security`.
   - `get_client_ip()` reads `X-Forwarded-For` for auth rate limiting.
4. **Health Probe:** `GET /api/health` returns HTTP `200` (`{"status": "healthy", "service": "Findora AI", "database": "connected"}`).

---

## 2. Critical Cloud Run Architecture Considerations

### A. Ephemeral Container Filesystem (SQLite + `/app/data/uploads`)
Cloud Run container instances use an **in-memory ephemeral filesystem** — any writes to `/app/data/findora.db` or `/app/data/uploads` on plain Cloud Run disappear on instance scale-to-zero, crash, or revision rollout.

> **Important:** Do **not** deploy local SQLite (`sqlite:////app/data/findora.db`) to plain ephemeral Cloud Run storage while expecting multi-instance or restart persistence.

| Storage Tier | Best Option for Hackathon Prototype | Production-Grade Option | Notes |
| :--- | :--- | :--- | :--- |
| **Database** | **Cloud SQL for PostgreSQL** (`db-f1-micro` / Serverless) OR Cloud Run GCS FUSE volume (single instance `--max-instances=1` only) | **Cloud SQL PostgreSQL** (`DATABASE_URL=postgresql+psycopg://...` — requires adding `psycopg[binary]` before migrating) | SQLite works safely over GCS FUSE only with `max-instances=1` and `--execution-environment=gen2`; Cloud SQL is recommended for concurrent multi-instance traffic. |
| **Uploaded Item Photos** | **Cloud Storage (GCS) Bucket Volume Mount** (`/app/data/uploads`) or **GCS SDK signed/proxy upload** | **GCS Bucket Volume Mount (`--add-volume` / `--add-volume-mount`)** | Cloud Run Gen2 natively mounts a GCS bucket onto `/app/data/uploads` without code changes to `image_storage.py`. |

### B. Background Agent Execution Under Cloud Run CPU Throttling
Findora AI schedules autonomous 7-agent investigations via FastAPI `BackgroundTasks` right after returning `HTTP 201 Created` on `POST /api/reports/lost` or `/found`.
- **Cloud Run default (`--cpu-throttling` enabled):** Cloud Run allocates CPU **only while an active HTTP request is open**, starving or freezing `BackgroundTasks` right after `201 Created` is sent!
- **Required Cloud Run Flag:** Always deploy with **`--no-cpu-throttling`** (instance-based CPU billing, `--min-instances=1` if you want warm background execution) OR dispatch investigations via Cloud Tasks. Passing `--no-cpu-throttling` keeps `BackgroundTasks` running reliably after HTTP `201` responses.

---

## 3. Cloud Run Deployment Commands (Execute Only After User Approval)

> Replace `<PROJECT_ID>`, `<REGION>`, `<GCS_BUCKET>`, and `<CLOUD_RUN_URL>` with your Google Cloud values. Never pass raw secrets in git-tracked files; use Secret Manager (`--set-secrets`).

```bash
# 1. Authenticate & select project
gcloud auth login
gcloud config set project <PROJECT_ID>

# 2. Enable required APIs
gcloud services enable run.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com storage.googleapis.com

# 3. Create a GCS bucket for persistent uploaded images (and optional SQLite single-instance data)
gcloud storage buckets create gs://<GCS_BUCKET> --location=<REGION>

# 4. Store secrets safely in Secret Manager (never commit secrets)
printf "%s" "YOUR_GEMINI_API_KEY" | gcloud secrets create findora-gemini-key --data-file=-
printf "%s" "YOUR_64_CHAR_JWT_SECRET" | gcloud secrets create findora-jwt-secret --data-file=-

# 5. Build container image cleanly using Cloud Build (from repository root)
gcloud builds submit --tag gcr.io/<PROJECT_ID>/findora-ai:latest .

# 6. Deploy to Cloud Run Gen2 with --no-cpu-throttling and GCS volume mount
gcloud run deploy findora-ai \
  --image gcr.io/<PROJECT_ID>/findora-ai:latest \
  --region <REGION> \
  --platform managed \
  --execution-environment gen2 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --cpu 1 \
  --no-cpu-throttling \
  --max-instances 1 \
  --add-volume name=findora-data,type=cloud-storage,bucket=<GCS_BUCKET> \
  --add-volume-mount volume=findora-data,mount-path=/app/data \
  --set-env-vars "GEMINI_MODEL=gemini-3.5-flash-lite,SERVE_FRONTEND=true,STATIC_DIR=/app/static,DATABASE_URL=sqlite:////app/data/findora.db,UPLOAD_DIR=/app/data/uploads,COOKIE_SECURE=true,COOKIE_SAMESITE=lax,FRONTEND_URL=https://<CLOUD_RUN_URL>" \
  --set-secrets "GEMINI_API_KEY=findora-gemini-key:latest,JWT_SECRET_KEY=findora-jwt-secret:latest"
```

After deployment:
1. Update `FRONTEND_URL` to the assigned `https://findora-ai-<hash>-<region>.run.app` service URL (`gcloud run services update findora-ai ...`).
2. Verify `GET https://<CLOUD_RUN_URL>/api/health` and `GET https://<CLOUD_RUN_URL>/api/ai/status`.

---

## 4. Expected Cost Notes (GCP)

- **Cloud Run with `--no-cpu-throttling` + `--min-instances=0`:** Scales to zero when idle; billed only per active instance-second (~free within GCP monthly Cloud Run always-free / trial credits for light hackathon demos). Setting `--min-instances=1` keeps one instance warm (~USD \$15–\$30/month if left running continuously at 1 vCPU / 1 GiB without free credits).
- **Cloud Storage Bucket:** Negligible for hackathon demo photos (~USD \$0.02/GB/month).
- **Optional Cloud SQL PostgreSQL (`db-f1-micro`):** ~USD \$7–\$10/month if provisioned instead of single-instance GCS volume storage.
- **Railway Status:** Your existing single-service Railway deployment remains live and untouched at `https://findora-ai-production.up.railway.app` until official hosting rules are confirmed.
