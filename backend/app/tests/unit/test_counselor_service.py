from __future__ import annotations

import asyncio
from datetime import datetime

import pytest
from bson import ObjectId
from mongomock_motor import AsyncMongoMockClient

from app.core.errors import Forbidden
from app.services.counselor_service import (
    assert_counselor_can_access,
    create_override,
    scan_student_risks,
)


def test_counselor_object_access_obeys_student_and_department_assignments():
    database = AsyncMongoMockClient()["counselor_scope"]
    student_id = ObjectId()

    async def seed():
        await database.users.insert_one(
            {
                "_id": student_id,
                "role": "student",
                "is_active": True,
                "department": "Computer Science",
                "batch": "2025",
            }
        )
        await database.counselor_assignments.insert_one(
            {
                "counselor_id": "counselor-1",
                "scope": "department",
                "department": "Computer Science",
                "active": True,
            }
        )

    asyncio.run(seed())

    async def check():
        assert (await assert_counselor_can_access(database, "counselor-1", str(student_id)))[
            "_id"
        ] == student_id
        with pytest.raises(Forbidden):
            await assert_counselor_can_access(database, "counselor-2", str(student_id))

    asyncio.run(check())


def test_recommendation_overrides_are_versioned_and_previous_version_superseded():
    database = AsyncMongoMockClient()["counselor_override"]
    student_id = ObjectId()
    recommendation_id = ObjectId()

    async def seed():
        await database.users.insert_one({"_id": student_id, "role": "student", "is_active": True})
        await database.counselor_assignments.insert_one(
            {
                "counselor_id": "counselor-1",
                "scope": "student",
                "student_id": str(student_id),
                "active": True,
            }
        )
        await database.recommendations.insert_one(
            {"_id": recommendation_id, "student_id": str(student_id)}
        )

    asyncio.run(seed())

    async def create_versions():
        first = await create_override(
            database,
            "counselor-1",
            str(student_id),
            {
                "recommendation_id": str(recommendation_id),
                "action": "modify",
                "item_ref": "course-1",
                "payload": {"title": "Alternative elective"},
                "note": "Better aligned",
            },
        )
        second = await create_override(
            database,
            "counselor-1",
            str(student_id),
            {
                "recommendation_id": str(recommendation_id),
                "action": "approve",
                "item_ref": "course-1",
                "payload": {},
                "note": "Approved after review",
            },
        )
        stored_first = await database.recommendation_overrides.find_one(
            {"_id": ObjectId(first["id"])}
        )
        assert first["version"] == 1
        assert second["version"] == 2
        assert stored_first["status"] == "superseded"

    asyncio.run(create_versions())


def test_risk_scan_upserts_open_flags_without_duplicate_records():
    database = AsyncMongoMockClient()["counselor_risk_scan"]
    student_id = ObjectId()

    async def seed():
        await database.users.insert_one({"_id": student_id, "role": "student", "is_active": True})
        await database.student_profiles.insert_one(
            {
                "user_id": str(student_id),
                "cgpa": 2.1,
                "updated_at": datetime(2025, 1, 1),
            }
        )
        await database.skill_gap_reports.insert_one(
            {
                "student_id": str(student_id),
                "is_current": True,
                "coverage_pct": 25,
            }
        )

    asyncio.run(seed())

    async def scan_twice():
        first = await scan_student_risks(database, str(student_id))
        second = await scan_student_risks(database, str(student_id))
        assert len(first) == 4
        assert len(second) == 4
        assert (
            await database.risk_flags.count_documents(
                {"student_id": str(student_id), "status": "open"}
            )
            == 4
        )

    asyncio.run(scan_twice())
