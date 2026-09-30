"""AI engine Phase 1 tests — healthz endpoint."""
from fastapi.testclient import TestClient

from engine.main import app

client = TestClient(app)


def test_healthz():
    resp = client.get("/healthz")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "ai-engine"
