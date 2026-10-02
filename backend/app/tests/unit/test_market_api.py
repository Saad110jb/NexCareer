from __future__ import annotations

import asyncio

from bson import ObjectId
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.deps import get_current_user, get_db
from app.main import app


def test_market_reads_latest_snapshot_and_skill_metadata():
    database = AsyncMongoMockClient()["market_api"]
    skill_id = ObjectId()
    async def seed():
        await database.skills.insert_one({"_id": skill_id, "name": "Python", "is_active": True})
        await database.market_snapshots.insert_one({
            "generated_at": "2026-10-01T00:00:00+00:00",
            "posting_count": 2000,
            "per_career": {
                "career-1": [{
                    "skill_id": str(skill_id), "demand_freq": 0.6, "trend_delta_30d": 0.1,
                }],
            },
            "salary_stats_per_career": {
                "career-1": {"min": 80000, "median": 120000, "max": 180000},
            },
            "top_emerging_skills": [{"skill_id": str(skill_id), "posting_count": 1200}],
        })

    asyncio.run(seed())

    async def fake_db():
        return database

    async def fake_user():
        return {"id": "student-1", "role": "student"}

    app.dependency_overrides[get_db] = fake_db
    app.dependency_overrides[get_current_user] = fake_user
    try:
        client = TestClient(app)
        snapshot = client.get("/api/v1/market/snapshots/latest")
        assert snapshot.status_code == 200
        assert snapshot.json()["posting_count"] == 2000

        top_skills = client.get("/api/v1/market/skills/top")
        assert top_skills.status_code == 200
        assert top_skills.json()["items"][0]["name"] == "Python"

        salary = client.get("/api/v1/market/salaries?career_id=career-1")
        assert salary.json()["careers"]["career-1"]["median"] == 120000
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
