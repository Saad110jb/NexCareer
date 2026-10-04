from __future__ import annotations

import pytest
from mongomock_motor import AsyncMongoMockClient

from app.services import profile_service


@pytest.mark.asyncio
async def test_profile_upsert_increments_version_and_computes_completeness():
    database = AsyncMongoMockClient()["profile_service"]
    saved = await profile_service.update_profile(
        database,
        "student-1",
        {
            "cgpa": 3.2,
            "current_semester": 5,
            "completed_courses": [{"course_code": "CS-101", "course_title": "Programming"}],
        },
    )
    assert saved["data_version"] == 2
    assert saved["profile_completeness"] == 60
    updated = await profile_service.update_profile(
        database,
        "student-1",
        {"interests_text": "Data and machine learning", "interest_tags": []},
    )
    assert updated["data_version"] == 3
    assert updated["profile_completeness"] == 80


@pytest.mark.asyncio
async def test_duplicate_completed_course_codes_are_rejected():
    database = AsyncMongoMockClient()["profile_duplicate"]
    course = {"course_code": "CS-101", "course_title": "Intro", "grade": "A"}
    with pytest.raises(Exception, match="unique"):
        await profile_service.update_profile(
            database, "student-2", {"completed_courses": [course, course]}
        )
