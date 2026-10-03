from __future__ import annotations

import asyncio

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.main import app


def test_counselor_notes_and_flags_are_limited_to_assigned_student():
    database = AsyncMongoMockClient()["counselor_api"]
    student_id = ObjectId()
    report_id = ObjectId()

    async def seed():
        await database.users.insert_one(
            {
                "_id": student_id,
                "role": "student",
                "is_active": True,
                "full_name": "Jamie Student",
                "department": "Computer Science",
            }
        )
        await database.counselor_assignments.insert_one(
            {
                "counselor_id": "counselor-1",
                "scope": "student",
                "student_id": str(student_id),
                "active": True,
            }
        )
        await database.reports.insert_one(
            {
                "_id": report_id,
                "created_by": "counselor-1",
                "status": "completed",
                "content": b"student_id,name\n1,Jamie\n",
                "content_type": "text/csv",
                "filename": "progress.csv",
                "row_count": 1,
            }
        )

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "counselor-1", "role": "counselor"}

    app.dependency_overrides.update({get_db: fake_db, get_current_user: fake_user})
    try:
        client = TestClient(app)
        path = f"/api/v1/counselor/students/{student_id}"
        note = client.post(
            f"{path}/notes", json={"body": "Discuss study plan", "visibility": "counselor_only"}
        )
        assert note.status_code == 200, note.text
        assert note.json()["visibility"] == "counselor_only"

        flag = client.post(f"{path}/flags", json={"type": "stale_profile", "severity": "low"})
        assert flag.status_code == 200, flag.text
        assert flag.json()["student_id"] == str(student_id)

        report_status = client.get(f"/api/v1/counselor/reports/{report_id}/status")
        assert report_status.json()["status"] == "completed"
        report = client.get(f"/api/v1/counselor/reports/{report_id}/download")
        assert report.status_code == 200
        assert report.content.startswith(b"student_id,name")

        async def other_counselor():
            return {"id": "counselor-2", "role": "counselor"}

        app.dependency_overrides[get_current_user] = other_counselor
        denied = client.get(f"{path}/overview")
        assert denied.status_code == 403
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
