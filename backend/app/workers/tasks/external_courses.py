from __future__ import annotations

import asyncio
from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.services.external_course_service import refresh_provider_caches
from app.workers.celery_app import celery_app


@celery_app.task(bind=True, max_retries=3, acks_late=True)
def refresh_external_course_cache(self, skill_names: list[str], domain_tags: list[str]):
    client: Any = AsyncIOMotorClient(settings.MONGO_URI)
    try:
        asyncio.run(refresh_provider_caches(client[settings.MONGO_DB], skill_names, domain_tags))
    except Exception as exc:
        raise self.retry(exc=exc, countdown=min(60, 2**self.request.retries * 5)) from exc
    finally:
        client.close()
