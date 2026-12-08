from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from bson import ObjectId

from app.core.errors import Forbidden, NotFound, ValidationFailed
from app.core.security import decrypt_field, encrypt_field
from app.services.learning_path_service import merge_overrides, serialize


def _oid(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid student identifier.") from exc


async def assert_counselor_can_access(
    db: Any, counselor_id: str, student_id: str
) -> dict[str, Any]:
    student = await db.users.find_one(
        {"_id": _oid(student_id), "role": "student", "is_active": True}
    )
    if student is None:
        raise NotFound("Student not found.")
    assignments = [
        item
        async for item in db.counselor_assignments.find(
            {"counselor_id": counselor_id, "active": True}
        )
    ]
    allowed = any(
        (item.get("scope") == "student" and item.get("student_id") == student_id)
        or (item.get("scope") == "batch" and item.get("batch") == student.get("batch"))
        or (
            item.get("scope") == "department"
            and item.get("department") == student.get("department")
        )
        for item in assignments
    )
    if not allowed:
        raise Forbidden("Counselor is not assigned to this student.")
    return student


async def assigned_students(db: Any, counselor_id: str) -> list[dict[str, Any]]:
    assignments = [
        item
        async for item in db.counselor_assignments.find(
            {"counselor_id": counselor_id, "active": True}
        )
    ]
    clauses = []
    for assignment in assignments:
        if assignment.get("scope") == "student":
            clauses.append({"_id": _oid(assignment["student_id"])})
        elif assignment.get("scope") == "batch":
            clauses.append({"batch": assignment["batch"]})
        elif assignment.get("scope") == "department":
            clauses.append({"department": assignment["department"]})
    if not clauses:
        return []
    students = [
        item async for item in db.users.find({"role": "student", "is_active": True, "$or": clauses})
    ]
    deduped = {str(item["_id"]): item for item in students}
    return list(deduped.values())


async def overview(db: Any, counselor_id: str, student_id: str) -> dict[str, Any]:
    student = await assert_counselor_can_access(db, counselor_id, student_id)
    profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
    prediction = await db.career_predictions.find_one(
        {"student_id": student_id, "is_current": True}
    )
    gap = await db.skill_gap_reports.find_one({"student_id": student_id, "is_current": True})
    recommendation = await db.recommendations.find_one(
        {"student_id": student_id, "is_current": True}
    )
    risks = [
        item async for item in db.risk_flags.find({"student_id": student_id, "status": "open"})
    ]
    assessments = [
        item
        async for item in db.assessments.find({"student_id": student_id})
        .sort("started_at", -1)
        .limit(20)
    ]
    try:
        oid_student = _oid(student_id)
        student_id_query = {"$in": [student_id, oid_student]}
    except Exception:
        student_id_query = student_id

    notes = [
        item
        async for item in db.student_notes.find(
            {"student_id": student_id_query}
        )
        .sort("created_at", -1)
        .limit(50)
    ]
    for note in notes:
        content = note.get("body") or note.get("content", "")
        if note.get("visibility") == "counselor_only" and content:
            try:
                content = decrypt_field(content)
            except Exception:
                pass
        note["body"] = content
        note["content"] = content
    overrides = [
        item
        async for item in db.recommendation_overrides.find(
            {"student_id": student_id, "status": "active"}
        ).sort("version", 1)
    ]
    effective, orphaned = merge_overrides((recommendation or {}).get("items", []), overrides)
    sid_candidates: list[Any] = [student_id]
    if ObjectId.is_valid(student_id):
        sid_candidates.append(ObjectId(student_id))
    enrollments = [
        item
        async for item in db.enrollments.find(
            {"student_id": {"$in": sid_candidates}, "status": {"$ne": "dropped"}}
        ).sort("enrolled_at", -1)
    ]
    return serialize(
        {
            "student": {
                "id": str(student["_id"]),
                "full_name": student.get("full_name"),
                "email": student.get("email"),
                "batch": student.get("batch"),
                "department": student.get("department"),
            },
            "profile": profile,
            "prediction": prediction,
            "gap": gap,
            "recommendations": {
                "id": str(recommendation["_id"]) if recommendation else None,
                "items": effective,
                "orphaned_overrides": orphaned,
            },
            "risk_flags": risks,
            "assessments": assessments,
            "notes": notes,
            "enrollments": enrollments,
        }
    )


async def alignment(db: Any, counselor_id: str, student_id: str) -> dict[str, Any]:
    await assert_counselor_can_access(db, counselor_id, student_id)
    gap = await db.skill_gap_reports.find_one({"student_id": student_id, "is_current": True}) or {}
    required = {
        str(item.get("skill_id")) for item in gap.get("required", []) if item.get("gap", 0) > 0
    }
    enrollments = [item async for item in db.enrollments.find({"student_id": student_id})]
    codes = [item.get("course_code") for item in enrollments if item.get("course_code")]
    courses = await db.courses.find({"code": {"$in": codes}}).to_list(length=500) if codes else []
    course_by_code = {item["code"]: item for item in courses}
    rows = []
    scores = []
    for enrollment in enrollments:
        course = course_by_code.get(enrollment.get("course_code"), {})
        skills = {str(value) for value in course.get("skill_ids", [])}
        similarity = len(required & skills) / max(1, len(required))
        scores.append(similarity)
        rows.append(
            {
                "course_code": enrollment.get("course_code"),
                "course_title": course.get(
                    "title", enrollment.get("course_code", "Unknown course")
                ),
                "similarity": similarity,
                "label": "supports"
                if similarity >= 0.45
                else "neutral"
                if similarity >= 0.25
                else "misaligned",
            }
        )
    latest_enrollment = await db.enrollments.find_one(
        {"student_id": student_id}, sort=[("enrolled_at", -1), ("imported_at", -1)]
    )
    profile_doc = await db.student_profiles.find_one(
        {"$or": [{"user_id": student_id}, {"student_id": student_id}]}
    )
    candidates: list[datetime] = []
    for raw_dt in (
        (latest_enrollment or {}).get("enrolled_at"),
        (latest_enrollment or {}).get("imported_at"),
        (profile_doc or {}).get("transcript_uploaded_at"),
        (profile_doc or {}).get("updated_at"),
    ):
        if isinstance(raw_dt, datetime):
            candidates.append(raw_dt if raw_dt.tzinfo is not None else raw_dt.replace(tzinfo=UTC))
    freshness = max(candidates) if candidates else None
    return {
        "student_id": student_id,
        "alignment_score": 100 * sum(scores) / max(1, len(scores)),
        "courses": rows,
        "last_import_at": freshness.isoformat() if isinstance(freshness, datetime) else None,
        "data_stale": (
            freshness is not None and datetime.now(UTC) - freshness > timedelta(days=30)
        )
        or (freshness is None and len(rows) > 0),
    }


async def create_override(
    db: Any, counselor_id: str, student_id: str, values: dict[str, Any]
) -> dict[str, Any]:
    await assert_counselor_can_access(db, counselor_id, student_id)
    recommendation = await db.recommendations.find_one(
        {
            "_id": _oid(values["recommendation_id"]),
            "student_id": student_id,
        }
    )
    if recommendation is None:
        raise NotFound("Recommendation not found for this student.")
    item_ref = values["item_ref"]
    query = {"student_id": student_id, "item_ref": item_ref, "status": "active"}
    previous = await db.recommendation_overrides.find_one(query, sort=[("version", -1)])
    version = int(previous.get("version", 0)) + 1 if previous else 1
    if previous:
        await db.recommendation_overrides.update_one(
            {"_id": previous["_id"]}, {"$set": {"status": "superseded"}}
        )
    document = values | {
        "student_id": student_id,
        "counselor_id": counselor_id,
        "version": version,
        "status": "active",
        "created_at": datetime.now(UTC),
    }
    document["_id"] = (await db.recommendation_overrides.insert_one(document)).inserted_id
    return serialize(document)


async def add_note(
    db: Any,
    counselor_id: str,
    student_id: str,
    body: str,
    visibility: str,
    tags: list[str],
    action_items: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    await assert_counselor_can_access(db, counselor_id, student_id)
    norm_vis = "shared" if visibility in ("shared", "shared_with_student") else "counselor_only"
    stored_body = encrypt_field(body) if norm_vis == "counselor_only" else body
    items = list(action_items or [])
    for idx, item in enumerate(items):
        if not item.get("id"):
            item["id"] = f"act-{uuid4().hex[:6]}"
        if "completed" not in item:
            item["completed"] = False
    document = {
        "student_id": student_id,
        "counselor_id": counselor_id,
        "body": stored_body,
        "visibility": norm_vis,
        "tags": tags,
        "action_items": items,
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC),
    }
    document["_id"] = (await db.student_notes.insert_one(document)).inserted_id
    response_doc = dict(document)
    response_doc["body"] = body
    return serialize(response_doc)


async def scan_student_risks(db: Any, student_id: str) -> list[dict[str, Any]]:
    student = await db.users.find_one(
        {"_id": _oid(student_id), "role": "student", "is_active": True}
    )
    if student is None:
        raise NotFound("Student not found.")
    profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
    gap = await db.skill_gap_reports.find_one({"student_id": student_id, "is_current": True}) or {}
    assessments = await db.assessments.count_documents(
        {"student_id": student_id, "status": "graded"}
    )
    now = datetime.now(UTC)
    updated = profile.get("updated_at")
    if isinstance(updated, datetime):
        updated = updated.replace(tzinfo=UTC) if updated.tzinfo is None else updated.astimezone(UTC)
    definitions = []
    cgpa = profile.get("cgpa")
    if cgpa is not None and float(cgpa) < 2.5:
        definitions.append(("low_performance", "high", {"cgpa": cgpa}))
    if gap and float(gap.get("coverage_pct", 100)) < 40:
        definitions.append(("high_skill_gap", "high", {"coverage_pct": gap.get("coverage_pct")}))
    if not assessments and updated and now - updated > timedelta(days=30):
        definitions.append(("no_assessment", "med", {"profile_updated_at": updated.isoformat()}))
    if not updated or now - updated > timedelta(days=120):
        definitions.append(
            (
                "stale_profile",
                "med",
                {"profile_updated_at": updated.isoformat() if updated else None},
            )
        )
    counselors = await _assigned_counselors(db, student)
    active_types = {kind for kind, _severity, _details in definitions}
    current = [
        item async for item in db.risk_flags.find({"student_id": student_id, "status": "open"})
    ]
    for flag in current:
        flag_types = set(flag.get("types", []))
        if flag_types and not flag_types.intersection(active_types):
            await db.risk_flags.update_one(
                {"_id": flag["_id"]}, {"$set": {"status": "resolved", "resolved_by": "risk_scan"}}
            )
    result = []
    for kind, severity, details in definitions:
        existing = await db.risk_flags.find_one(
            {"student_id": student_id, "types": kind, "status": "open"}
        )
        if existing:
            await db.risk_flags.update_one(
                {"_id": existing["_id"]},
                {"$set": {"details": details, "counselor_ids": counselors}},
            )
            existing.update({"details": details, "counselor_ids": counselors})
            result.append(serialize(existing))
            continue
        document = {
            "student_id": student_id,
            "counselor_ids": counselors,
            "types": [kind],
            "severity": severity,
            "score": {"low": 30, "med": 50, "high": 70}[severity],
            "details": details,
            "status": "open",
            "created_at": now,
        }
        document["_id"] = (await db.risk_flags.insert_one(document)).inserted_id
        result.append(serialize(document))
    return result


async def _assigned_counselors(db: Any, student: dict[str, Any]) -> list[str]:
    student_id = str(student["_id"])
    assignments = [item async for item in db.counselor_assignments.find({"active": True})]
    return list(
        dict.fromkeys(
            item["counselor_id"]
            for item in assignments
            if (item.get("scope") == "student" and item.get("student_id") == student_id)
            or (item.get("scope") == "batch" and item.get("batch") == student.get("batch"))
            or (
                item.get("scope") == "department"
                and item.get("department") == student.get("department")
            )
        )
    )


async def get_cohort_analytics(db: Any, counselor_id: str) -> dict[str, Any]:
    """Return batch at-risk screening metrics for all students assigned to the counselor."""
    students = await assigned_students(db, counselor_id)
    total = len(students)
    rows: list[dict[str, Any]] = []
    for s in students:
        sid = str(s.get("id") or s.get("_id"))
        profile = await db.student_profiles.find_one({"user_id": sid}) or {}
        gap = await db.skill_gap_reports.find_one({"student_id": sid}, sort=[("generated_at", -1)]) or {}
        open_flags = await db.risk_flags.count_documents({"student_id": sid, "status": "open"})
        align = await alignment(db, counselor_id, sid)

        cgpa = profile.get("cgpa")
        gap_pct = float(gap.get("coverage_pct", 0.0)) if gap else 0.0
        align_score = float(align.get("alignment_score", 0.0))
        has_enrollments = len(align.get("courses", [])) > 0

        reasons: list[str] = []
        if cgpa is not None and float(cgpa) < 2.5:
            reasons.append("CGPA < 2.50")
        if gap and gap_pct < 30.0:
            reasons.append("Gap Coverage < 30%")
        if has_enrollments and align_score < 40.0:
            reasons.append("Misaligned Enrollments")
        if open_flags > 0 and not reasons:
            reasons.append("Open Risk Flag")

        rows.append(
            {
                "id": sid,
                "full_name": s.get("full_name", sid),
                "batch": s.get("batch"),
                "department": s.get("department"),
                "cgpa": float(cgpa) if cgpa is not None else None,
                "current_semester": profile.get("current_semester"),
                "gap_coverage_pct": round(gap_pct, 1),
                "alignment_score": round(align_score, 1),
                "risk_flags_count": open_flags,
                "at_risk": len(reasons) > 0,
                "at_risk_reasons": reasons,
            }
        )

    # Sort highest risk first, then lowest CGPA
    rows.sort(
        key=lambda r: (
            -len(r["at_risk_reasons"]),
            r["cgpa"] if r["cgpa"] is not None else 9.99,
            r["gap_coverage_pct"],
        )
    )
    return {
        "total": total,
        "at_risk_count": sum(1 for r in rows if r["at_risk"]),
        "items": rows,
    }
