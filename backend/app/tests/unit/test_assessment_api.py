from __future__ import annotations

import asyncio

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.main import app


def test_mcq_assessment_hides_answers_grades_and_requires_feedback_before_retake(monkeypatch):
    database = AsyncMongoMockClient()["assessment_api"]
    skill_id = ObjectId()

    async def seed():
        await database.student_profiles.insert_one(
            {
                "user_id": "student-1",
                "verified_skills": [],
                "data_version": 1,
            }
        )
        for index in range(10):
            await database.question_bank.insert_one(
                {
                    "skill_id": skill_id,
                    "type": "mcq",
                    "difficulty": 2,
                    "stem": f"Question {index}",
                    "options": ["Correct", "Wrong A", "Wrong B", "Wrong C"],
                    "correct_index": 0,
                    "status": "approved",
                    "topic": "basics",
                }
            )

    asyncio.run(seed())
    monkeypatch.setattr(settings, "RETAKE_COOLDOWN_MIN", 0)

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    app.dependency_overrides.update({get_db: fake_db, get_current_user: fake_user})
    try:
        client = TestClient(app)
        started = client.post("/api/v1/assessments/start", json={"skill_id": str(skill_id)})
        assert started.status_code == 201, started.text
        payload = started.json()
        assert len(payload["questions"]) == 10
        assert "correct_index" not in payload["questions"][0]

        submitted = client.post(f"/api/v1/assessments/{payload['id']}/submit", json={"answers": []})
        assert submitted.status_code == 200, submitted.text
        assert submitted.json()["status"] == "graded"
        assert submitted.json()["score"] == 0

        blocked = client.post("/api/v1/assessments/start", json={"skill_id": str(skill_id)})
        assert blocked.status_code == 409
        result = client.get(f"/api/v1/assessments/{payload['id']}/result")
        assert result.status_code == 200
        assert result.json()["feedback"]["weak_topics"] == ["basics"]

        restarted = client.post("/api/v1/assessments/start", json={"skill_id": str(skill_id)})
        assert restarted.status_code == 201, restarted.text
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)


def test_admin_question_bank_create_then_approve():
    database = AsyncMongoMockClient()["admin_question_bank"]
    skill_id = ObjectId()

    async def seed():
        await database.skills.insert_one({"_id": skill_id, "name": "Python", "is_active": True})

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "admin-1", "role": "admin"}

    app.dependency_overrides.update({get_db: fake_db, get_current_user: fake_user})
    try:
        client = TestClient(app)
        created = client.post(
            "/api/v1/admin/questions",
            json={
                "skill_id": str(skill_id),
                "type": "mcq",
                "difficulty": 2,
                "stem": "Which Python type stores ordered values?",
                "options": ["list", "socket", "cursor", "thread"],
                "correct_index": 0,
                "topic": "collections",
            },
        )
        assert created.status_code == 201, created.text
        assert created.json()["status"] == "draft"

        approved = client.post(f"/api/v1/admin/questions/{created.json()['id']}/approve")
        assert approved.status_code == 200, approved.text
        assert approved.json()["status"] == "approved"
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
