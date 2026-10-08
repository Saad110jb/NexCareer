from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.deps import get_current_user, get_db
from app.core.errors import NotFound, ValidationFailed
from app.core.rbac import Role, require_roles
from app.services.learning_path_service import serialize

router = APIRouter(tags=["enrollments"])

student_only = [require_roles(Role.STUDENT)]
admin_only = [require_roles(Role.ADMIN, Role.SUPER_ADMIN)]
counselor_only = [require_roles(Role.COUNSELOR)]


async def _resolve_course(db: AsyncIOMotorDatabase, course_id: str) -> dict[str, Any]:
    course = None
    if ObjectId.is_valid(course_id):
        course = await db.courses.find_one({"_id": ObjectId(course_id), "deleted_at": None})
    if not course:
        course = await db.courses.find_one({"code": course_id.strip().upper(), "deleted_at": None})
    if not course:
        raise NotFound("Course not found.")
    return course


# ── Student Endpoints ────────────────────────────────────────────────────────


@router.post("/enrollments/{course_id}/enroll", dependencies=student_only, status_code=status.HTTP_201_CREATED)
async def enroll_course(
    course_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    course = await _resolve_course(db, course_id)
    student_id = user["id"]

    # Check if already enrolled
    existing = await db.enrollments.find_one({
        "student_id": student_id,
        "$or": [{"course_id": str(course["_id"])}, {"course_code": course.get("code")}],
        "status": {"$ne": "dropped"},
    })
    if existing:
        raise ValidationFailed(f"Already enrolled in {course.get('code')}.")

    # Check seat capacity
    seats_total = course.get("seats_total") or 0
    seats_taken = course.get("seats_taken") or 0
    if seats_total > 0 and seats_taken >= seats_total:
        raise ValidationFailed(f"Course {course.get('code')} is full ({seats_taken}/{seats_total} seats taken).")

    profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
    student_name = user.get("full_name") or user.get("email", "Student")
    student_email = user.get("email", "")
    roll_no = (
        profile.get("roll_number")
        or user.get("roll_number")
        or (student_email.split("@")[0].upper() if student_email else "STU-001")
    )
    dept = user.get("department") or profile.get("department", "Computer Science")
    batch = user.get("batch") or profile.get("batch", "")
    sem = profile.get("current_semester") or 1

    now = datetime.now(UTC)
    enrollment = {
        "student_id": student_id,
        "student_name": student_name,
        "student_email": student_email,
        "roll_number": roll_no,
        "department": dept,
        "batch": batch,
        "semester": sem,
        "course_id": str(course["_id"]),
        "course_code": course.get("code"),
        "course_title": course.get("title"),
        "credit_hours": course.get("credit_hours", 3),
        "status": "enrolled",
        "enrolled_at": now,
        "imported_at": now,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.enrollments.insert_one(enrollment)
    enrollment["_id"] = res.inserted_id

    new_seats = seats_taken + 1
    new_status = "seats_full" if (seats_total > 0 and new_seats >= seats_total) else course.get("status", "offered")
    await db.courses.update_one(
        {"_id": course["_id"]},
        {"$set": {"seats_taken": new_seats, "status": new_status, "updated_at": now}},
    )

    return {
        "success": True,
        "message": f"Successfully enrolled in {course.get('code')} - {course.get('title')}",
        "seats_taken": new_seats,
        "seats_total": seats_total,
        "enrollment": serialize(enrollment),
    }


@router.post("/enrollments/{course_id}/drop", dependencies=student_only)
async def drop_course(
    course_id: str,
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    course = await _resolve_course(db, course_id)
    student_id = user["id"]

    existing = await db.enrollments.find_one({
        "student_id": student_id,
        "$or": [{"course_id": str(course["_id"])}, {"course_code": course.get("code")}],
        "status": {"$ne": "dropped"},
    })
    if not existing:
        raise NotFound("No active enrollment found for this course.")

    await db.enrollments.delete_one({"_id": existing["_id"]})
    now = datetime.now(UTC)
    new_seats = max(0, (course.get("seats_taken") or 1) - 1)
    await db.courses.update_one(
        {"_id": course["_id"]},
        {"$set": {"seats_taken": new_seats, "status": "offered", "updated_at": now}},
    )

    return {
        "success": True,
        "message": f"Successfully dropped {course.get('code')}.",
        "seats_taken": new_seats,
        "seats_total": course.get("seats_total") or 0,
    }


@router.get("/enrollments/my", dependencies=student_only)
async def my_enrollments(
    user=Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    student_id = user["id"]
    records = await db.enrollments.find({
        "student_id": student_id,
        "status": {"$ne": "dropped"},
    }).sort("enrolled_at", -1).to_list(100)

    # Attach current course details
    codes = [r.get("course_code") for r in records if r.get("course_code")]
    courses_map = {}
    if codes:
        async for c in db.courses.find({"code": {"$in": codes}, "deleted_at": None}):
            courses_map[c.get("code")] = c

    items = []
    for r in records:
        c = courses_map.get(r.get("course_code"), {})
        item = serialize(r)
        item["course_details"] = {
            "department": c.get("department", r.get("department")),
            "credit_hours": c.get("credit_hours", r.get("credit_hours", 3)),
            "status": c.get("status", "offered"),
            "seats_taken": c.get("seats_taken", 0),
            "seats_total": c.get("seats_total", 0),
        }
        items.append(item)

    return {"items": items, "total": len(items)}


# ── University Admin Endpoints ───────────────────────────────────────────────


@router.get("/admin/courses/{course_id}/enrollments", dependencies=admin_only)
async def course_enrollments(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    course = await _resolve_course(db, course_id)
    c_id_str = str(course["_id"])
    c_code = course.get("code")

    students = await db.enrollments.find({
        "$or": [{"course_id": c_id_str}, {"course_code": c_code}],
        "status": {"$ne": "dropped"},
    }).sort("enrolled_at", -1).to_list(500)

    return {
        "course": {
            "id": c_id_str,
            "code": c_code,
            "title": course.get("title"),
            "department": course.get("department"),
            "credit_hours": course.get("credit_hours", 3),
            "seats_total": course.get("seats_total", 0),
            "seats_taken": course.get("seats_taken", 0),
            "status": course.get("status", "offered"),
        },
        "students": [serialize(s) for s in students],
        "total": len(students),
    }


@router.get("/admin/courses/{course_id}/export", dependencies=admin_only)
async def export_course_roster_csv(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    course = await _resolve_course(db, course_id)
    c_id_str = str(course["_id"])
    c_code = course.get("code")

    students = await db.enrollments.find({
        "$or": [{"course_id": c_id_str}, {"course_code": c_code}],
        "status": {"$ne": "dropped"},
    }).sort("enrolled_at", -1).to_list(1000)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Course Code",
        "Course Title",
        "Student Name",
        "Roll Number",
        "Student Email",
        "Department",
        "Batch",
        "Semester",
        "Enrolled Date",
    ])
    for s in students:
        enrolled_dt = s.get("enrolled_at")
        enrolled_str = enrolled_dt.strftime("%Y-%m-%d %H:%M:%S") if isinstance(enrolled_dt, datetime) else str(enrolled_dt or "")
        writer.writerow([
            c_code,
            course.get("title", ""),
            s.get("student_name", ""),
            s.get("roll_number", ""),
            s.get("student_email", ""),
            s.get("department", ""),
            s.get("batch", ""),
            s.get("semester", ""),
            enrolled_str,
        ])

    output.seek(0)
    filename = f"course-roster-{c_code}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/admin/enrollments/export", dependencies=admin_only)
async def export_all_enrollments_csv(
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    enrollments = await db.enrollments.find({
        "status": {"$ne": "dropped"},
    }).sort([("course_code", 1), ("enrolled_at", -1)]).to_list(5000)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Course Code",
        "Course Title",
        "Student Name",
        "Roll Number",
        "Student Email",
        "Department",
        "Batch",
        "Semester",
        "Credit Hours",
        "Enrolled Date",
    ])
    for s in enrollments:
        enrolled_dt = s.get("enrolled_at")
        enrolled_str = enrolled_dt.strftime("%Y-%m-%d %H:%M:%S") if isinstance(enrolled_dt, datetime) else str(enrolled_dt or "")
        writer.writerow([
            s.get("course_code", ""),
            s.get("course_title", ""),
            s.get("student_name", ""),
            s.get("roll_number", ""),
            s.get("student_email", ""),
            s.get("department", ""),
            s.get("batch", ""),
            s.get("semester", ""),
            s.get("credit_hours", 3),
            enrolled_str,
        ])

    output.seek(0)
    filename = "all-university-course-enrollments.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ── Counselor Endpoints ──────────────────────────────────────────────────────


@router.get("/counselor/students/{student_id}/enrollments", dependencies=counselor_only)
async def counselor_student_enrollments(
    student_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    records = await db.enrollments.find({
        "student_id": student_id,
        "status": {"$ne": "dropped"},
    }).sort("enrolled_at", -1).to_list(100)

    return {"items": [serialize(r) for r in records], "total": len(records)}
