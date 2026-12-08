from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.events import event_bus
from app.core.rbac import Permission, require_perm
from app.schemas.catalog import (
    AvailabilityUpdate,
    CareerCreate,
    CourseCreate,
    CourseStatus,
    DomainCreate,
    SkillCreate,
    TagCreate,
)
from app.services import catalog_service

router = APIRouter(tags=["catalog"])
catalog_admin = require_perm(Permission.CATALOG_MANAGE)


def _handle_duplicate(exc: DuplicateKeyError):
    raise Conflict("A catalog record with the same unique key already exists.") from exc


async def _read_page(collection: str, db, page: int, page_size: int):
    query = {"deleted_at": None} if collection == "courses" else {}
    items, total = await {
        "domains": catalog_service.DomainRepository,
        "skills": catalog_service.SkillRepository,
        "careers": catalog_service.CareerRepository,
        "courses": catalog_service.CourseRepository,
    }[collection](db).page(query, page, page_size)
    return {
        "items": [catalog_service.serialize(item) for item in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/domains", tags=["taxonomy"])
async def list_domains(
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=200),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _read_page("domains", db, page, page_size)

@router.get("/skills", tags=["taxonomy"])
async def list_skills(
    page: int = Query(1, ge=1),
    page_size: int = Query(100, ge=1, le=200),
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _read_page("skills", db, page, page_size)


@router.get("/admin/domains", dependencies=[catalog_admin])
async def admin_domains(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _read_page("domains", db, page, page_size)


@router.get("/admin/domains/{domain_id}", dependencies=[catalog_admin])
async def get_domain(domain_id: str, db=Depends(get_db)):
    document = await catalog_service.DomainRepository(db).get(domain_id)
    if document is None:
        raise NotFound("Domain not found.")
    return catalog_service.serialize(document)


@router.post("/admin/domains", status_code=status.HTTP_201_CREATED, dependencies=[catalog_admin])
async def create_domain(payload: DomainCreate, db: AsyncIOMotorDatabase = Depends(get_db)):
    try:
        return await catalog_service.create_domain(db, payload.model_dump())
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.put("/admin/domains/{domain_id}", dependencies=[catalog_admin])
async def update_domain(domain_id: str, payload: DomainCreate, db=Depends(get_db)):
    try:
        return await catalog_service.update_entity(db, "domains", domain_id, payload.model_dump())
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.delete("/admin/domains/{domain_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[catalog_admin])
async def delete_domain(domain_id: str, db=Depends(get_db)):
    await catalog_service.delete_domain(db, domain_id)


@router.get("/admin/skills", dependencies=[catalog_admin])
async def admin_skills(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _read_page("skills", db, page, page_size)


@router.get("/admin/skills/{skill_id}", dependencies=[catalog_admin])
async def get_skill(skill_id: str, db=Depends(get_db)):
    document = await catalog_service.SkillRepository(db).get(skill_id)
    if document is None:
        raise NotFound("Skill not found.")
    return catalog_service.serialize(document)


@router.post("/admin/skills", status_code=status.HTTP_201_CREATED, dependencies=[catalog_admin])
async def create_skill(payload: SkillCreate, db: AsyncIOMotorDatabase = Depends(get_db)):
    try:
        return await catalog_service.create_skill(db, payload.model_dump())
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.put("/admin/skills/{skill_id}", dependencies=[catalog_admin])
async def update_skill(skill_id: str, payload: SkillCreate, db=Depends(get_db)):
    try:
        return await catalog_service.update_entity(db, "skills", skill_id, payload.model_dump())
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.delete("/admin/skills/{skill_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[catalog_admin])
async def delete_skill(skill_id: str, db=Depends(get_db)):
    await catalog_service.delete_skill(db, skill_id)


@router.get("/admin/tags", dependencies=[catalog_admin])
async def list_tags(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    items, total = await catalog_service.TagRepository(db).page({}, page, page_size)
    return {
        "items": [catalog_service.serialize(item) for item in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("/admin/tags", status_code=status.HTTP_201_CREATED, dependencies=[catalog_admin])
async def create_tag(payload: TagCreate, db: AsyncIOMotorDatabase = Depends(get_db)):
    domain_id = catalog_service._object_id(payload.domain_id, "domain")
    if not await db["domains"].find_one({"_id": domain_id, "is_active": True}):
        raise NotFound("Active domain not found.")
    try:
        return catalog_service.serialize(
            await catalog_service.TagRepository(db).create(payload.model_dump() | {"domain_id": domain_id})
        )
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.put("/admin/tags/{tag_id}", dependencies=[catalog_admin])
async def update_tag(tag_id: str, payload: TagCreate, db=Depends(get_db)):
    domain_id = catalog_service._object_id(payload.domain_id, "domain")
    if not await db["domains"].find_one({"_id": domain_id, "is_active": True}):
        raise NotFound("Active domain not found.")
    document = await catalog_service.TagRepository(db).update(
        tag_id, payload.model_dump() | {"domain_id": domain_id}
    )
    if document is None:
        raise NotFound("Tag not found.")
    return catalog_service.serialize(document)


@router.delete("/admin/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[catalog_admin])
async def delete_tag(tag_id: str, db=Depends(get_db)):
    if not await catalog_service.TagRepository(db).delete(tag_id):
        raise NotFound("Tag not found.")


@router.get("/admin/careers", dependencies=[catalog_admin])
async def admin_careers(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await _read_page("careers", db, page, page_size)


@router.get("/admin/careers/{career_id}", dependencies=[catalog_admin])
async def get_career(career_id: str, db=Depends(get_db)):
    document = await catalog_service.CareerRepository(db).get(career_id)
    if document is None:
        raise NotFound("Career not found.")
    return catalog_service.serialize(document)


@router.post("/admin/careers", status_code=status.HTTP_201_CREATED, dependencies=[catalog_admin])
async def create_career(payload: CareerCreate, db: AsyncIOMotorDatabase = Depends(get_db)):
    try:
        return await catalog_service.create_career(db, payload.model_dump())
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.put("/admin/careers/{career_id}", dependencies=[catalog_admin])
async def update_career(career_id: str, payload: CareerCreate, db=Depends(get_db)):
    try:
        return await catalog_service.update_entity(db, "careers", career_id, payload.model_dump())
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.delete("/admin/careers/{career_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[catalog_admin])
async def delete_career(career_id: str, db=Depends(get_db)):
    try:
        oid = ObjectId(career_id)
    except Exception as exc:
        raise NotFound("Career not found.") from exc
    if await db["career_predictions"].find_one({"top_paths.career_id": oid}):
        raise Conflict("Career is referenced by prediction history.")
    result = await db["careers"].delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise NotFound("Career not found.")


@router.get("/admin/courses", dependencies=[catalog_admin])
async def admin_courses(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    status_filter: CourseStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=120),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query = {"deleted_at": None}
    if status_filter:
        query["status"] = status_filter.value
    if q:
        query["$text"] = {"$search": q}
    collection = db["courses"]
    total = await collection.count_documents(query)
    cursor = collection.find(query).sort("code", 1).skip((page - 1) * page_size).limit(page_size)
    items = [catalog_service.serialize(item) async for item in cursor]

    # Resolve domain names for UI display
    domain_map = {str(d["_id"]): d.get("name", "") async for d in db["domains"].find({})}
    for item in items:
        item_dids = item.get("domain_ids", [])
        if isinstance(item_dids, list):
            names = [domain_map[str(did)] for did in item_dids if str(did) in domain_map]
            item["domain"] = names[0] if names else (item.get("domain") or "General")
        else:
            item["domain"] = "General"

    # Compute has_embedding for each course (from embeddings collection or searchable syllabi)
    course_ids = [str(item.get("id") or item.get("_id")) for item in items]
    syllabus_ids = [str(item.get("syllabus_id")) for item in items if item.get("syllabus_id")]

    embedded_course_ids = set()
    embedded_syllabus_ids = set()

    or_clauses = []
    if course_ids:
        or_clauses.append({"meta.course_id": {"$in": course_ids}})
        or_clauses.append({"owner_id": {"$in": course_ids}})
    if syllabus_ids:
        or_clauses.append({"owner_id": {"$in": syllabus_ids}})

    if or_clauses:
        emb_cursor = db["embeddings"].find({"$or": or_clauses}, {"meta.course_id": 1, "owner_id": 1})
        async for emb in emb_cursor:
            cid = emb.get("meta", {}).get("course_id")
            if cid:
                embedded_course_ids.add(str(cid))
            oid = emb.get("owner_id")
            if oid in course_ids:
                embedded_course_ids.add(str(oid))
            if oid in syllabus_ids:
                embedded_syllabus_ids.add(str(oid))

    valid_c_oids = [ObjectId(cid) for cid in course_ids if ObjectId.is_valid(cid)]
    valid_s_oids = [ObjectId(sid) for sid in syllabus_ids if ObjectId.is_valid(sid)]
    s_or = []
    if valid_c_oids:
        s_or.append({"course_id": {"$in": valid_c_oids}})
    if valid_s_oids:
        s_or.append({"_id": {"$in": valid_s_oids}})

    if s_or:
        syllabi_cursor = db["syllabi"].find({"parse_status": "searchable", "$or": s_or}, {"course_id": 1, "_id": 1})
        async for s in syllabi_cursor:
            if s.get("course_id"):
                embedded_course_ids.add(str(s["course_id"]))
            embedded_syllabus_ids.add(str(s["_id"]))

    for item in items:
        cid_str = str(item.get("id") or item.get("_id"))
        s_id = str(item.get("syllabus_id") or "")
        item["has_embedding"] = bool(
            item.get("has_embedding")
            or item.get("embedding")
            or item.get("embedding_id")
            or cid_str in embedded_course_ids
            or (s_id and s_id in embedded_syllabus_ids)
        )

    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/admin/courses", status_code=status.HTTP_201_CREATED, dependencies=[catalog_admin])
async def create_course(
    payload: CourseCreate,
    embed: bool = Query(False, description="Automatically generate vector embedding"),
    db: AsyncIOMotorDatabase = Depends(get_db),
    ai_client=Depends(get_ai_client),
):
    try:
        created = await catalog_service.create_course(db, payload.model_dump(mode="json"))
        domain_map = {str(d["_id"]): d.get("name", "") async for d in db["domains"].find({})}
        item_dids = created.get("domain_ids", [])
        names = [domain_map[str(did)] for did in item_dids if str(did) in domain_map]
        created["domain"] = names[0] if names else "General"

        has_emb = False
        if embed:
            try:
                text_to_embed = f"{created.get('code', '')} - {created.get('title', '')} ({created.get('department', '')}). {created.get('description', '')}".strip()
                resp = await ai_client.post("/v1/embed", {"texts": [text_to_embed]}, fallback={"vectors": []})
                vectors = resp.get("vectors", [])
                if vectors and len(vectors[0]) > 0:
                    vector = vectors[0]
                    now = datetime.now(UTC)
                    cid_str = str(created.get("id"))
                    await db["embeddings"].update_one(
                        {"owner_type": "course_chunk", "owner_id": cid_str},
                        {
                            "$set": {
                                "owner_type": "course_chunk",
                                "owner_id": cid_str,
                                "chunk_index": 0,
                                "text": text_to_embed,
                                "vector": vector,
                                "meta": {"course_id": cid_str, "code": created.get("code"), "title": created.get("title")},
                                "updated_at": now,
                            }
                        },
                        upsert=True,
                    )
                    emb_rec = await db["embeddings"].find_one({"owner_type": "course_chunk", "owner_id": cid_str})
                    emb_id = str(emb_rec["_id"]) if emb_rec else cid_str
                    await db["courses"].update_one(
                        {"_id": ObjectId(cid_str)},
                        {"$set": {"has_embedding": True, "embedding": vector, "embedding_id": emb_id, "updated_at": now}},
                    )
                    has_emb = True
            except Exception:
                pass
        created["has_embedding"] = has_emb
        return created
    except DuplicateKeyError as exc:
        _handle_duplicate(exc)


@router.post("/admin/courses/{course_id}/embed", dependencies=[catalog_admin])
async def embed_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    ai_client=Depends(get_ai_client),
):
    """Generate and store vector embedding for a catalog course."""
    try:
        oid = ObjectId(course_id)
    except Exception as exc:
        raise NotFound("Course not found.") from exc
    course = await db["courses"].find_one({"_id": oid, "deleted_at": None})
    if course is None:
        raise NotFound("Course not found.")

    text_to_embed = f"{course.get('code', '')} - {course.get('title', '')} ({course.get('department', '')}). {course.get('description', '')}".strip()
    response = await ai_client.post("/v1/embed", {"texts": [text_to_embed]}, fallback={"vectors": []})
    vectors = response.get("vectors", [])
    if not vectors or len(vectors[0]) == 0:
        raise ValidationFailed("Could not generate embeddings from AI engine.")

    vector = vectors[0]
    now = datetime.now(UTC)
    emb_doc = {
        "owner_type": "course_chunk",
        "owner_id": str(oid),
        "chunk_index": 0,
        "text": text_to_embed,
        "vector": vector,
        "meta": {"course_id": str(oid), "code": course.get("code"), "title": course.get("title")},
        "updated_at": now,
    }
    await db["embeddings"].update_one(
        {"owner_type": "course_chunk", "owner_id": str(oid)},
        {"$set": emb_doc},
        upsert=True,
    )
    emb_rec = await db["embeddings"].find_one({"owner_type": "course_chunk", "owner_id": str(oid)})
    emb_id = str(emb_rec["_id"]) if emb_rec else str(oid)
    await db["courses"].update_one(
        {"_id": oid},
        {"$set": {"has_embedding": True, "embedding": vector, "embedding_id": emb_id, "updated_at": now}},
    )
    return {"course_id": course_id, "has_embedding": True, "embedding_id": emb_id, "dimensions": len(vector)}


@router.delete("/admin/courses/{course_id}/embed", dependencies=[catalog_admin])
async def remove_course_embed(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Remove stored vector embedding for a catalog course."""
    try:
        oid = ObjectId(course_id)
    except Exception as exc:
        raise NotFound("Course not found.") from exc

    await db["embeddings"].delete_many({
        "$or": [
            {"meta.course_id": str(oid)},
            {"owner_id": str(oid)},
        ]
    })
    await db["courses"].update_one(
        {"_id": oid},
        {"$set": {"has_embedding": False, "updated_at": datetime.now(UTC)}, "$unset": {"embedding": "", "embedding_id": ""}},
    )
    return {"course_id": course_id, "has_embedding": False}



@router.post("/admin/courses/bulk", dependencies=[catalog_admin])
async def bulk_courses(
    file: UploadFile = File(...),
    dry_run: bool = Query(True),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    if file.size is not None and file.size > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationFailed("Catalog file exceeds the upload limit.")
    content = await file.read(settings.MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(content) > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise ValidationFailed("Catalog file exceeds the upload limit.")
    if file.filename and file.filename.lower().endswith(".xlsx"):
        return await _bulk_courses_xlsx(content, dry_run, db)
    try:
        rows = list(csv.DictReader(io.StringIO(content.decode("utf-8-sig"))))
    except (UnicodeDecodeError, csv.Error) as exc:
        raise ValidationFailed("CSV could not be parsed.") from exc
    if not rows:
        raise ValidationFailed("CSV must contain a header and at least one course row.")
    return await _process_course_rows(rows, dry_run, db)


async def _bulk_courses_xlsx(content: bytes, dry_run: bool, db):
    try:
        from openpyxl import load_workbook

        sheet = load_workbook(io.BytesIO(content), read_only=True, data_only=True).active
        rows = list(sheet.values)
        headers = [str(value).strip() for value in rows[0]]
        values = [dict(zip(headers, row, strict=False)) for row in rows[1:] if any(row)]
    except Exception as exc:
        raise ValidationFailed("XLSX could not be parsed.") from exc
    return await _process_course_rows(values, dry_run, db)


async def _process_course_rows(rows: list[dict], dry_run: bool, db):
    valid, rejected = [], []
    for row_number, row in enumerate(rows, start=2):
        try:
            values = {str(key).strip(): value for key, value in row.items() if key}
            for field in ("semester_offered", "prerequisites", "domain_ids", "skill_ids"):
                item = values.get(field, "")
                values[field] = [part.strip() for part in str(item).split("|") if part.strip()]
            for field in ("credit_hours", "seats_total", "seats_taken"):
                values[field] = int(values.get(field) or (3 if field == "credit_hours" else 0))
            values["semester_offered"] = [int(item) for item in values["semester_offered"]]
            parsed = CourseCreate.model_validate(values)
            if await db["courses"].find_one({"code": parsed.code, "deleted_at": None}):
                raise Conflict("Course code already exists.")
            valid.append(parsed)
        except Exception as exc:
            rejected.append({"line": row_number, "code": str(row.get("code", "")), "error": str(exc)})
    if not dry_run:
        for course in valid:
            try:
                await catalog_service.create_course(db, course.model_dump(mode="json"))
            except Exception as exc:
                rejected.append({"line": None, "code": course.code, "error": str(exc)})
    return {
        "dry_run": dry_run,
        "valid_count": len(valid),
        "rejected": rejected,
        "valid": [item.model_dump(mode="json") for item in valid],
    }


@router.get("/admin/courses/{course_id}", dependencies=[catalog_admin])
async def get_course(course_id: str, db: AsyncIOMotorDatabase = Depends(get_db)):
    try:
        oid = ObjectId(course_id)
    except Exception as exc:
        raise NotFound("Course not found.") from exc
    course = await db["courses"].find_one({"_id": oid, "deleted_at": None})
    if course is None:
        raise NotFound("Course not found.")
    return catalog_service.serialize(course)


@router.put("/admin/courses/{course_id}", dependencies=[catalog_admin])
async def update_course(course_id: str, payload: CourseCreate, db=Depends(get_db)):
    return await catalog_service.update_entity(db, "courses", course_id, payload.model_dump(mode="json"))


@router.delete("/admin/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[catalog_admin])
async def delete_course(course_id: str, db=Depends(get_db)):
    await catalog_service.soft_delete_course(db, course_id)


@router.patch("/admin/courses/{course_id}/availability", dependencies=[catalog_admin])
async def set_course_availability(
    course_id: str,
    payload: AvailabilityUpdate,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    existing_doc = await db["courses"].find_one({"_id": ObjectId(course_id)})
    actual_taken = payload.seats_taken
    if existing_doc is not None:
        actual_taken = await db["enrollments"].count_documents(
            {
                "$or": [{"course_id": course_id}, {"course_code": existing_doc.get("code")}],
                "status": {"$ne": "dropped"},
            }
        )
    course = await catalog_service.update_availability(
        db, course_id, payload.status.value, payload.seats_total, actual_taken
    )
    if payload.semester_offered is not None:
        clean_sems = sorted({int(s) for s in payload.semester_offered if 1 <= int(s) <= 8})
        await db["courses"].update_one(
            {"_id": ObjectId(course_id)},
            {"$set": {"semester_offered": clean_sems}},
        )
        course["semester_offered"] = clean_sems
    if payload.department is not None and payload.department.strip():
        clean_dept = payload.department.strip()
        await db["courses"].update_one(
            {"_id": ObjectId(course_id)},
            {"$set": {"department": clean_dept}},
        )
        course["department"] = clean_dept
    await db["recommendations"].update_many(
        {"is_current": True},
        {"$set": {"needs_refresh": True}},
    )
    open_seats = max(0, (payload.seats_total or 0) - actual_taken)
    if open_seats > 0 and payload.status.value == "offered":
        from app.api.v1.enrollments import _notify_next_waitlisted  # noqa: PLC0415

        course_doc = await db["courses"].find_one({"_id": ObjectId(course_id)})
        if course_doc:
            for _ in range(open_seats):
                await _notify_next_waitlisted(db, course_doc)
    await event_bus.emit(
        "course.availability_changed",
        {"course_id": course_id, "status": payload.status.value, "changed_by": user["id"]},
    )
    return course