from __future__ import annotations

import pytest
from mongomock_motor import AsyncMongoMockClient

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.services import catalog_service


@pytest.fixture
def database():
    client = AsyncMongoMockClient()
    return client["catalog_test"]


@pytest.mark.asyncio
async def test_catalog_references_and_blocked_domain_deletion(database):
    domain = await catalog_service.create_domain(
        database, {"name": "Data", "slug": "data", "description": "Data systems", "tags": []}
    )
    skill = await catalog_service.create_skill(
        database,
        {
            "name": "Python",
            "slug": "python",
            "aliases": ["py"],
            "domain_id": domain["id"],
            "category": "technical",
        },
    )
    course = await catalog_service.create_course(
        database,
        {
            "code": "CS-401",
            "title": "Applied Data",
            "credit_hours": 3,
            "department": "Computer Science",
            "description": "Data systems elective",
            "status": "offered",
            "seats_total": 30,
            "seats_taken": 12,
            "semester_offered": [6],
            "prerequisites": [],
            "domain_ids": [domain["id"]],
            "skill_ids": [skill["id"]],
        },
    )

    assert course["skill_ids"] == [skill["id"]]
    assert course["domain_ids"] == [domain["id"]]
    with pytest.raises(Conflict, match="referenced"):
        await catalog_service.delete_domain(database, domain["id"])


@pytest.mark.asyncio
async def test_catalog_rejects_missing_references_and_invalid_capacity(database):
    with pytest.raises(NotFound, match="domain"):
        await catalog_service.create_skill(
            database,
            {
                "name": "Unknown", "slug": "unknown", "aliases": [],
                "domain_id": "507f1f77bcf86cd799439011", "category": "technical",
            },
        )
    with pytest.raises(ValidationFailed, match="Seats taken"):
        await catalog_service.create_course(
            database,
            {
                "code": "CS-402", "title": "Capacity Test", "credit_hours": 3,
                "department": "Computer Science", "description": "", "status": "offered",
                "seats_total": 2, "seats_taken": 3, "semester_offered": [],
                "prerequisites": [], "domain_ids": [], "skill_ids": [],
            },
        )


@pytest.mark.asyncio
async def test_skill_deletion_is_blocked_when_referenced_by_course(database):
    domain = await catalog_service.create_domain(
        database, {"name": "Engineering", "slug": "engineering", "tags": []}
    )
    skill = await catalog_service.create_skill(
        database,
        {"name": "SQL", "slug": "sql", "domain_id": domain["id"], "category": "technical"},
    )
    await catalog_service.create_course(
        database,
        {
            "code": "CS-403", "title": "Database Systems", "credit_hours": 3,
            "department": "Computer Science", "status": "offered", "seats_total": 20,
            "seats_taken": 0, "semester_offered": [], "prerequisites": [],
            "domain_ids": [domain["id"]], "skill_ids": [skill["id"]],
        },
    )
    with pytest.raises(Conflict, match="referenced"):
        await catalog_service.delete_skill(database, skill["id"])
