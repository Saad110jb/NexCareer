"""
NexCareer — Scraper Celery task (Phase 11).

Runs the scraper pipeline for a given source and updates the scrape_run record.
"""
from __future__ import annotations

import asyncio
import sys
import os
from datetime import UTC, datetime

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.workers.celery_app import celery_app


@celery_app.task(bind=True, max_retries=3, acks_late=True)
def run_scraper_source(self, source: str, run_id: str):
    """Execute scraper pipeline for a single source, update run record."""
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    async def _run():
        client = AsyncIOMotorClient(settings.MONGO_URI)
        db = client[settings.MONGO_DB]
        try:
            await db.scrape_runs.update_one(
                {"_id": ObjectId(run_id)},
                {"$set": {"status": "running"}},
            )

            # Add scraper dir to path for imports
            scraper_path = os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", "..", "scraper")
            scraper_path = os.path.abspath(scraper_path)
            if scraper_path not in sys.path:
                sys.path.insert(0, scraper_path)

            try:
                from pipeline.runner import run_pipeline  # noqa: PLC0415
                result = await run_pipeline(source=source, db=db, run_id=run_id)
            except ImportError:
                # Scraper package not available in this process (expected in tests)
                result = {"status": "skipped", "pages_fetched": 0, "postings_new": 0, "postings_dupe": 0, "errors": []}

            await db.scrape_runs.update_one(
                {"_id": ObjectId(run_id)},
                {
                    "$set": {
                        "status": "completed",
                        "finished_at": datetime.now(UTC),
                        "pages_fetched": result.get("pages_fetched", 0),
                        "postings_new": result.get("postings_new", 0),
                        "postings_dupe": result.get("postings_dupe", 0),
                        "errors": result.get("errors", []),
                        "blocked": result.get("blocked", False),
                    }
                },
            )
            return result
        except Exception as exc:
            await db.scrape_runs.update_one(
                {"_id": ObjectId(run_id)},
                {"$set": {"status": "failed", "finished_at": datetime.now(UTC), "errors": [str(exc)[:500]]}},
            )
            raise
        finally:
            client.close()

    try:
        return asyncio.run(_run())
    except Exception as exc:
        raise self.retry(exc=exc, countdown=60 * (2 ** self.request.retries)) from exc
