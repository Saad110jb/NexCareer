from __future__ import annotations

import asyncio
from types import SimpleNamespace

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.api.v1 import profiles as profile_api
from app.core.deps import get_ai_client, get_current_user, get_db
from app.main import app


def _install_overrides(database, ai=None):
    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student", "email": "student@nu.edu.pk"}

    async def fake_ai():
        return ai

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    app.dependency_overrides[get_ai_client] = fake_ai


def _clear_overrides():
    app.dependency_overrides.pop(get_db, None)
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_ai_client, None)


def test_profile_save_and_prediction_guard_at_sixty_percent():
    database = AsyncMongoMockClient()["student_api"]
    _install_overrides(database)
    client = TestClient(app)
    try:
        initial = client.get("/api/v1/profile/me")
        assert initial.status_code == 200
        assert initial.json()["profile_completeness"] == 0

        incomplete = client.post("/api/v1/predictions/run")
        assert incomplete.status_code == 409
        assert incomplete.json()["error"]["code"] == "PROFILE_INCOMPLETE"

        saved = client.put(
            "/api/v1/profile/me",
            json={
                "cgpa": 3.4,
                "current_semester": 6,
                "completed_courses": [
                    {
                        "course_code": "CS-101",
                        "course_title": "Programming I",
                        "grade": "A",
                        "grade_points": 4.0,
                        "semester": 1,
                        "credit_hours": 3,
                        "skill_ids": [],
                    }
                ],
                "interests_text": "",
                "career_goals_text": "",
            },
        )
        assert saved.status_code == 200, saved.text
        assert saved.json()["profile_completeness"] == 60
        assert saved.json()["data_version"] == 2
    finally:
        _clear_overrides()


def test_prediction_is_cached_by_profile_data_version():
    database = AsyncMongoMockClient()["prediction_cache"]
    domain_id = ObjectId("507f1f77bcf86cd799439011")
    asyncio.run(
        database["domains"].insert_one(
            {"_id": domain_id, "name": "Software", "slug": "software", "is_active": True}
        )
    )

    class FakeAI:
        calls = 0

        async def prediction(self, profile, cached=None):
            self.calls += 1
            return {
                "model_version": "v1",
                "top_paths": [
                    {"career_id": "software_engineer", "probability": 0.6, "calibrated_confidence": 0.6, "shap_top_features": []},
                    {"career_id": "data_scientist", "probability": 0.3, "calibrated_confidence": 0.3, "shap_top_features": []},
                    {"career_id": "product_manager", "probability": 0.1, "calibrated_confidence": 0.1, "shap_top_features": []},
                ],
                "data_quality_flag": "based_on_limited_data",
            }

    ai = FakeAI()
    _install_overrides(database, ai)
    client = TestClient(app)
    try:
        saved = client.put(
            "/api/v1/profile/me",
            json={
                "cgpa": 3.4,
                "current_semester": 6,
                "completed_courses": [
                    {"course_code": "CS-201", "course_title": "Data Structures", "grade": "A", "grade_points": 4, "semester": 3, "credit_hours": 3, "skill_ids": []}
                ],
                    "interest_tags": [{"domain_id": str(domain_id), "tag": "Software", "confidence": 0.8, "source": "manual"}],
                "career_goals_text": "Software engineering",
            },
        )
        assert saved.status_code == 200, saved.text
        first = client.post("/api/v1/predictions/run")
        second = client.post("/api/v1/predictions/run")
        assert first.status_code == 200, first.text
        assert first.json()["top_paths"][0]["career_id"] == "software_engineer"
        assert second.json()["id"] == first.json()["id"]
        assert ai.calls == 1
    finally:
        _clear_overrides()


def test_interest_extraction_receives_taxonomy_and_confirmation_is_persisted():
    database = AsyncMongoMockClient()["student_interests"]
    domain_id = ObjectId()
    asyncio.run(
        database["domains"].insert_one(
            {"_id": domain_id, "name": "Data", "slug": "data", "tags": ["Machine Learning"], "is_active": True}
        )
    )

    class FakeAI:
        payload = None

        async def interests(self, text, taxonomy):
            self.payload = {"text": text, "taxonomy": taxonomy}
            return {"suggested_tags": [{"domain": "Data", "domain_id": str(domain_id), "tag": "Machine Learning", "confidence": 0.9}], "needs_more_detail": False}

    ai = FakeAI()
    _install_overrides(database, ai)
    client = TestClient(app)
    try:
        extracted = client.post("/api/v1/interests/extract", json={"text": "I like machine learning and data science"})
        assert extracted.status_code == 200
        assert ai.payload["taxonomy"][0]["tag"] == "Machine Learning"

        confirmed = client.put(
            "/api/v1/interests/me",
            json={
                "interests_text": "I like machine learning and data science",
                "interest_tags": [{"domain_id": str(domain_id), "tag": "Machine Learning", "confidence": 0.9, "source": "manual"}],
            },
        )
        assert confirmed.status_code == 200, confirmed.text
        assert confirmed.json()["interest_tags"][0]["tag"] == "Machine Learning"
        assert confirmed.json()["data_version"] == 2
    finally:
        _clear_overrides()


def test_transcript_upload_validates_pdf_and_creates_owned_gridfs_task(monkeypatch):
    database = AsyncMongoMockClient()["transcript_upload"]
    queued = []

    class FakeGridFSBucket:
        async def upload_from_stream(self, filename, content, metadata):
            file_id = ObjectId()
            await database["fs.files"].insert_one(
                {"_id": file_id, "filename": filename, "metadata": metadata}
            )
            return file_id

    monkeypatch.setattr(profile_api, "gridfs_bucket", lambda _db: FakeGridFSBucket())
    monkeypatch.setattr(
        profile_api,
        "parse_student_transcript",
        SimpleNamespace(apply_async=lambda **kwargs: queued.append(kwargs)),
    )
    _install_overrides(database)
    client = TestClient(app)
    try:
        valid = client.post(
            "/api/v1/profile/me/transcript",
            files={"file": ("transcript.pdf", b"%PDF-1.7\ndata", "application/pdf")},
        )
        assert valid.status_code == 202, valid.text
        assert queued[0]["args"][0] == valid.json()["task_id"]
        assert queued[0]["args"][1] == "student-1"

        invalid = client.post(
            "/api/v1/profile/me/transcript",
            files={"file": ("transcript.pdf", b"not pdf", "application/pdf")},
        )
        assert invalid.status_code == 400
    finally:
        _clear_overrides()
