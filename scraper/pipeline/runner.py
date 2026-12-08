from __future__ import annotations

import asyncio
import logging
import os
import uuid
from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

from scraper.pipeline import normalize_job
from scraper.sources.api_source import ApiJobSource
from scraper.sources.base import JobSource, RawJob
from scraper.sources.csv_source import CsvJobSource
from scraper.sources.public_boards import (
    AggregatorApiSource,
    ArbeitnowJobSource,
    GreenhouseBoardSource,
    RemotiveJobSource,
)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("nexcareer.scraper")
QUERIES = ("software engineer", "data analyst", "machine learning", "cyber security")


class ScrapePipeline:
    def __init__(self, db, ai_client: httpx.AsyncClient | None = None) -> None:
        self.db = db
        self.ai = ai_client or httpx.AsyncClient(
            base_url=os.getenv("AI_ENGINE_URL", "http://ai-engine:8000"),
            timeout=float(os.getenv("AI_TIMEOUT_S", "8")),
            headers={"X-Internal-Key": os.getenv("AI_INTERNAL_KEY", "change-me")},
        )
        self._owns_ai = ai_client is None

    async def close(self) -> None:
        if self._owns_ai:
            await self.ai.aclose()

    async def run(self, source: JobSource, query: str = "", targeted: bool = False) -> dict[str, Any]:
        run_id = str(uuid.uuid4())
        started = datetime.now(UTC)
        run = {
            "_id": run_id,
            "source": source.name,
            "triggered_by": "targeted" if targeted else "schedule",
            "status": "running",
            "started_at": started,
            "finished_at": None,
            "pages_fetched": 0,
            "postings_new": 0,
            "postings_dupe": 0,
            "errors": [],
            "blocked": False,
            "degraded": False,
        }
        await self.db.scrape_runs.insert_one(run)
        raw_jobs: list[RawJob] = []
        queries = (query,) if query else ("software engineer",) if source.name != "rozee" else QUERIES
        try:
            for term in queries:
                for page in range(1, 4):
                    try:
                        found = await source.fetch_listings(term, page)
                    except Exception as exc:
                        message = str(exc)[:300]
                        run["errors"].append(message)
                        if any(flag in message.casefold() for flag in ("captcha", "429", "999", "blocked")):
                            run["blocked"] = True
                        break
                    if not found:
                        break
                    run["pages_fetched"] += 1
                    raw_jobs.extend(found)
                    if source.rate_limit:
                        await asyncio.sleep(source.rate_limit)
            valid = [item for raw in raw_jobs if (item := normalize_job(raw)) is not None]
            run["degraded"] = bool(raw_jobs) and len(valid) / len(raw_jobs) < 0.4
            if run["degraded"]:
                run["errors"].append("Source degraded: at least 60% of listings missed required fields.")
            skills = await self._skills()
            careers = await self._careers()
            for posting in valid:
                posting["scrape_run_id"] = run_id
                posting["extracted_skills"] = await self._extract_skills(posting["description"], skills)
                posting["normalized_role"] = await self._normalize_role(posting["title"], careers)
                try:
                    await self.db.job_postings.insert_one(posting)
                    run["postings_new"] += 1
                except DuplicateKeyError:
                    run["postings_dupe"] += 1
            run["status"] = "degraded" if run["degraded"] else "blocked" if run["blocked"] else "completed"
            if run["postings_new"]:
                await self._build_snapshot(run_id)
        except Exception as exc:
            run["status"] = "failed"
            run["errors"].append(str(exc)[:300])
            logger.exception("scrape_run_failed", extra={"run_id": run_id, "source": source.name})
        finally:
            run["finished_at"] = datetime.now(UTC)
            await self.db.scrape_runs.replace_one({"_id": run_id}, run)
        return run

    async def _skills(self) -> list[dict[str, Any]]:
        return [
            {"id": str(item["_id"]), **{key: value for key, value in item.items() if key in {"name", "slug", "aliases"}}}
            async for item in self.db.skills.find({"is_active": True})
        ]

    async def _careers(self) -> list[dict[str, Any]]:
        return [
            {key: value for key, value in item.items() if key in {"_id", "title", "description"}}
            async for item in self.db.careers.find({"is_active": True})
        ]

    async def _extract_skills(self, text: str, skills: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not text or not skills:
            return []
        try:
            response = await self.ai.post("/v1/skills/extract", json={"text": text[:20000], "skills": skills})
            response.raise_for_status()
            return response.json().get("skills", [])
        except (httpx.HTTPError, ValueError):
            normalized = text.casefold()
            return [
                {"skill_id": str(skill["_id"]), "name": skill["name"], "confidence": 0.35}
                for skill in skills
                if any(alias.casefold() in normalized for alias in [skill["name"], *skill.get("aliases", [])])
            ][:20]

    async def _normalize_role(self, title: str, careers: list[dict[str, Any]]) -> str | None:
        if not careers:
            return None
        try:
            texts = [title, *[f"{item['title']} {item.get('description', '')}" for item in careers]]
            response = await self.ai.post("/v1/embed", json={"texts": texts})
            response.raise_for_status()
            vectors = response.json()["vectors"]
            query = vectors[0]
            ranked = []
            for career, vector in zip(careers, vectors[1:]):
                score = _cosine(query, vector)
                ranked.append((score, str(career["_id"])))
            score, career_id = max(ranked, default=(0, ""))
            return career_id if score >= 0.55 else None
        except (httpx.HTTPError, KeyError, ValueError):
            return None

    async def _build_snapshot(self, run_id: str) -> None:
        previous = await self.db.market_snapshots.find_one({}, sort=[("generated_at", -1)])
        previous_per_career = previous.get("per_career", {}) if previous else {}
        postings = [item async for item in self.db.job_postings.find({})]
        by_career: dict[str, list[dict[str, Any]]] = defaultdict(list)
        unmapped: list[dict[str, Any]] = []
        for posting in postings:
            career_id = posting.get("normalized_role")
            (by_career[career_id] if career_id else unmapped).append(posting)
        per_career: dict[str, list[dict[str, Any]]] = {}
        salary_stats: dict[str, dict[str, int | None]] = {}
        demand: Counter[str] = Counter()
        for career_id, items in by_career.items():
            counts: Counter[str] = Counter()
            salaries: list[int] = []
            for posting in items:
                for skill in posting.get("extracted_skills", []):
                    skill_id = skill.get("skill_id")
                    if skill_id:
                        counts[str(skill_id)] += 1
                        demand[str(skill_id)] += 1
                for field in ("salary_min_pkr", "salary_max_pkr"):
                    if posting.get(field):
                        salaries.append(posting[field])
            per_career[career_id] = [
                {
                    "skill_id": skill_id,
                    "demand_freq": count / max(1, len(items)),
                    "trend_delta_30d": (
                        count / max(1, len(items))
                        - _previous_demand(previous_per_career, career_id, skill_id)
                    ),
                }
                for skill_id, count in counts.most_common(30)
            ]
            salary_stats[career_id] = {
                "min": min(salaries) if salaries else None,
                "median": sorted(salaries)[len(salaries) // 2] if salaries else None,
                "max": max(salaries) if salaries else None,
            }
        snapshot = {
            "scrape_run_id": run_id,
            "generated_at": datetime.now(UTC),
            "per_career": per_career,
            "salary_stats_per_career": salary_stats,
            "top_emerging_skills": [{"skill_id": key, "posting_count": value} for key, value in demand.most_common(20)],
            "posting_count": len(postings),
            "new_posting_count": await self.db.job_postings.count_documents({"scrape_run_id": run_id}),
            "unmapped_posting_count": len(unmapped),
        }
        await self.db.market_snapshots.insert_one(snapshot)


def _cosine(left: list[float], right: list[float]) -> float:
    numerator = sum(a * b for a, b in zip(left, right))
    left_norm = sum(a * a for a in left) ** 0.5
    right_norm = sum(b * b for b in right) ** 0.5
    return numerator / (left_norm * right_norm) if left_norm and right_norm else 0.0


def _previous_demand(previous: dict[str, Any], career_id: str, skill_id: str) -> float:
    return next(
        (
            float(row.get("demand_freq", 0))
            for row in previous.get(career_id, [])
            if row.get("skill_id") == skill_id
        ),
        0.0,
    )


async def run_worker() -> None:
    mongo = AsyncIOMotorClient(os.getenv("MONGO_URI", "mongodb://mongo:27017"))
    db = mongo[os.getenv("MONGO_DB", "nexcareer")]
    await db.command("ping")
    redis_url = os.getenv("REDIS_URL", "redis://redis:6379/0")
    import redis.asyncio as redis

    queue = redis.from_url(redis_url, decode_responses=True)
    pipeline = ScrapePipeline(db)
    if os.getenv("SCRAPER_SEED_DEMO", "true").casefold() == "true":
        await seed_demo_postings(db, snapshot_builder=pipeline)
    rozee_enabled = os.getenv("SCRAPER_ROZEE_ENABLED", "true").casefold() == "true"
    sources: dict[str, JobSource] = {
        "csv": CsvJobSource(),
        "api": ApiJobSource(),
        "pakistan_ats": GreenhouseBoardSource(),
        "remotive": RemotiveJobSource(),
        "arbeitnow": ArbeitnowJobSource(),
        "aggregator": AggregatorApiSource(),
    }
    if rozee_enabled:
        try:
            from scraper.sources.rozee import RozeeJobSource

            sources["rozee"] = RozeeJobSource()
        except ImportError:
            logger.warning("selenium_unavailable_skipping_rozee_source")
    interval = max(60, int(os.getenv("SCRAPER_MIN_INTERVAL_MIN", "360")) * 60)
    next_scheduled = 0.0
    try:
        while True:
            if asyncio.get_running_loop().time() >= next_scheduled:
                if os.getenv("SCRAPER_SEED_DEMO", "true").casefold() == "true":
                    await seed_demo_postings(db, snapshot_builder=pipeline)
                for name, source in sources.items():
                    if name != "api" or os.getenv("JOBS_API_URL"):
                        await pipeline.run(source)
                next_scheduled = asyncio.get_running_loop().time() + interval
            queued = await queue.blpop("scraper:run", timeout=5)
            if queued:
                import json

                request = json.loads(queued[1])
                source = sources.get(request.get("source", ""))
                if source:
                    await pipeline.run(source, query=request.get("query", ""), targeted=bool(request.get("targeted")))
    finally:
        await pipeline.close()
        await queue.aclose()
        mongo.close()


async def seed_demo_postings(db, count: int = 2000, snapshot_builder: ScrapePipeline | None = None) -> int:
    """Seed deterministic development market data once after taxonomy is available."""
    if await db.job_postings.count_documents({"source": "seed"}):
        return 0
    careers = [item async for item in db.careers.find({"is_active": True})]
    skills = [item async for item in db.skills.find({"is_active": True})]
    if not careers or not skills:
        return 0
    run_id = f"seed-{uuid.uuid4()}"
    now = datetime.now(UTC)
    await db.scrape_runs.insert_one({
        "_id": run_id, "source": "seed", "triggered_by": "schedule", "status": "running",
        "started_at": now, "finished_at": None, "pages_fetched": 0,
        "postings_new": 0, "postings_dupe": 0, "errors": [], "blocked": False,
    })
    models = []
    for index in range(count):
        career = careers[index % len(careers)]
        selected_skills = [skills[(index * 7 + offset * 13) % len(skills)] for offset in range(3)]
        skill_names = [skill["name"] for skill in selected_skills]
        posted = (now - timedelta(days=index % 60)).date().isoformat()
        raw = RawJob(
            title=f"{career['title']} - {('Junior', 'Associate', 'Senior')[index % 3]}",
            company=f"{('Northstar Labs', 'Blue Orbit', 'Cedar Systems', 'Vertex Digital')[index % 4]}",
            location=("Lahore", "Islamabad", "Karachi", "Remote")[index % 4],
            description=f"Build production systems using {', '.join(skill_names)}. {career.get('description', '')}",
            salary_text=f"PKR {60 + index % 80}k-{100 + index % 150}k",
            posted_at=posted,
            url=f"https://demo.nexcareer.local/jobs/{index}",
            source="seed",
        )
        posting = normalize_job(raw, now)
        if posting:
            posting.update({
                "normalized_role": str(career["_id"]),
                "scrape_run_id": run_id,
                "extracted_skills": [
                    {"skill_id": str(skill["_id"]), "name": skill["name"], "confidence": 0.8}
                    for skill in selected_skills
                ],
            })
            models.append(posting)
    if models:
        await db.job_postings.insert_many(models, ordered=False)
    await db.scrape_runs.update_one({"_id": run_id}, {"$set": {
        "status": "completed", "finished_at": datetime.now(UTC), "postings_new": len(models),
    }})
    if snapshot_builder is None:
        snapshot_builder = ScrapePipeline(db)
        try:
            await snapshot_builder._build_snapshot(run_id)
        finally:
            await snapshot_builder.close()
    else:
        await snapshot_builder._build_snapshot(run_id)
    return len(models)


if __name__ == "__main__":
    asyncio.run(run_worker())