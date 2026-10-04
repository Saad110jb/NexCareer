from __future__ import annotations

import asyncio

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.main import app


def test_admin_can_create_taxonomy_and_catalog_records():
    database = AsyncMongoMockClient()["catalog_api"]

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "admin-id", "role": "super_admin"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    client = TestClient(app)
    try:
        domain_response = client.post(
            "/api/v1/admin/domains",
            json={"name": "Data", "slug": "data", "description": "Data careers"},
        )
        assert domain_response.status_code == 201, domain_response.text
        domain_id = domain_response.json()["id"]

        skill_response = client.post(
            "/api/v1/admin/skills",
            json={
                "name": "Python",
                "slug": "python",
                "aliases": ["py"],
                "domain_id": domain_id,
                "category": "technical",
            },
        )
        assert skill_response.status_code == 201, skill_response.text

        course_response = client.post(
            "/api/v1/admin/courses",
            json={
                "code": "cs-401",
                "title": "Applied Data",
                "seats_total": 30,
                "seats_taken": 8,
                "domain_ids": [domain_id],
                "skill_ids": [skill_response.json()["id"]],
            },
        )
        assert course_response.status_code == 201, course_response.text
        assert course_response.json()["code"] == "CS-401"

        listed = client.get("/api/v1/domains")
        assert listed.status_code == 200
        assert listed.json()["items"][0]["slug"] == "data"
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def test_bulk_course_csv_supports_dry_run_and_insert():
    database = AsyncMongoMockClient()["catalog_bulk"]

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "admin-id", "role": "super_admin"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    client = TestClient(app)
    content = b"code,title,credit_hours,seats_total,seats_taken,status\nCS-410,Data Systems,3,30,8,offered\n"
    try:
        preview = client.post(
            "/api/v1/admin/courses/bulk?dry_run=true",
            files={"file": ("courses.csv", content, "text/csv")},
        )
        assert preview.status_code == 200, preview.text
        assert preview.json()["valid_count"] == 1
        assert asyncio.run(database["courses"].count_documents({})) == 0

        inserted = client.post(
            "/api/v1/admin/courses/bulk?dry_run=false",
            files={"file": ("courses.csv", content, "text/csv")},
        )
        assert inserted.status_code == 200, inserted.text
        assert asyncio.run(database["courses"].count_documents({"code": "CS-410"})) == 1
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
