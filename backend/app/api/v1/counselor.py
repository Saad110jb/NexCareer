from __future__ import annotations

from datetime import UTC, datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_current_user, get_db
from app.core.errors import NotFound, ValidationFailed
from app.core.events import event_bus
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.core.security import decrypt_field
from app.schemas.counselor import (
    CounselorFlagCreate,  # noqa: TC001
    CounselorNoteCreate,  # noqa: TC001
    CounselorOverrideCreate,  # noqa: TC001
    CounselorReportCreate,  # noqa: TC001
)
from app.services import counselor_service
from app.services.learning_path_service import serialize
from app.workers.tasks.counselor_reports import generate_counselor_report

router = APIRouter(prefix="/counselor", tags=["counselor"])
view_assigned = [require_perm(Permission.COUNSELOR_VIEW_ASSIGNED), require_roles(Role.COUNSELOR)]
manage_flags = [require_perm(Permission.COUNSELOR_FLAG), require_roles(Role.COUNSELOR)]
manage_overrides = [require_perm(Permission.COUNSELOR_OVERRIDE), require_roles(Role.COUNSELOR)]
manage_notes = [require_perm(Permission.COUNSELOR_NOTE), require_roles(Role.COUNSELOR)]


@router.get("/students", dependencies=view_assigned)
async def list_students(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    batch: str | None = None,
    department: str | None = None,
    risk: str | None = None,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    students = await counselor_service.assigned_students(db, user["id"])
    if batch:
        students = [item for item in students if item.get("batch") == batch]
    if department:
        students = [item for item in students if item.get("department") == department]
    if risk:
        flagged = {
            item["student_id"]
            async for item in db.risk_flags.find({"status": "open", "severity": risk})
        }
        students = [item for item in students if str(item["_id"]) in flagged]
    total = len(students)
    page_items = students[(page - 1) * page_size : page * page_size]
    return {
        "items": [
            {
                "id": str(item["_id"]),
                "full_name": item.get("full_name"),
                "batch": item.get("batch"),
                "department": item.get("department"),
            }
            for item in page_items
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/students/{student_id}/overview", dependencies=view_assigned)
async def student_overview(
    student_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await counselor_service.overview(db, user["id"], student_id)


@router.get("/students/{student_id}/alignment", dependencies=view_assigned)
async def student_alignment(
    student_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await counselor_service.alignment(db, user["id"], student_id)


@router.get("/risk-flags", dependencies=view_assigned)
async def list_risk_flags(
    status_filter: str = Query(default="open", alias="status"),
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    students = {
        str(item["_id"]) for item in await counselor_service.assigned_students(db, user["id"])
    }
    rows = [
        item
        async for item in db.risk_flags.find({"status": status_filter})
        if item.get("student_id") in students
    ]
    return {"items": [serialize(item) for item in rows]}


@router.post("/students/{student_id}/flags", dependencies=manage_flags)
async def create_risk_flag(
    student_id: str,
    payload: CounselorFlagCreate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    await counselor_service.assert_counselor_can_access(db, user["id"], student_id)
    existing = await db.risk_flags.find_one(
        {"student_id": student_id, "types": payload.type, "status": "open"}
    )
    if existing:
        return serialize(existing)
    counselors = await _assigned_counselors(db, student_id)
    document = {
        "student_id": student_id,
        "counselor_ids": counselors,
        "types": [payload.type],
        "severity": payload.severity,
        "score": {"low": 30, "med": 50, "high": 70}[payload.severity],
        "details": payload.details,
        "status": "open",
        "created_at": datetime.now(UTC),
    }
    document["_id"] = (await db.risk_flags.insert_one(document)).inserted_id
    if (payload.details or {}).get("source") == "counselor_sync_request":
        await db.notifications.insert_one(
            {
                "user_id": student_id,
                "type": "transcript_sync_requested",
                "title": "Transcript / Profile Sync Requested",
                "message": f"Your counselor ({user.get('full_name') or 'Academic Advisor'}) requested that you upload or update your latest academic transcript and profile.",
                "read": False,
                "created_at": datetime.now(UTC),
            }
        )
    await event_bus.emit(
        "risk.flag_created", {"student_id": student_id, "risk_flag_id": str(document["_id"])}
    )
    return serialize(document)


@router.post("/risk-scan/{student_id}", dependencies=manage_flags)
async def scan_student_risks(
    student_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    await counselor_service.assert_counselor_can_access(db, user["id"], student_id)
    return {"items": await counselor_service.scan_student_risks(db, student_id)}


@router.post("/risk-flags/{flag_id}/acknowledge", dependencies=manage_flags)
async def acknowledge_flag(
    flag_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):  # noqa: B008
    return await _update_flag(db, flag_id, user["id"], "acknowledged")


@router.post("/risk-flags/{flag_id}/resolve", dependencies=manage_flags)
async def resolve_flag(
    flag_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):  # noqa: B008
    return await _update_flag(db, flag_id, user["id"], "resolved")


@router.post("/students/{student_id}/overrides", dependencies=manage_overrides)
async def create_override(
    student_id: str,
    payload: CounselorOverrideCreate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    result = await counselor_service.create_override(
        db, user["id"], student_id, payload.model_dump()
    )
    await event_bus.emit(
        "override.created", {"student_id": student_id, "override_id": result["id"]}
    )
    return result


@router.get("/students/{student_id}/overrides", dependencies=view_assigned)
async def override_history(
    student_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):  # noqa: B008
    await counselor_service.assert_counselor_can_access(db, user["id"], student_id)
    rows = [
        item
        async for item in db.recommendation_overrides.find({"student_id": student_id}).sort(
            "version", -1
        )
    ]
    return {"items": [serialize(item) for item in rows]}


@router.delete("/overrides/{override_id}", dependencies=manage_overrides)
async def supersede_override(
    override_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):  # noqa: B008
    override = await db.recommendation_overrides.find_one({"_id": _object_id(override_id)})
    if override is None:
        raise NotFound("Override not found.")
    await counselor_service.assert_counselor_can_access(db, user["id"], override["student_id"])
    await db.recommendation_overrides.update_one(
        {"_id": override["_id"]}, {"$set": {"status": "superseded"}}
    )
    return {"id": override_id, "status": "superseded"}


@router.get("/cohort-analytics", dependencies=view_assigned)
async def cohort_analytics(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    return await counselor_service.get_cohort_analytics(db, user["id"])


@router.get("/students/{student_id}/notes", dependencies=view_assigned)
async def list_notes(
    student_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):  # noqa: B008
    await counselor_service.assert_counselor_can_access(db, user["id"], student_id)
    rows = [
        item
        async for item in db.student_notes.find({"student_id": student_id}).sort("created_at", -1)
    ]
    for item in rows:
        if item.get("visibility") == "counselor_only" and "body" in item:
            item["body"] = decrypt_field(item["body"])
    return {"items": [serialize(item) for item in rows]}


@router.post("/students/{student_id}/notes", dependencies=manage_notes)
async def create_note(
    student_id: str,
    payload: CounselorNoteCreate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):  # noqa: B008
    return await counselor_service.add_note(
        db, user["id"], student_id, payload.body, payload.visibility, payload.tags, payload.action_items
    )


async def _build_progress_csv(db: AsyncIOMotorDatabase, student_ids: list[str]) -> tuple[bytes, int]:
    """Generate a live CSV report directly from MongoDB (safe inside FastAPI event loop)."""
    import csv
    import io

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "student_id",
            "full_name",
            "email",
            "department",
            "batch",
            "cgpa",
            "semester",
            "top_career",
            "career_confidence_pct",
            "readiness_pct",
            "open_risk_flags",
            "enrolled_electives",
        ]
    )
    row_count = 0
    for sid in student_ids:
        oid = _object_id(sid) if ObjectId.is_valid(sid) else None
        student = await db.users.find_one({"_id": oid}) if oid else await db.users.find_one({"_id": sid})
        if not student:
            continue
        profile = await db.student_profiles.find_one({"$or": [{"user_id": sid}, {"student_id": sid}]}) or {}
        pred = await db.career_predictions.find_one({"student_id": sid}, sort=[("generated_at", -1)]) or {}
        gap = await db.skill_gap_reports.find_one({"student_id": sid}, sort=[("generated_at", -1)]) or {}
        flags = [f async for f in db.risk_flags.find({"student_id": sid, "status": "open"})]
        enrollments = [
            e
            async for e in db.enrollments.find(
                {"student_id": {"$in": [sid, *([oid] if oid else [])]}, "status": {"$ne": "dropped"}}
            )
        ]

        top_path = (pred.get("top_paths") or [{}])[0]
        top_career = str(top_path.get("career_id") or "")
        conf = top_path.get("calibrated_confidence") or top_path.get("probability")
        conf_pct = f"{round(float(conf) * 100, 1)}" if conf is not None else ""
        readiness = gap.get("readiness_pct") or gap.get("overall_readiness")
        readiness_str = f"{round(float(readiness), 1)}" if readiness is not None else ""
        flag_labels = "; ".join(
            ",".join(f.get("types") or [str(f.get("type") or "")]) for f in flags
        )
        enrolled_labels = "; ".join(
            f"{e.get('course_code', '')} {e.get('course_title', '')}".strip() for e in enrollments
        )
        writer.writerow(
            [
                sid,
                student.get("full_name") or "",
                student.get("email") or "",
                student.get("department") or "",
                student.get("batch") or "",
                profile.get("cgpa") if profile.get("cgpa") is not None else "",
                profile.get("current_semester") or "",
                top_career,
                conf_pct,
                readiness_str,
                flag_labels or "None",
                enrolled_labels or "None",
            ]
        )
        row_count += 1
    return buf.getvalue().encode("utf-8"), row_count


@router.post(
    "/reports",
    status_code=202,
    dependencies=[require_perm(Permission.COUNSELOR_REPORT), require_roles(Role.COUNSELOR)],
)
async def create_report(
    payload: CounselorReportCreate,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    students = await counselor_service.assigned_students(db, user["id"])
    if payload.student_id:
        await counselor_service.assert_counselor_can_access(db, user["id"], payload.student_id)
        selected = [payload.student_id]
    elif payload.batch and payload.batch.upper() == "ALL":
        selected = [str(item["_id"]) for item in students]
        if not selected:
            raise NotFound("No assigned students found.")
    elif payload.batch:
        selected = [str(item["_id"]) for item in students if item.get("batch") == payload.batch]
        if not selected:
            raise NotFound("No assigned students in this batch.")
    else:
        selected = [str(item["_id"]) for item in students]
        if not selected:
            raise ValidationFailed("A student_id or assigned batch is required.")

    now = datetime.now(UTC)
    document: dict[str, Any] = {
        "created_by": user["id"],
        "type": payload.type,
        "format": payload.format,
        "student_ids": selected,
        "batch": payload.batch,
        "status": "queued",
        "created_at": now,
    }
    document["_id"] = (await db.reports.insert_one(document)).inserted_id

    if payload.format == "csv":
        content, row_count = await _build_progress_csv(db, selected)
        slug = "all-students" if (not payload.student_id and (not payload.batch or payload.batch.upper() == "ALL")) else (payload.student_id or payload.batch or "report")
        filename = f"{payload.type}-{slug}.csv"
        await db.reports.update_one(
            {"_id": document["_id"]},
            {
                "$set": {
                    "status": "completed",
                    "content": content,
                    "content_type": "text/csv; charset=utf-8",
                    "filename": filename,
                    "row_count": row_count,
                    "completed_at": datetime.now(UTC),
                }
            },
        )
        return {"id": str(document["_id"]), "status": "completed", "row_count": row_count}

    generate_counselor_report.apply_async(
        args=[str(document["_id"]), payload.type, payload.format, selected, payload.batch]
    )
    return {"id": str(document["_id"]), "status": "queued"}


@router.get(
    "/reports/{report_id}/download",
    dependencies=[require_perm(Permission.COUNSELOR_REPORT), require_roles(Role.COUNSELOR)],
)
async def download_report(
    report_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    report = await db.reports.find_one({"_id": _object_id(report_id), "created_by": user["id"]})
    if report is None:
        raise NotFound("Report not found.")
    if report.get("status") != "completed" or not report.get("content"):
        return {"id": report_id, "status": report.get("status", "queued")}
    return Response(
        content=report["content"],
        media_type=report.get("content_type", "application/octet-stream"),
        headers={
            "Content-Disposition": f'attachment; filename="{report.get("filename", "report.csv")}"'
        },
    )


@router.get(
    "/reports/{report_id}/status",
    dependencies=[require_perm(Permission.COUNSELOR_REPORT), require_roles(Role.COUNSELOR)],
)
async def report_status(
    report_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    report = await db.reports.find_one(
        {"_id": _object_id(report_id), "created_by": user["id"]}, {"status": 1, "row_count": 1}
    )
    if report is None:
        raise NotFound("Report not found.")
    return {
        "id": report_id,
        "status": report.get("status", "queued"),
        "row_count": report.get("row_count"),
    }


async def _update_flag(
    db: AsyncIOMotorDatabase, flag_id: str, counselor_id: str, status_value: str
):
    flag = await db.risk_flags.find_one({"_id": _object_id(flag_id)})
    if flag is None:
        raise NotFound("Risk flag not found.")
    await counselor_service.assert_counselor_can_access(db, counselor_id, flag["student_id"])
    await db.risk_flags.update_one(
        {"_id": flag["_id"]}, {"$set": {"status": status_value, "resolved_by": counselor_id}}
    )
    flag.update({"status": status_value, "resolved_by": counselor_id})
    return serialize(flag)


async def _assigned_counselors(db: AsyncIOMotorDatabase, student_id: str) -> list[str]:
    student = await db.users.find_one({"_id": _object_id(student_id)})
    assignments = [item async for item in db.counselor_assignments.find({"active": True})]
    return list(
        dict.fromkeys(
            item["counselor_id"]
            for item in assignments
            if (item.get("scope") == "student" and item.get("student_id") == student_id)
            or (item.get("scope") == "batch" and item.get("batch") == (student or {}).get("batch"))
            or (
                item.get("scope") == "department"
                and item.get("department") == (student or {}).get("department")
            )
        )
    )


@router.get("/my-counselor")
async def get_my_counselor(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    student_id = user["id"]
    counselor_ids = await _assigned_counselors(db, student_id)
    if not counselor_ids:
        email = user.get("email", "").lower()
        batch_key = user.get("batch")
        if not batch_key and len(email) >= 3 and email[0] == "f" and email[1:3].isdigit():
            batch_key = f"20{email[1:3]}"
        if batch_key:
            assignment = await db.counselor_assignments.find_one({
                "$or": [{"batch": str(batch_key)}, {"batch": f"F{str(batch_key)[-2:]}"}],
                "active": True,
            })
            if assignment:
                counselor_ids = [assignment["counselor_id"]]

    if not counselor_ids:
        default_counselor = await db.users.find_one({"role": "counselor", "is_active": True})
        if default_counselor:
            counselor_ids = [str(default_counselor["_id"])]

    if not counselor_ids:
        return {"assigned": False, "counselor": None}

    counselor = await db.users.find_one({"_id": _object_id(counselor_ids[0]), "is_active": True})
    if not counselor:
        return {"assigned": False, "counselor": None}

    return {
        "assigned": True,
        "counselor": {
            "id": str(counselor["_id"]),
            "full_name": counselor.get("full_name", "Academic Counselor"),
            "email": counselor.get("email"),
            "department": counselor.get("department", "Computer Science"),
            "office_location": counselor.get("office_location", "Academic Advising Center, Block B"),
            "office_hours": counselor.get("office_hours", "Mon-Thu: 10:00 AM - 1:00 PM, 2:30 PM - 4:00 PM"),
            "meeting_link": counselor.get("meeting_link", f"mailto:{counselor.get('email')}?subject=Academic%20Counseling%20Guidance%20Session"),
        },
    }


def _object_id(value: str):
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid identifier.") from exc
