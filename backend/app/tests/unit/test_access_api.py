from __future__ import annotations

import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.main import app


def _client_for(database, role="super_admin"):
    async def fake_db():
        return database

    async def fake_user():
        return {"id": "admin-id", "role": role, "email": "admin@nu.edu.pk"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    return TestClient(app)


def _clear_overrides():
    app.dependency_overrides.pop(get_db, None)
    app.dependency_overrides.pop(get_current_user, None)


def test_admin_can_authorize_user_and_student_cannot():
    database = AsyncMongoMockClient()["access_test"]
    client = _client_for(database)
    try:
        response = client.post(
            "/api/v1/access/authorized",
            json={"email": "student@nu.edu.pk", "role": "student", "batch": "26F"},
        )
        assert response.status_code == 201
        assert response.json()["status"] == "authorized"

        app.dependency_overrides[get_current_user] = lambda: {
            "id": "student-id",
            "role": "student",
        }
        forbidden = client.post(
            "/api/v1/access/authorized",
            json={"email": "other@nu.edu.pk", "role": "student"},
        )
        assert forbidden.status_code == 403
    finally:
        _clear_overrides()


def test_admin_approval_authorizes_pending_signup():
    database = AsyncMongoMockClient()["request_test"]
    signup = asyncio.run(
        database["signup_requests"].insert_one(
            {
                "email": "pending@nu.edu.pk",
                "full_name": "Pending User",
                "roll_no": "26F-2001",
                "requested_role": "student",
                "status": "pending",
            }
        )
    )
    client = _client_for(database)
    try:
        response = client.post(f"/api/v1/access/requests/{signup.inserted_id}/approve", json={})
        assert response.status_code == 200
        assert response.json()["status"] == "approved"
    finally:
        _clear_overrides()

    # Async mock write is awaited by the endpoint before its response.
    authorized = asyncio.run(database["authorized_users"].find_one({"email": "pending@nu.edu.pk"}))
    assert authorized["status"] == "authorized"


def test_admin_can_assign_counselor_to_student():
    database = AsyncMongoMockClient()["assignment_test"]
    counselor = asyncio.run(
        database["users"].insert_one({"role": "counselor", "is_active": True})
    )
    student = asyncio.run(database["users"].insert_one({"role": "student", "is_active": True}))
    client = _client_for(database)
    try:
        response = client.post(
            "/api/v1/admin/counselor-assignments",
            json={
                "counselor_id": str(counselor.inserted_id),
                "scope": "student",
                "student_id": str(student.inserted_id),
            },
        )
        assert response.status_code == 201, response.text
        assert response.json()["scope"] == "student"
        assert response.json()["active"] is True
    finally:
        _clear_overrides()


def test_head_admin_cannot_revoke_or_delete_own_account():
    database = AsyncMongoMockClient()["self_revoke_test"]
    asyncio.run(
        database["authorized_users"].insert_one(
            {"email": "head@nu.edu.pk", "role": "admin", "status": "authorized"}
        )
    )
    asyncio.run(
        database["users"].insert_one(
            {"email": "head@nu.edu.pk", "role": "admin", "is_head_admin": True, "is_active": True}
        )
    )

    async def fake_db():
        return database

    async def fake_head_admin():
        return {
            "id": "head-id",
            "role": "admin",
            "is_head_admin": True,
            "email": "head@nu.edu.pk",
        }

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_head_admin
    client = TestClient(app)
    try:
        r_revoke = client.delete("/api/v1/access/authorized/head@nu.edu.pk")
        assert r_revoke.status_code == 403

        r_delete = client.delete("/api/v1/access/authorized/head@nu.edu.pk/permanent")
        assert r_delete.status_code == 403

        r_update = client.put(
            "/api/v1/access/authorized/head@nu.edu.pk",
            json={"status": "revoked"},
        )
        assert r_update.status_code == 403
    finally:
        _clear_overrides()

