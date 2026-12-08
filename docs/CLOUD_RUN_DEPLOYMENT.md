# Findora AI — Google Cloud Run Deployment Guide (Cloud SQL PostgreSQL + GCS)

This guide configures **Findora AI** for durable, hackathon-compliant **Google Cloud Run** hosting while preserving the existing local SQLite setup and working Railway demo.

---

## 1. Architecture Summary for Google Cloud Run

| Layer | Local / Tests | Google Cloud Run Production |
| :--- | :--- | :--- |
| **Runtime** | React + FastAPI same-origin | Root [Dockerfile](file:///d:/projects/Findora%20AI/Dockerfile) serving `/assets` + `/api/*` on `0.0.0.0:${PORT:-8000}` |
| **Database** | SQLite (`findora.db`) | **Cloud SQL for PostgreSQL** via Cloud Run Unix socket (`/cloudsql/<CONNECTION_NAME>`) + `psycopg` |
| **Image Uploads** | Local `UPLOAD_DIR=uploads` | **Google Cloud Storage (`GCS_BUCKET`)** native object SDK (`image_storage.py`) — never ephemeral disk |
| **Background Agents** | FastAPI `BackgroundTasks` | `--no-cpu-throttling` on Cloud Run Gen2 so investigations finish after HTTP `201` responses |
| **Secrets** | Local `backend/.env` | **Google Cloud Secret Manager** (`GEMINI_API_KEY`, `JWT_SECRET_KEY`, `DATABASE_URL`) |

> **Why Cloud SQL + GCS instead of SQLite on Cloud Run?**  
> Cloud Run container filesystems are ephemeral, and plain GCS FUSE mounts do not guarantee POSIX SQLite write-locking across concurrent connections or restarts. Native **Cloud SQL PostgreSQL** + **Google Cloud Storage** guarantees full ACID transactions and durable photo storage.

---

## 2. Step-by-Step Google Cloud Console Setup (Confirm Billing First)

1. **Select / Create Project & Billing:**
   - Open [Google Cloud Console](https://console.cloud.google.com/) and select your project (or create e.g. `findora-ai-hackathon`).
   - Open **Billing** -> verify an active billing account or GCP Free Trial credits are linked to that project.
2. **Expected Monthly Cost Estimate (Check Before Creating Resources):**
   - **Cloud Run (`--no-cpu-throttling`, `--min-instances=0`, `--max-instances=2`, 1 vCPU / 1 GiB):** ~\$0 when idle / scales to zero; paid only for active container-seconds (~often covered by monthly Cloud Run free tier or GCP credits). Setting `--min-instances=1` keeps one warm instance at ~\$15–\$30/month if billing credits are exhausted.
   - **Cloud SQL PostgreSQL (`db-f1-micro` Shared Core):** ~\$7–\$10/month while running (covered by GCP Free Trial credits if active; delete/stop instance after hackathon judging if not using credits).
   - **Google Cloud Storage Bucket:** ~\$0.02/GB/month (effectively < \$0.10 for demo images).
   - **Artifact Registry / Cloud Build / Secret Manager:** Free tier covers typical hackathon image builds and < 6 secret versions.
3. **Open Google Cloud Shell:**
   - Click the **Activate Cloud Shell (`>_`)** icon in the top-right toolbar of Google Cloud Console.

---

## 3. Cloud Shell Deployment Commands (Run After Confirming Billing)

```bash
# 1. Configure variables (adjust REGION / PROJECT_ID if desired)
export PROJECT_ID=$(gcloud config get-value project)
export REGION="us-central1"
export DB_INSTANCE="findora-pg"
export DB_NAME="findora"
export DB_USER="findora_app"
export GCS_BUCKET="${PROJECT_ID}-findora-uploads"

# 2. Enable required Google Cloud APIs
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  sqladmin.googleapis.com \
  secretmanager.googleapis.com \
  storage.googleapis.com \
  artifactregistry.googleapis.com

# 3. Create Artifact Registry Docker repository
gcloud artifacts repositories create findora-repo \
  --repository-format=docker \
  --location="${REGION}" \
  --description="Findora AI container images" || true

# 4. Clone public GitHub repository (if not already in Cloud Shell)
git clone https://github.com/VemireddyBhavana/findora-AI.git
cd findora-AI

# 5. Create private GCS bucket for persistent uploaded item photos
gcloud storage buckets create "gs://${GCS_BUCKET}" --location="${REGION}" --uniform-bucket-level-access

# 6. Create Cloud SQL PostgreSQL instance (micro shared-core) + database + user
# IMPORTANT: Choose a strong password and store it cleanly
read -s -p "Enter strong PostgreSQL password for ${DB_USER}: " DB_PASS; echo
gcloud sql instances create "${DB_INSTANCE}" \
  --database-version=POSTGRES_16 \
  --tier=db-f1-micro \
  --region="${REGION}" \
  --storage-size=10GB

gcloud sql databases create "${DB_NAME}" --instance="${DB_INSTANCE}"
gcloud sql users create "${DB_USER}" --instance="${DB_INSTANCE}" --password="${DB_PASS}"

export CLOUDSQL_CONN="${PROJECT_ID}:${REGION}:${DB_INSTANCE}"
export DB_URL="postgresql+psycopg://${DB_USER}:${DB_PASS}@/${DB_NAME}?host=/cloudsql/${CLOUDSQL_CONN}"

# 7. Store secrets securely in Secret Manager (never printed or committed)
read -s -p "Paste your GEMINI_API_KEY: " GEMINI_KEY; echo
export JWT_SECRET=$(python3 -c "import secrets; print(secrets.token_urlsafe(48))")

printf "%s" "${GEMINI_KEY}" | gcloud secrets create findora-gemini-key --data-file=- 2>/dev/null || \
  printf "%s" "${GEMINI_KEY}" | gcloud secrets versions add findora-gemini-key --data-file=-

printf "%s" "${JWT_SECRET}" | gcloud secrets create findora-jwt-secret --data-file=- 2>/dev/null || \
  printf "%s" "${JWT_SECRET}" | gcloud secrets versions add findora-jwt-secret --data-file=-

printf "%s" "${DB_URL}" | gcloud secrets create findora-db-url --data-file=- 2>/dev/null || \
  printf "%s" "${DB_URL}" | gcloud secrets versions add findora-db-url --data-file=-

# Grant Cloud Run default compute service account access to secrets, GCS, and Cloud SQL
export PROJECT_NUM=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
export RUN_SA="${PROJECT_NUM}-compute@developer.gserviceaccount.com"
for SEC in findora-gemini-key findora-jwt-secret findora-db-url; do
  gcloud secrets add-iam-policy-binding "${SEC}" \
    --member="serviceAccount:${RUN_SA}" \
    --role="roles/secretmanager.secretAccessor"
done
gcloud storage buckets add-iam-policy-binding "gs://${GCS_BUCKET}" \
  --member="serviceAccount:${RUN_SA}" \
  --role="roles/storage.objectAdmin"
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUN_SA}" \
  --role="roles/cloudsql.client"

# 8. Build and push production container image via Cloud Build
export IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/findora-repo/findora-ai:latest"
gcloud builds submit --tag "${IMAGE_URI}" .

# 9. Deploy to Cloud Run Gen2 with --no-cpu-throttling and Cloud SQL Unix socket
gcloud run deploy findora-ai \
  --image "${IMAGE_URI}" \
  --region "${REGION}" \
  --platform managed \
  --execution-environment gen2 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --cpu 1 \
  --no-cpu-throttling \
  --min-instances 0 \
  --max-instances 2 \
  --timeout 300 \
  --add-cloudsql-instances "${CLOUDSQL_CONN}" \
  --set-env-vars "GEMINI_MODEL=gemini-3.5-flash-lite,SERVE_FRONTEND=true,STATIC_DIR=/app/static,GCS_BUCKET=${GCS_BUCKET},COOKIE_SECURE=true,COOKIE_SAMESITE=lax" \
  --set-secrets "GEMINI_API_KEY=findora-gemini-key:latest,JWT_SECRET_KEY=findora-jwt-secret:latest,DATABASE_URL=findora-db-url:latest"

# 10. Lock FRONTEND_URL CORS origin to the assigned HTTPS Cloud Run URL
export CLOUD_RUN_URL=$(gcloud run services describe findora-ai --region "${REGION}" --format="value(status.url)")
gcloud run services update findora-ai --region "${REGION}" --update-env-vars "FRONTEND_URL=${CLOUD_RUN_URL}"
echo "DEPLOYED CLOUD RUN URL: ${CLOUD_RUN_URL}"
```

---

## 4. Post-Deployment Verification Checks

1. Verify `GET ${CLOUD_RUN_URL}/api/health` -> `200 {"status": "healthy", "service": "Findora AI", "database": "connected"}`.
2. Verify `GET ${CLOUD_RUN_URL}/api/ai/status` -> `200 {"configured": true, "operational": true, ...}`.
3. Register two users, upload real images to `/api/reports/lost` and `/api/reports/found`, and confirm images serve cleanly from `/api/uploads/{filename}` (backed by `gs://${GCS_BUCKET}`) and survive `gcloud run services update` / new container revisions cleanly!
