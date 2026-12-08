"""Phase 1 backend foundation smoke tests."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_endpoint():
    """Verify root endpoint returns expected API metadata."""
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {
        "message": "Welcome to Findora AI API",
        "version": "1.0.0",
    }


def test_health_endpoint():
    """Verify health endpoint confirms database connectivity."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data == {
        "status": "healthy",
        "service": "Findora AI",
        "database": "connected",
    }


def test_ai_status_endpoint_does_not_leak_key():
    """Verify AI status endpoint reports configuration state safely."""
    response = client.get("/api/ai/status")
    assert response.status_code == 200
    data = response.json()
    assert "configured" in data
    assert "operational" in data
    assert "status" in data
    assert "api_key" not in data
