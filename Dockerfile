# Unified single-service production Dockerfile for Railway (serves React SPA + FastAPI API same-origin)
FROM node:22-alpine AS frontend-builder

WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
ENV VITE_API_BASE_URL=""
RUN npm run build


FROM python:3.12-slim

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app
COPY --from=frontend-builder /frontend/dist ./static

RUN mkdir -p /app/data/uploads

ENV PYTHONUNBUFFERED=1
ENV SERVE_FRONTEND=true
ENV STATIC_DIR=/app/static
ENV DATABASE_URL=sqlite:////app/data/findora.db
ENV UPLOAD_DIR=/app/data/uploads
ENV COOKIE_SECURE=true
ENV COOKIE_SAMESITE=lax

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
