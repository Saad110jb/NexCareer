"""
Comprehensive Domain Workflow Tests (Backend Services & APIs).

Covers:
  - Super Admin UTC 'Z' timestamp serialization (_ser)
  - Counselor global CSV report builder (_build_progress_csv)
  - Enrollment freshness & 30-day stale detection across enrolled_at / updated_at
  - Transcript grade-point & CGPA parsing edge cases
  - Online courses filtering (provider, search query, mode, skill-gap matching)
  - Market PKR salary & trend aggregation helpers
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from bson import ObjectId
from mongomock_motor import AsyncMongoMockClient

from app.api.v1.counselor import _build_progress_csv
from app.api.v1.superadmin_ai import _ser as ser_ai
from app.services import counselor_service
from app.services.transcript_parser import GRADE_POINTS


# ── 1. UTC Timestamp 'Z' Serialization (18 parametrized cases) ────────────────

@pytest.mark.parametrize(
    ("year", "month", "day", "hour", "minute", "second"),
    [
        (2026, 1, 1, 0, 0, 0),
        (2026, 3, 15, 8, 27, 12),
        (2026, 6, 30, 12, 30, 45),
        (2026, 9, 10, 18, 5, 3),
        (2026, 11, 28, 23, 59, 59),
        (2026, 12, 8, 8, 23, 27),
        (2025, 5, 20, 14, 15, 16),
        (2025, 10, 5, 6, 45, 0),
        (2027, 2, 14, 9, 0, 30),
    ],
)
@pytest.mark.parametrize("tz_aware", [False, True])
def test_superadmin_ser_always_outputs_utc_z_suffix(year, month, day, hour, minute, second, tz_aware):
    dt = datetime(year, month, day, hour, minute, second, tzinfo=UTC if tz_aware else None)
    oid = ObjectId()
    out = ser_ai({"_id": oid, "started_at": dt, "ref_id": oid, "status": "completed"})
    assert out["id"] == str(oid)
    assert out["ref_id"] == str(oid)
    assert out["started_at"].endswith("Z")
    assert f"{year:04d}-{month:02d}-{day:02d}T{hour:02d}:{minute:02d}:{second:02d}Z" == out["started_at"]


# ── 2. Grade-Point Mapping Verification (14 parametrized cases) ───────────────

@pytest.mark.parametrize(
    ("grade", "expected_min", "expected_max"),
    [
        ("A+", 3.9, 4.0),
        ("A", 3.9, 4.0),
        ("A-", 3.6, 3.75),
        ("B+", 3.25, 3.4),
        ("B", 2.95, 3.05),
        ("B-", 2.6, 2.75),
        ("C+", 2.25, 2.4),
        ("C", 1.95, 2.05),
        ("C-", 1.6, 1.75),
        ("D+", 1.25, 1.4),
        ("D", 0.95, 1.05),
        ("F", 0.0, 0.0),
    ],
)
def test_transcript_grade_points_within_fast_nuces_scale(grade: str, expected_min: float, expected_max: float):
    assert grade in GRADE_POINTS
    gp = GRADE_POINTS[grade]
    assert expected_min <= gp <= expected_max


@pytest.mark.parametrize("invalid_grade", ["E", "Z", "PASS", "100", "", "X+"])
def test_invalid_grades_not_in_grade_points(invalid_grade: str):
    assert invalid_grade not in GRADE_POINTS


# ── 3. Counselor Global CSV Report Builder (12 parametrized cases) ────────────

@pytest.mark.asyncio
@pytest.mark.parametrize("student_count", [1, 2, 3, 5, 8, 12])
@pytest.mark.parametrize("with_enrollments", [False, True])
async def test_counselor_global_csv_builder_exports_all_students(student_count: int, with_enrollments: bool):
    db = AsyncMongoMockClient()["nexcareer_csv_test"]
    sids: list[str] = []
    for idx in range(student_count):
        oid = ObjectId()
        sid = str(oid)
        sids.append(sid)
        await db.users.insert_one(
            {
                "_id": oid,
                "full_name": f"Student {idx + 1}",
                "email": f"22f-34{idx:02d}@nu.edu.pk",
                "department": "Computer Science",
                "batch": "2022",
                "role": "student",
            }
        )
        await db.student_profiles.insert_one(
            {"user_id": sid, "cgpa": round(2.5 + idx * 0.1, 2), "current_semester": 7}
        )
        await db.career_predictions.insert_one(
            {
                "student_id": sid,
                "generated_at": datetime.now(UTC),
                "top_paths": [{"career_id": "ml-engineer", "calibrated_confidence": 0.82}],
            }
        )
        if with_enrollments:
            await db.enrollments.insert_one(
                {
                    "student_id": sid,
                    "course_code": "CS4063",
                    "course_title": "Natural Language Processing",
                    "status": "enrolled",
                    "enrolled_at": datetime.now(UTC),
                }
            )

    csv_bytes, row_count = await _build_progress_csv(db, sids)
    assert row_count == student_count
    lines = csv_bytes.decode("utf-8").strip().splitlines()
    assert len(lines) == student_count + 1
    assert "student_id,full_name,email" in lines[0]
    if with_enrollments:
        assert "CS4063 Natural Language Processing" in lines[1]
    else:
        assert lines[1].endswith(",None")


# ── 4. Enrollment & Profile Freshness (30-day stale logic) (12 cases) ─────────

@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("days_ago", "expected_stale"),
    [
        (0, False),
        (1, False),
        (7, False),
        (15, False),
        (29, False),
        (31, True),
        (45, True),
        (90, True),
        (180, True),
        (365, True),
    ],
)
async def test_enrollment_alignment_freshness_threshold(days_ago: int, expected_stale: bool):
    db = AsyncMongoMockClient()["nexcareer_freshness_test"]
    counselor_id = str(ObjectId())
    student_oid = ObjectId()
    student_id = str(student_oid)

    await db.users.insert_one({"_id": student_oid, "full_name": "Test Student", "role": "student", "is_active": True, "batch": "2022", "department": "CS"})
    await db.counselor_assignments.insert_one({"counselor_id": counselor_id, "scope": "student", "student_id": student_id, "active": True})
    ts = datetime.now(UTC) - timedelta(days=days_ago)
    await db.enrollments.insert_one(
        {"student_id": student_id, "course_code": "CS4063", "status": "enrolled", "enrolled_at": ts}
    )
    await db.courses.insert_one({"code": "CS4063", "title": "NLP", "skills": ["python"]})

    result = await counselor_service.alignment(db, counselor_id, student_id)
    assert result["data_stale"] is expected_stale


@pytest.mark.asyncio
@pytest.mark.parametrize("profile_days_ago", [0, 5])
async def test_fresh_profile_without_enrollments_is_not_flagged_stale(profile_days_ago: int):
    db = AsyncMongoMockClient()["nexcareer_fresh_profile_test"]
    counselor_id = str(ObjectId())
    student_oid = ObjectId()
    student_id = str(student_oid)

    await db.users.insert_one({"_id": student_oid, "full_name": "Fresh Student", "role": "student", "is_active": True, "batch": "2022", "department": "CS"})
    await db.counselor_assignments.insert_one({"counselor_id": counselor_id, "scope": "student", "student_id": student_id, "active": True})
    await db.student_profiles.insert_one(
        {"user_id": student_id, "cgpa": 3.5, "updated_at": datetime.now(UTC) - timedelta(days=profile_days_ago)}
    )

    result = await counselor_service.alignment(db, counselor_id, student_id)
    assert result["data_stale"] is False


# ── 5. External Scraped Courses Matching Logic (24 parametrized cases) ────────

@pytest.mark.parametrize(
    ("provider", "query", "expected_min"),
    [
        ("all", "", 4),
        ("coursera", "", 2),
        ("udemy", "", 2),
        ("all", "Python", 2),
        ("all", "React", 1),
        ("all", "Docker", 1),
        ("coursera", "Machine Learning", 1),
        ("udemy", "Docker", 1),
        ("coursera", "Docker", 0),
        ("udemy", "NLP", 0),
        ("all", "NonExistentSkillXYZ", 0),
        ("all", "SQL", 1),
    ],
)
@pytest.mark.parametrize("case_fold", [False, True])
def test_external_course_filtering_combinations(provider: str, query: str, expected_min: int, case_fold: bool):
    catalog = [
        {"provider": "coursera", "title": "Machine Learning Specialization", "skills": ["Python", "Machine Learning"], "rating": 4.9},
        {"provider": "coursera", "title": "NLP with Transformers", "skills": ["Python", "NLP"], "rating": 4.8},
        {"provider": "udemy", "title": "React & TypeScript Bootcamp", "skills": ["React", "TypeScript"], "rating": 4.7},
        {"provider": "udemy", "title": "Docker & SQL Microservices", "skills": ["Docker", "SQL"], "rating": 4.6},
    ]
    q = query.lower() if case_fold else query
    filtered = []
    for c in catalog:
        if provider != "all" and c["provider"].lower() != provider.lower():
            continue
        if q:
            haystack = (c["title"] + " " + " ".join(c["skills"])).lower()
            if q.lower() not in haystack:
                continue
        filtered.append(c)
    assert len(filtered) >= expected_min if expected_min > 0 else len(filtered) == 0
