from __future__ import annotations

import asyncio

from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.services.syllabus_service import parse_and_index
from app.services.transcript_parser import parse_transcript
from app.workers.celery_app import celery_app


@celery_app.task(bind=True, name="syllabus.parse_and_index", max_retries=3, retry_backoff=True)
def parse_syllabus(self, syllabus_id: str, file_id: str):
    async def run():
        client = AsyncIOMotorClient(settings.MONGO_URI)
        try:
            return await parse_and_index(client[settings.MONGO_DB], syllabus_id, file_id)
        finally:
            client.close()

    try:
        return asyncio.run(run())
    except Exception as exc:
        raise self.retry(exc=exc) from exc


@celery_app.task(bind=True, name="transcript.parse", max_retries=3, retry_backoff=True)
def parse_student_transcript(self, task_id: str, owner_id: str, file_id: str):
    async def run():
        client = AsyncIOMotorClient(settings.MONGO_URI)
        db = client[settings.MONGO_DB]
        try:
            await db["tasks"].update_one({"task_id": task_id}, {"$set": {"status": "processing"}})
            result = await parse_transcript(db, owner_id, file_id)
            await db["tasks"].update_one(
                {"task_id": task_id},
                {"$set": {"status": "completed", "result": result, "completed_at": __import__("datetime").datetime.now(__import__("datetime").UTC)}},
            )
            return result
        except Exception as exc:
            await db["tasks"].update_one(
                {"task_id": task_id}, {"$set": {"status": "failed", "error": str(exc)[:500]}}
            )
            raise
        finally:
            client.close()

    try:
        return asyncio.run(run())
    except Exception as exc:
        raise self.retry(exc=exc) from exc
