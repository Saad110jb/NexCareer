from __future__ import annotations

import asyncio

from bson import ObjectId
from mongomock_motor import AsyncMongoMockClient

from app.workers.tasks.counselor_reports import _create_report


def test_student_progress_report_generates_csv_and_pdf_artifacts():
    database = AsyncMongoMockClient()["counselor_reports"]
    student_id = ObjectId()
    csv_report_id = ObjectId()
    pdf_report_id = ObjectId()

    async def seed():
        await database.users.insert_one(
            {
                "_id": student_id,
                "full_name": "Jamie Student",
                "batch": "2025",
            }
        )
        await database.student_profiles.insert_one(
            {
                "user_id": str(student_id),
                "cgpa": 3.4,
                "profile_completeness": 80,
            }
        )
        await database.skill_gap_reports.insert_one(
            {
                "student_id": str(student_id),
                "is_current": True,
                "coverage_pct": 72,
            }
        )
        await database.reports.insert_one({"_id": csv_report_id, "status": "queued"})
        await database.reports.insert_one({"_id": pdf_report_id, "status": "queued"})

    asyncio.run(seed())

    async def generate():
        await _create_report(
            database, str(csv_report_id), "student_progress", "csv", [str(student_id)], None
        )
        await _create_report(
            database, str(pdf_report_id), "student_progress", "pdf", [str(student_id)], None
        )
        csv_doc = await database.reports.find_one({"_id": csv_report_id})
        pdf_doc = await database.reports.find_one({"_id": pdf_report_id})
        assert csv_doc["status"] == "completed"
        assert csv_doc["content_type"] == "text/csv"
        assert b"Jamie Student" in csv_doc["content"]
        assert pdf_doc["content"].startswith(b"%PDF-1.4")
        assert pdf_doc["content"].endswith(b"%%EOF")

    asyncio.run(generate())
