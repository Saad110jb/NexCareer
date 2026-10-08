"""
Phase 11: Super Admin AI ops tests.

Tests cover:
- Model listing and retraining endpoint
- Rollback endpoint
- Training schedule management
- Scraper schedule and run-now endpoints
- Source toggle
- System health endpoint
- Audit log endpoint
- Feature flags (get/put)
- Audit service logging
"""
from __future__ import annotations

import asyncio
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db, get_redis
from app.main import app
from app.services import audit_service


def superadmin_user():
    return {"id": "superadmin-1", "role": "super_admin"}


def _make_db():
    return AsyncMongoMockClient()["superadmin_test"]


def _client_overrides(db, user_fn=superadmin_user, redis=None):
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = user_fn
    app.dependency_overrides[get_redis] = lambda: redis
    return TestClient(app)


def _cleanup():
    for key in (get_db, get_current_user, get_redis):
        app.dependency_overrides.pop(key, None)


# ── Audit service unit tests ──────────────────────────────────────────────────

def test_audit_service_inserts_record():
    db = _make_db()

    async def run():
        await audit_service.log(
            db,
            actor_id="user-1",
            role="admin",
            action="test.action",
            resource_type="test",
            resource_id="res-1",
            before={"x": 1},
            after={"x": 2},
        )
        count = await db.audit_logs.count_documents({"action": "test.action"})
        assert count == 1

    asyncio.run(run())


def test_audit_service_does_not_raise_on_db_error():
    """Audit failures must never propagate."""
    class BrokenDB:
        class audit_logs:
            @staticmethod
            async def insert_one(_doc):
                raise RuntimeError("DB down")

    async def run():
        # Should not raise
        await audit_service.log(BrokenDB(), "u1", "student", "something", "resource")

    asyncio.run(run())


# ── Model management endpoints ────────────────────────────────────────────────

def test_list_models_returns_empty_when_none(monkeypatch):
    async def mock_get(*args, **kwargs):
        raise httpx.ConnectError("Mock AI Engine offline")
    monkeypatch.setattr("httpx.AsyncClient.get", mock_get)

    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.get("/api/v1/superadmin/models")
        assert resp.status_code == 200
        assert resp.json()["total"] == 0
    finally:
        _cleanup()


def test_retrain_model_returns_202_with_run_id():
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.post("/api/v1/superadmin/models/career_xgb/retrain")
        assert resp.status_code == 202
        data = resp.json()
        assert "training_run_id" in data
        assert data["status"] == "queued"
    finally:
        _cleanup()


def test_retrain_unknown_model_returns_422():
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.post("/api/v1/superadmin/models/unknown_model/retrain")
        assert resp.status_code == 422
    finally:
        _cleanup()


def test_get_training_run_returns_404_for_missing():
    db = _make_db()
    client = _client_overrides(db)
    try:
        fake_id = "6" * 24
        resp = client.get(f"/api/v1/superadmin/training-runs/{fake_id}")
        assert resp.status_code == 404
    finally:
        _cleanup()


def test_get_training_run_returns_run():
    db = _make_db()

    async def seed():
        run_id = (await db.training_runs.insert_one({
            "model_name": "career_xgb",
            "status": "completed",
            "progress_pct": 100,
            "started_at": datetime.now(UTC),
        })).inserted_id
        return str(run_id)

    run_id = asyncio.run(seed())
    client = _client_overrides(db)
    try:
        resp = client.get(f"/api/v1/superadmin/training-runs/{run_id}")
        assert resp.status_code == 200
        assert resp.json()["model_name"] == "career_xgb"
    finally:
        _cleanup()


def test_rollback_unknown_version_returns_404():
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.post("/api/v1/superadmin/models/career_xgb/rollback/v99")
        assert resp.status_code == 404
    finally:
        _cleanup()


def test_training_schedules_roundtrip():
    db = _make_db()
    client = _client_overrides(db)
    try:
        put_resp = client.put(
            "/api/v1/superadmin/training-schedules/career_xgb",
            json={"cron": "0 2 * * 0", "enabled": True},
        )
        assert put_resp.status_code == 200

        get_resp = client.get("/api/v1/superadmin/training-schedules")
        assert get_resp.status_code == 200
        items = get_resp.json()["items"]
        assert any(item["model_name"] == "career_xgb" for item in items)
    finally:
        _cleanup()


# ── Scraper routes ────────────────────────────────────────────────────────────

def test_scraper_schedules_create_and_list():
    db = _make_db()
    client = _client_overrides(db)
    try:
        put = client.put(
            "/api/v1/superadmin/scraper/schedules/rozee",
            json={"cron": "0 */6 * * *", "enabled": True},
        )
        assert put.status_code == 200

        get = client.get("/api/v1/superadmin/scraper/schedules")
        assert get.status_code == 200
        items = get.json()["items"]
        assert any(item["source"] == "rozee" for item in items)
    finally:
        _cleanup()


def test_scraper_run_now_creates_queued_run(monkeypatch):
    import app.workers.tasks.scrape as scrape_tasks

    monkeypatch.setattr(scrape_tasks.run_scraper_source, "delay", lambda *args, **kwargs: None)
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.post(
            "/api/v1/superadmin/scraper/run",
            json={"source": "rozee"},
        )
        assert resp.status_code == 202
        assert "scrape_run_id" in resp.json()
    finally:
        _cleanup()


def test_scraper_run_now_rejects_duplicate_in_progress():
    db = _make_db()

    async def seed():
        await db.scrape_runs.insert_one({"source": "rozee", "status": "running"})

    asyncio.run(seed())
    client = _client_overrides(db)
    try:
        resp = client.post("/api/v1/superadmin/scraper/run", json={"source": "rozee"})
        assert resp.status_code == 409
    finally:
        _cleanup()


def test_scraper_source_toggle():
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.post(
            "/api/v1/superadmin/scraper/sources/rozee/toggle",
            json={"enabled": False},
        )
        assert resp.status_code == 200
        assert resp.json()["enabled"] is False
    finally:
        _cleanup()


# ── System routes ────────────────────────────────────────────────────────────

def test_system_health_returns_components():
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.get("/api/v1/superadmin/system/health")
        assert resp.status_code == 200
        data = resp.json()
        assert "overall" in data
        assert "components" in data
    finally:
        _cleanup()


def test_audit_logs_list_is_paginated():
    db = _make_db()

    async def seed():
        for i in range(5):
            await db.audit_logs.insert_one({
                "actor_id": "user-1",
                "role": "admin",
                "action": f"action.{i}",
                "resource_type": "resource",
                "resource_id": str(i),
                "created_at": datetime.now(UTC),
            })

    asyncio.run(seed())
    client = _client_overrides(db)
    try:
        resp = client.get("/api/v1/superadmin/audit-logs?page=1&page_size=2")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 5
        assert len(data["items"]) == 2
    finally:
        _cleanup()


def test_feature_flags_roundtrip():
    db = _make_db()
    client = _client_overrides(db)
    try:
        # Set a flag
        put = client.put(
            "/api/v1/superadmin/settings",
            json={"SCRAPER_LINKEDIN_ENABLED": False, "SCRAPER_ROZEE_ENABLED": True},
        )
        assert put.status_code == 200

        # Read it back
        get = client.get("/api/v1/superadmin/settings")
        assert get.status_code == 200
        flags = get.json()["flags"]
        assert flags["SCRAPER_LINKEDIN_ENABLED"] is False
        assert flags["SCRAPER_ROZEE_ENABLED"] is True
    finally:
        _cleanup()


def test_feature_flags_rejects_unknown_flag():
    db = _make_db()
    client = _client_overrides(db)
    try:
        resp = client.put(
            "/api/v1/superadmin/settings",
            json={"UNKNOWN_FLAG": True},
        )
        assert resp.status_code == 422
    finally:
        _cleanup()


# ── RBAC: non-superadmin cannot access superadmin routes ─────────────────────

def test_admin_cannot_access_superadmin_models():
    db = _make_db()

    async def admin_user():
        return {"id": "admin-1", "role": "admin"}

    client = _client_overrides(db, user_fn=admin_user)
    try:
        resp = client.get("/api/v1/superadmin/models")
        assert resp.status_code == 403
    finally:
        _cleanup()
