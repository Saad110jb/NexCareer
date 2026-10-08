from __future__ import annotations

import asyncio
from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.main import app


def test_counselor_notes_and_meetings_flow():
    database = AsyncMongoMockClient()["counselor_collaboration_test"]
    counselor_id = str(ObjectId())
    student_id = str(ObjectId())

    student_oid = ObjectId(student_id)
    counselor_oid = ObjectId(counselor_id)

    async def seed():
        await database["users"].insert_one({
            "_id": student_oid,
            "email": "student@nu.edu.pk",
            "full_name": "Test Student",
            "role": "student",
            "is_active": True,
        })
        await database["users"].insert_one({
            "_id": counselor_oid,
            "email": "counselor@nu.edu.pk",
            "full_name": "Senior Academic Counselor",
            "role": "counselor",
            "is_active": True,
        })
        await database["counselor_assignments"].insert_one({
            "counselor_id": counselor_id,
            "student_id": student_id,
            "scope": "student",
            "active": True,
        })

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_counselor():
        return {
            "id": counselor_id,
            "email": "counselor@nu.edu.pk",
            "full_name": "Senior Academic Counselor",
            "role": "counselor",
        }

    async def fake_student():
        return {
            "id": student_id,
            "email": "student@nu.edu.pk",
            "full_name": "Test Student",
            "role": "student",
        }

    client = TestClient(app)

    try:
        # Counselor Context
        app.dependency_overrides[get_db] = fake_db
        app.dependency_overrides[get_current_user] = fake_counselor

        # 1. Create a note with action items
        note_res = client.post(
            f"/api/v1/counselor/students/{student_id}/notes",
            json={
                "body": "Student must complete Python assessment and enroll in CS-501.",
                "visibility": "shared",
                "tags": ["career_guidance", "at_risk"],
                "action_items": [
                    {"id": "act-1", "task": "Retake Python MCQ Assessment", "priority": "high", "completed": False},
                    {"id": "act-2", "task": "Enroll in CS-501 Full-Stack", "priority": "medium", "completed": False},
                ],
            },
        )
        assert note_res.status_code in (200, 201), note_res.text
        note_data = note_res.json()
        assert (note_data.get("body") or note_data.get("content")) == "Student must complete Python assessment and enroll in CS-501."
        assert len(note_data["action_items"]) == 2

        # 2. Schedule a meeting
        meeting_res = client.post(
            "/api/v1/counselor/meetings",
            json={
                "student_id": student_id,
                "title": "Semester 8 Electives Review",
                "scheduled_at": "2026-10-15T14:00:00",
                "duration_min": 30,
                "meeting_type": "in_person",
                "location_or_url": "Office 304",
                "agenda": "Review career alignment and graduation requirements.",
            },
        )
        assert meeting_res.status_code == 201, meeting_res.text
        meeting_data = meeting_res.json()
        assert meeting_data["title"] == "Semester 8 Electives Review"
        assert meeting_data["status"] == "scheduled"

        # 3. List counselor meetings
        meetings_list = client.get("/api/v1/counselor/meetings")
        assert meetings_list.status_code == 200
        assert len(meetings_list.json()["items"]) == 1

        # Student Context
        app.dependency_overrides[get_current_user] = fake_student

        # 4. Student views counseling overview (notes, action items, meetings)
        student_overview = client.get("/api/v1/student/counseling/overview")
        assert student_overview.status_code == 200, student_overview.text
        overview_data = student_overview.json()
        assert len(overview_data["notes"]) == 1
        assert len(overview_data["action_items"]) == 2
        assert len(overview_data["meetings"]) == 1

        # 5. Student marks action item as completed
        toggle_res = client.post(
            "/api/v1/student/counseling/toggle-action",
            json={
                "note_id": note_data["id"],
                "action_item_id": "act-1",
                "completed": True,
            },
        )
        assert toggle_res.status_code == 200, toggle_res.text
        assert toggle_res.json()["completed"] is True

        # 6. Student requests a meeting
        req_meeting = client.post(
            "/api/v1/student/counseling/request-meeting",
            json={
                "title": "Need help with elective selection",
                "preferred_date": "2026-10-20",
                "preferred_time": "11:00",
                "meeting_type": "in_person",
                "agenda": "Discussing Full-Stack vs AI ML courses",
            },
        )
        assert req_meeting.status_code == 201, req_meeting.text
        assert req_meeting.json()["status"] == "requested"

    finally:
        app.dependency_overrides.clear()
