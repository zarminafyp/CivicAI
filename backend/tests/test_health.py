"""Phase 1 tests verifying FastAPI startup, health check, and error handling."""

from fastapi.testclient import TestClient


def test_root_endpoint(client: TestClient) -> None:
    """Verify the root endpoint returns API welcome metadata."""
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert "message" in body
    assert body["docs_url"] == "/docs"
    assert body["health_url"] == "/api/v1/health"


def test_health_check_endpoint(client: TestClient) -> None:
    """Verify the v1 health endpoint returns structured application status."""
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["version"] == "0.1.0"
    assert body["database"] in {"connected", "unavailable"}


def test_not_found_returns_standard_error_format(client: TestClient) -> None:
    """Verify centralized exception handling formats 404 errors consistently."""
    response = client.get("/api/v1/non-existent-route")
    assert response.status_code == 404
    body = response.json()
    assert body["success"] is False
    assert body["error"]["code"] == "HTTP_ERROR"
    assert "message" in body["error"]
