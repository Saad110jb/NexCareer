from __future__ import annotations

import asyncio

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_ai_client, get_current_user, get_db, get_redis
from app.main import app
from app.services.learning_path_service import (
    calculate_gap,
    filter_eligible_courses,
    merge_overrides,
)


def test_gap_uses_assessment_then_course_and_weighted_priority_coverage():
    career = {
        "required_skills": [
            {"skill_id": "s-assessed", "min_level": 80, "importance": 0.5},
            {"skill_id": "s-course", "min_level": 100, "importance": 0.5},
        ]
    }
    profile = {
        "verified_skills": [{"skill_id": "s-assessed", "score": 70, "source": "assessment"}],
        "completed_courses": [{"grade_points": 4, "skill_ids": ["s-course"]}],
        "self_reported_skills": ["s-course"],
    }
    result = calculate_gap(career, profile, {"s-assessed": 0.5, "s-course": 1.0})
    by_skill = {item["skill_id"]: item for item in result["required"]}
    assert by_skill["s-assessed"]["student_level"] == 70
    assert by_skill["s-assessed"]["priority"] == 2.5
    assert by_skill["s-course"]["student_level"] == 60
    assert by_skill["s-course"]["evidence"] == "course"
    assert result["coverage_pct"] == 100 * 65 / 90
    assert result["confidence_note"] == "assessment_based"


def test_course_eligibility_and_orphaned_counselor_override():
    courses = [
        {
            "_id": "eligible",
            "status": "offered",
            "prerequisites": ["CS-101"],
            "semester_offered": [6],
        },
        {"_id": "missing-prereq", "status": "offered", "prerequisites": ["CS-201"]},
        {"_id": "seats-full", "status": "seats_full"},
    ]
    profile = {"current_semester": 6, "completed_courses": [{"course_code": "cs-101"}]}
    assert [item["_id"] for item in filter_eligible_courses(courses, profile)] == ["eligible"]

    visible, orphaned = merge_overrides(
        [],
        [
            {
                "item_ref": "gone-course",
                "action": "modify",
                "status": "active",
                "note": "Keep equivalent",
            }
        ],
    )
    assert visible == []
    assert orphaned[0]["orphaned"] is True


def test_skill_gap_route_persists_owned_report_and_queues_stale_snapshot_scrape():
    database = AsyncMongoMockClient()["gap_route"]
    career_id, skill_id = ObjectId(), ObjectId()

    async def seed():
        await database.careers.insert_one(
            {
                "_id": career_id,
                "title": "Software Engineer",
                "slug": "software-engineer",
                "required_skills": [{"skill_id": skill_id, "min_level": 80, "importance": 1}],
            }
        )
        await database.student_profiles.insert_one(
            {
                "user_id": "student-1",
                "verified_skills": [],
                "completed_courses": [],
                "self_reported_skills": [],
            }
        )

    asyncio.run(seed())

    class FakeAI:
        async def post(self, *_args, **_kwargs):
            return {"required": [], "coverage_pct": 0}

    class FakeRedis:
        queued = []

        async def set(self, *_args, **_kwargs):
            return True

        async def lpush(self, _name, value):
            self.queued.append(value)

    redis = FakeRedis()

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    async def fake_ai():
        return FakeAI()

    async def fake_redis():
        return redis

    app.dependency_overrides.update(
        {
            get_db: fake_db,
            get_current_user: fake_user,
            get_ai_client: fake_ai,
            get_redis: fake_redis,
        }
    )
    try:
        response = TestClient(app).post("/api/v1/skill-gap/run", json={"career_id": str(career_id)})
        assert response.status_code == 200, response.text
        report = response.json()
        assert report["student_id"] == "student-1"
        assert report["required"][0]["skill_id"] == str(skill_id)
        assert report["market_data_stale"] is True
        assert len(redis.queued) == 1
    finally:
        for dependency in (get_db, get_current_user, get_ai_client, get_redis):
            app.dependency_overrides.pop(dependency, None)


def test_external_course_route_uses_valid_cache_before_provider_calls():
    from datetime import UTC, datetime, timedelta

    database = AsyncMongoMockClient()["external_course_cache"]
    skill_id = ObjectId()

    async def seed():
        await database.skills.insert_one({"_id": skill_id, "name": "Python", "is_active": True})
        await database.external_courses.insert_one(
            {
                "provider": "coursera",
                "external_id": "course-1",
                "title": "Applied Python",
                "url": "https://courses.example/python",
                "description": "Python projects",
                "skills": ["Python"],
                "rating": 4.5,
                "expires_at": datetime.now(UTC) + timedelta(hours=2),
            }
        )

    asyncio.run(seed())

    class FakeAI:
        async def post(self, _path, payload, **_kwargs):
            return {"vectors": [[1.0] * 384 for _ in payload["texts"]]}

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    async def fake_ai():
        return FakeAI()

    app.dependency_overrides.update(
        {
            get_db: fake_db,
            get_current_user: fake_user,
            get_ai_client: fake_ai,
        }
    )
    try:
        response = TestClient(app).get(f"/api/v1/external-courses?skill_ids={skill_id}")
        assert response.status_code == 200, response.text
        assert response.json()["items"][0]["title"] == "Applied Python"
        assert response.json()["fallback_search_url"] is None
    finally:
        for dependency in (get_db, get_current_user, get_ai_client):
            app.dependency_overrides.pop(dependency, None)


def test_external_course_route_returns_search_links_when_cache_and_providers_are_empty(monkeypatch):
    from app.api.v1 import external_courses

    database = AsyncMongoMockClient()["external_course_fallback"]
    skill_id = ObjectId()

    async def seed():
        await database.skills.insert_one(
            {"_id": skill_id, "name": "Machine Learning", "is_active": True}
        )
        await database.student_profiles.insert_one({"user_id": "student-1", "interest_tags": []})

    asyncio.run(seed())

    async def no_provider_results(*_args, **_kwargs):
        return None

    class FakeAI:
        async def post(self, *_args, **_kwargs):
            return {"vectors": []}

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    async def fake_ai():
        return FakeAI()

    monkeypatch.setattr(external_courses, "refresh_provider_caches", no_provider_results)
    app.dependency_overrides.update({
        get_db: fake_db,
        get_current_user: fake_user,
        get_ai_client: fake_ai,
    })
    try:
        response = TestClient(app).get(f"/api/v1/external-courses?skill_ids={skill_id}")
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["items"] == []
        assert "machine+learning" in result["fallback_search_url"]["coursera"].casefold()
        assert "machine+learning" in result["fallback_search_url"]["udemy"].casefold()
    finally:
        for dependency in (get_db, get_current_user, get_ai_client):
            app.dependency_overrides.pop(dependency, None)


def test_recommendation_generation_uses_owned_gap_and_filters_to_eligible_courses():
    database = AsyncMongoMockClient()["recommendation_generation"]
    skill_id = ObjectId()
    course_id = ObjectId()
    gap_id = ObjectId()

    async def seed():
        await database.skill_gap_reports.insert_one({
            "_id": gap_id,
            "student_id": "student-1",
            "career_id": "career-1",
            "required": [{"skill_id": str(skill_id), "priority": 20, "gap": 40}],
            "is_current": True,
        })
        await database.student_profiles.insert_one({
            "user_id": "student-1",
            "current_semester": 6,
            "completed_courses": [{"course_code": "CS-101"}],
        })
        await database.skills.insert_one({"_id": skill_id, "name": "Python", "is_active": True})
        await database.courses.insert_one({
            "_id": course_id,
            "code": "CS-401",
            "title": "Applied Python",
            "status": "offered",
            "deleted_at": None,
            "prerequisites": ["CS-101"],
            "semester_offered": [6],
            "skill_ids": [skill_id],
        })
        await database.courses.insert_one({
            "_id": ObjectId(),
            "code": "CS-402",
            "title": "Unavailable Python",
            "status": "seats_full",
            "deleted_at": None,
            "prerequisites": [],
            "semester_offered": [6],
            "skill_ids": [skill_id],
        })

    asyncio.run(seed())

    class FakeAI:
        async def post(self, _path, payload, **_kwargs):
            return {"vectors": [[1.0] * 384 for _ in payload["texts"]]}

        async def recommendations(self, _payload):
            return {"items": [{"course_id": str(course_id), "similarity": 0.9, "score": 0.8}]}

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    async def fake_ai():
        return FakeAI()

    app.dependency_overrides.update({
        get_db: fake_db,
        get_current_user: fake_user,
        get_ai_client: fake_ai,
    })
    try:
        response = TestClient(app).post(
            "/api/v1/recommendations/generate", json={"gap_report_id": str(gap_id)}
        )
        assert response.status_code == 200, response.text
        document = response.json()
        assert [item["course_id"] for item in document["effective_items"]] == [str(course_id)]
        assert document["effective_items"][0]["explanation"]["matched_keywords"] == ["Python"]
        assert document["effective_items"][0]["availability_snapshot"]["status"] == "offered"

        async def another_student():
            return {"id": "student-2", "role": "student"}

        app.dependency_overrides[get_current_user] = another_student
        foreign_report = TestClient(app).post(
            "/api/v1/recommendations/generate", json={"gap_report_id": str(gap_id)}
        )
        assert foreign_report.status_code == 404
    finally:
        for dependency in (get_db, get_current_user, get_ai_client):
            app.dependency_overrides.pop(dependency, None)
