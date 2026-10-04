from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from bson import ObjectId

from app.core.errors import Conflict, NotFound, ValidationFailed
from app.db.repositories.catalog import (
    CareerRepository,
    CourseRepository,
    DomainRepository,
    SkillRepository,
)


def serialize(value: Any) -> Any:
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, list):
        return [serialize(item) for item in value]
    if isinstance(value, dict):
        return {("id" if key == "_id" else key): serialize(item) for key, item in value.items()}
    return value


def _object_id(value: str, field: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed(f"Invalid {field} identifier.") from exc


async def validate_ids(collection, ids: list[str], field: str) -> list[ObjectId]:
    object_ids = [_object_id(item, field) for item in ids]
    if object_ids:
        found = await collection.count_documents({"_id": {"$in": object_ids}})
        if found != len(set(object_ids)):
            raise NotFound(f"One or more {field} references do not exist.")
    return object_ids


async def create_domain(db: Any, data: dict[str, Any]) -> dict[str, Any]:
    data.setdefault("is_active", True)
    data.setdefault("tags", [])
    data.setdefault("description", "")
    result = await DomainRepository(db).create(data)
    return serialize(result)


async def create_skill(db: Any, data: dict[str, Any]) -> dict[str, Any]:
    data["domain_id"] = _object_id(data["domain_id"], "domain")
    if not await db["domains"].find_one({"_id": data["domain_id"], "is_active": True}):
        raise NotFound("Active domain not found.")
    return serialize(await SkillRepository(db).create(data))


async def create_career(db: Any, data: dict[str, Any]) -> dict[str, Any]:
    skill_ids = [item["skill_id"] for item in data.get("required_skills", [])]
    object_ids = await validate_ids(db["skills"], skill_ids, "skill")
    for item, oid in zip(data.get("required_skills", []), object_ids, strict=True):
        item["skill_id"] = oid
    data["related_career_ids"] = await validate_ids(
        db["careers"], data.get("related_career_ids", []), "career"
    )
    return serialize(await CareerRepository(db).create(data))


async def create_course(db: Any, data: dict[str, Any]) -> dict[str, Any]:
    if data["seats_taken"] > data["seats_total"]:
        raise ValidationFailed("Seats taken cannot exceed total seats.")
    data["skill_ids"] = await validate_ids(db["skills"], data.get("skill_ids", []), "skill")
    data["domain_ids"] = await validate_ids(db["domains"], data.get("domain_ids", []), "domain")
    return serialize(await CourseRepository(db).create(data))


async def update_entity(
    db: Any, collection: str, document_id: str, values: dict[str, Any]
) -> dict[str, Any]:
    repo = {
        "domains": DomainRepository,
        "skills": SkillRepository,
        "careers": CareerRepository,
        "courses": CourseRepository,
    }[collection](db)
    if collection == "skills" and "domain_id" in values:
        values["domain_id"] = _object_id(values["domain_id"], "domain")
        if not await db["domains"].find_one({"_id": values["domain_id"], "is_active": True}):
            raise NotFound("Active domain not found.")
    if collection == "courses":
        if "skill_ids" in values:
            values["skill_ids"] = await validate_ids(db["skills"], values["skill_ids"], "skill")
        if "domain_ids" in values:
            values["domain_ids"] = await validate_ids(db["domains"], values["domain_ids"], "domain")
    if collection == "careers":
        if "related_career_ids" in values:
            values["related_career_ids"] = await validate_ids(
                db["careers"], values["related_career_ids"], "career"
            )
        if "required_skills" in values:
            ids = [item["skill_id"] for item in values["required_skills"]]
            object_ids = await validate_ids(db["skills"], ids, "skill")
            for item, oid in zip(values["required_skills"], object_ids, strict=True):
                item["skill_id"] = oid
    document = await repo.update(document_id, values)
    if document is None:
        raise NotFound(f"{collection[:-1].capitalize()} not found.")
    return serialize(document)


async def delete_domain(db: Any, document_id: str) -> None:
    oid = _object_id(document_id, "domain")
    referenced = await db["skills"].find_one({"domain_id": oid})
    referenced_course = await db["courses"].find_one({"domain_ids": oid})
    if referenced or referenced_course:
        raise Conflict("Domain is referenced by catalog records and cannot be deleted.")
    if not await DomainRepository(db).delete(document_id):
        raise NotFound("Domain not found.")


async def delete_skill(db: Any, document_id: str) -> None:
    oid = _object_id(document_id, "skill")
    checks = (
        ("courses", {"skill_ids": oid}),
        ("careers", {"required_skills.skill_id": oid}),
        ("question_bank", {"skill_id": oid}),
    )
    for name, query in checks:
        if await db[name].find_one(query):
            raise Conflict("Skill is referenced by catalog records and cannot be deleted.")
    if not await SkillRepository(db).delete(document_id):
        raise NotFound("Skill not found.")


async def list_entities(db: Any, collection: str, page: int, page_size: int):
    query = {"deleted_at": None} if collection == "courses" else {}
    items, total = await {
        "domains": DomainRepository,
        "skills": SkillRepository,
        "careers": CareerRepository,
        "courses": CourseRepository,
    }[collection](db).page(query, page, page_size)
    return {"items": [serialize(item) for item in items], "total": total, "page": page, "page_size": page_size}


async def update_availability(db: Any, course_id: str, status: str, seats_total: int, seats_taken: int):
    if seats_taken > seats_total:
        raise ValidationFailed("Seats taken cannot exceed total seats.")
    return await update_entity(
        db,
        "courses",
        course_id,
        {"status": status, "seats_total": seats_total, "seats_taken": seats_taken},
    )


async def soft_delete_course(db: Any, course_id: str) -> None:
    oid = _object_id(course_id, "course")
    result = await db["courses"].update_one(
        {"_id": oid, "deleted_at": None},
        {"$set": {"deleted_at": datetime.now(UTC), "updated_at": datetime.now(UTC)}},
    )
    if result.matched_count == 0:
        raise NotFound("Course not found.")
