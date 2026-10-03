from __future__ import annotations

import asyncio
import csv
import io
from typing import Any

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.workers.celery_app import celery_app


def _pdf(lines: list[str]) -> bytes:
    def escape(value: str) -> str:
        return (
            value.encode("ascii", errors="replace")
            .decode()
            .replace("\\", "\\\\")
            .replace("(", "\\(")
            .replace(")", "\\)")
        )

    commands = ["BT /F1 10 Tf 48 760 Td"]
    for index, line in enumerate(lines[:45]):
        if index:
            commands.append("0 -15 Td")
        commands.append(f"({escape(line[:150])}) Tj")
    commands.append("ET")
    stream = "\n".join(commands).encode("ascii")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
    ]
    document = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for index, value in enumerate(objects, start=1):
        offsets.append(len(document))
        document.extend(f"{index} 0 obj\n".encode() + value + b"\nendobj\n")
    xref = len(document)
    document.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]:
        document.extend(f"{offset:010d} 00000 n \n".encode())
    document.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    )
    return bytes(document)


async def _create_report(
    db: Any,
    report_id: str,
    report_type: str,
    output_format: str,
    student_ids: list[str],
    batch: str | None,
):
    rows = []
    if report_type == "student_progress":
        for student_id in student_ids:
            student = await db.users.find_one({"_id": ObjectId(student_id)}) or {}
            profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
            gap = (
                await db.skill_gap_reports.find_one({"student_id": student_id, "is_current": True})
                or {}
            )
            rows.append(
                {
                    "student_id": student_id,
                    "name": student.get("full_name", ""),
                    "batch": student.get("batch", ""),
                    "cgpa": profile.get("cgpa", ""),
                    "profile_completeness": profile.get("profile_completeness", 0),
                    "gap_coverage_pct": gap.get("coverage_pct", ""),
                }
            )
    elif report_type == "risk_analysis":
        async for flag in db.risk_flags.find({"student_id": {"$in": student_ids}}).sort(
            "severity", -1
        ):
            rows.append(
                {
                    "student_id": flag.get("student_id"),
                    "types": ",".join(flag.get("types", [])),
                    "severity": flag.get("severity"),
                    "status": flag.get("status"),
                    "score": flag.get("score"),
                }
            )
    else:
        for student_id in student_ids:
            student = await db.users.find_one({"_id": ObjectId(student_id)}) or {}
            rows.append(
                {
                    "student_id": student_id,
                    "name": student.get("full_name", ""),
                    "batch": batch or student.get("batch", ""),
                    "department": student.get("department", ""),
                }
            )
    headers = list(dict.fromkeys(key for row in rows for key in row)) or ["status"]
    if output_format == "csv":
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)
        content = buffer.getvalue().encode("utf-8")
        content_type = "text/csv"
        filename = f"counselor-report-{report_id}.csv"
    else:
        lines = [report_type.replace("_", " ").title(), ", ".join(headers)]
        lines.extend(", ".join(str(row.get(key, "")) for key in headers) for row in rows)
        content = _pdf(lines)
        content_type = "application/pdf"
        filename = f"counselor-report-{report_id}.pdf"
    await db.reports.update_one(
        {"_id": ObjectId(report_id)},
        {
            "$set": {
                "status": "completed",
                "content": content,
                "content_type": content_type,
                "filename": filename,
                "row_count": len(rows),
            }
        },
    )
    return {"status": "completed", "row_count": len(rows)}


@celery_app.task(bind=True, max_retries=3, acks_late=True)
def generate_counselor_report(
    self,
    report_id: str,
    report_type: str,
    output_format: str,
    student_ids: list[str],
    batch: str | None,
):
    client: Any = AsyncIOMotorClient(settings.MONGO_URI)
    try:
        return asyncio.run(
            _create_report(
                client[settings.MONGO_DB], report_id, report_type, output_format, student_ids, batch
            )
        )
    except Exception as exc:
        raise self.retry(exc=exc, countdown=5 * (2**self.request.retries)) from exc
    finally:
        client.close()
