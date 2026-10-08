from __future__ import annotations

import asyncio
from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.main import app


def test_student_enrollment_and_drop_flow():
    database = AsyncMongoMockClient()["enrollment_test"]
    student_id = str(ObjectId())
    course_id = ObjectId()

    asyncio.run(
        database["courses"].insert_one({
            "_id": course_id,
            "code": "CS-501",
            "title": "Full-Stack Web Development",
            "credit_hours": 3,
            "department": "Computer Science",
            "status": "offered",
            "seats_total": 50,
            "seats_taken": 10,
            "deleted_at": None,
        })
    )

    async def fake_db():
        return database

    async def fake_student():
        return {
            "id": student_id,
            "email": "student@nu.edu.pk",
            "full_name": "Test Student",
            "role": "student",
            "department": "Computer Science",
            "batch": "2022",
        }

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_student
    client = TestClient(app)

    try:
        # 1. Enroll
        res = client.post(f"/api/v1/enrollments/{course_id}/enroll")
        assert res.status_code == 201, res.text
        assert res.json()["success"] is True
        assert res.json()["seats_taken"] == 11

        # 2. Cannot double-enroll
        dup = client.post(f"/api/v1/enrollments/{course_id}/enroll")
        assert dup.status_code == 422

        # 3. View my enrollments
        my = client.get("/api/v1/enrollments/my")
        assert my.status_code == 200
        assert my.json()["total"] == 1
        assert my.json()["items"][0]["course_code"] == "CS-501"

        # 4. Drop
        drop = client.post(f"/api/v1/enrollments/{course_id}/drop")
        assert drop.status_code == 200
        assert drop.json()["success"] is True
        assert drop.json()["seats_taken"] == 10

        # 5. Empty after drop
        my2 = client.get("/api/v1/enrollments/my")
        assert my2.json()["total"] == 0

    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
