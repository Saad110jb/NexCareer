from __future__ import annotations

import asyncio
from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.services.counselor_service import scan_student_risks
from app.workers.celery_app import celery_app


async def _scan_all(db: Any) -> dict[str, int]:
    scanned = 0
    flags = 0
    async for student in db.users.find({"role": "student", "is_active": True}, {"_id": 1}):
        results = await scan_student_risks(db, str(student["_id"]))
        scanned += 1
        flags += len(results)
    return {"students_scanned": scanned, "open_flags": flags}


@celery_app.task(bind=True, max_retries=3, acks_late=True)
def risk_scan_all_students(self):
    client: Any = AsyncIOMotorClient(settings.MONGO_URI)
    try:
        return asyncio.run(_scan_all(client[settings.MONGO_DB]))
    except Exception as exc:
        raise self.retry(exc=exc, countdown=10 * (2**self.request.retries)) from exc
    finally:
        client.close()
