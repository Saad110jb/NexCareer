from __future__ import annotations

import asyncio

from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.services.syllabus_service import parse_and_index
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