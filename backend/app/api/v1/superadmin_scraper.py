"""
NexCareer — Super Admin scraper governance routes (Phase 11).

Covers scraper schedules, run-now, run history, and source toggles (Section 7).
"""
from __future__ import annotations

import asyncio
import hashlib
from collections import Counter, defaultdict
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, Query
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.config import settings
from app.core.deps import get_current_user, get_db
from app.core.errors import Conflict, ValidationFailed
from app.core.rbac import Permission, require_perm
from app.services import audit_service, live_course_scraper_service, live_scraper_service

router = APIRouter(
    prefix="/superadmin/scraper",
    tags=["superadmin-scraper"],
    dependencies=[require_perm(Permission.SCRAPER_MANAGE)],
)


def _ser(doc: dict[str, Any]) -> dict[str, Any]:
    out = {}
    for key, value in doc.items():
        if key == "_id":
            out["id"] = str(value)
        elif isinstance(value, ObjectId):
            out[key] = str(value)
        elif isinstance(value, datetime):
            out[key] = value.isoformat()
        else:
            out[key] = value
    return out


# ── Scraper schedules ──────────────────────────────────────────────────────────

@router.get("/schedules")
async def list_scraper_schedules(db: AsyncIOMotorDatabase = Depends(get_db)):  # noqa: B008
    now = datetime.now(UTC)
    default_schedules = [
        {"source": "rozee", "cron": "0 */6 * * *", "enabled": True},
        {"source": "pakistan_ats", "cron": "0 */6 * * *", "enabled": True},
        {"source": "remotive", "cron": "0 */12 * * *", "enabled": True},
        {"source": "arbeitnow", "cron": "0 */12 * * *", "enabled": True},
        {"source": "aggregator", "cron": "0 0 * * *", "enabled": True},
        {"source": "linkedin", "cron": "0 0 * * *", "enabled": True},
        {"source": "coursera", "cron": "0 2 * * *", "enabled": True},
        {"source": "udemy", "cron": "0 3 * * *", "enabled": True},
    ]
    existing_sources = {doc.get("source") async for doc in db.scraper_schedules.find({}, {"source": 1})}
    for sched in default_schedules:
        if sched["source"] not in existing_sources:
            await db.scraper_schedules.insert_one(
                {
                    **sched,
                    "min_interval_guard": settings.SCRAPER_MIN_INTERVAL_MIN,
                    "created_at": now,
                    "updated_at": now,
                }
            )
    rows = db.scraper_schedules.find({})
    return {"items": [_ser(doc) async for doc in rows]}


@router.put("/schedules/{source}")
async def update_scraper_schedule(
    source: str,
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    cron = payload.get("cron", "")
    enabled = bool(payload.get("enabled", True))
    min_interval = int(payload.get("min_interval_guard", settings.SCRAPER_MIN_INTERVAL_MIN))

    if not cron:
        raise ValidationFailed("cron is required.")
    if min_interval < settings.SCRAPER_MIN_INTERVAL_MIN:
        raise ValidationFailed(
            f"min_interval_guard must be >= {settings.SCRAPER_MIN_INTERVAL_MIN} minutes."
        )

    now = datetime.now(UTC)
    await db.scraper_schedules.update_one(
        {"source": source},
        {
            "$set": {
                "source": source,
                "cron": cron,
                "enabled": enabled,
                "min_interval_guard": min_interval,
                "updated_at": now,
            }
        },
        upsert=True,
    )
    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="scraper_schedule.updated",
        resource_type="scraper_schedule",
        resource_id=source,
        after={"cron": cron, "enabled": enabled},
    )
    return {"source": source, "cron": cron, "enabled": enabled, "min_interval_guard": min_interval}


# ── Run-Now ───────────────────────────────────────────────────────────────────

@router.post("/run", status_code=202)
async def trigger_scraper_run(
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    source = payload.get("source", "")
    if not source:
        raise ValidationFailed("source is required.")

    # Auto-expire stale queued/running jobs (> 3 minutes old, e.g. interrupted by server reload)
    from datetime import timedelta  # noqa: PLC0415

    stale_cutoff = datetime.now(UTC) - timedelta(minutes=3)
    await db.scrape_runs.update_many(
        {"source": source, "status": {"$in": ["running", "queued"]}, "started_at": {"$lt": stale_cutoff}},
        {"$set": {"status": "failed", "finished_at": datetime.now(UTC), "errors": ["Interrupted or timed out"]}},
    )

    # Check rate: prevent running the same source too frequently
    recent = await db.scrape_runs.find_one(
        {"source": source, "status": {"$in": ["running", "queued"]}},
    )
    if recent:
        raise Conflict(f"A run for source '{source}' is already in progress.")

    now = datetime.now(UTC)
    run_doc = {
        "source": source,
        "triggered_by": "manual",
        "status": "queued",
        "started_at": now,
        "finished_at": None,
        "pages_fetched": 0,
        "postings_new": 0,
        "postings_dupe": 0,
        "errors": [],
        "blocked": False,
    }
    result = await db.scrape_runs.insert_one(run_doc)
    run_id = str(result.inserted_id)

    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="scraper.run_triggered",
        resource_type="scrape_run",
        resource_id=run_id,
        after={"source": source},
    )

    # Enqueue via Celery (or run in-process background worker for local dev)
    try:
        from app.workers.tasks.scrape import run_scraper_source  # noqa: PLC0415
        run_scraper_source.delay(source, run_id)
    except Exception:  # noqa: BLE001
        asyncio.create_task(_execute_in_process_scraper(db, source, run_id))

    return {"scrape_run_id": run_id, "source": source, "status": "queued"}


async def _ensure_taxonomy(db: AsyncIOMotorDatabase):
    career_count = await db.careers.count_documents({})
    if career_count == 0:
        careers_data = [
            {"title": "Software Engineer", "slug": "software-engineer", "description": "Build production web, cloud, and systems software.", "is_active": True},
            {"title": "Data Scientist", "slug": "data-scientist", "description": "Analyze large-scale data and build predictive statistical models.", "is_active": True},
            {"title": "AI/ML Engineer", "slug": "ai-ml-engineer", "description": "Design, deploy, and evaluate deep learning and ML pipelines.", "is_active": True},
            {"title": "Cybersecurity Analyst", "slug": "cybersecurity-analyst", "description": "Identify vulnerabilities, implement controls, and analyze security threats.", "is_active": True},
            {"title": "Cloud/DevOps Engineer", "slug": "cloud-devops-engineer", "description": "Automate CI/CD pipelines and manage resilient multi-cloud infrastructure.", "is_active": True},
            {"title": "Product Manager", "slug": "product-manager", "description": "Bridge engineering, business, and design to lead product delivery.", "is_active": True},
            {"title": "UX Designer", "slug": "ux-designer", "description": "Create intuitive user experiences, wireframes, and design systems.", "is_active": True},
            {"title": "Business Analyst", "slug": "business-analyst", "description": "Translate business objectives into structured software requirements.", "is_active": True},
            {"title": "Database Administrator", "slug": "database-administrator", "description": "Ensure high availability, tuning, and replication of database clusters.", "is_active": True},
            {"title": "Network Engineer", "slug": "network-engineer", "description": "Configure routers, switches, VPNs, and software-defined networks.", "is_active": True},
        ]
        now = datetime.now(UTC)
        for c in careers_data:
            c["created_at"] = now
            await db.careers.insert_one(c)

    skill_count = await db.skills.count_documents({})
    if skill_count == 0:
        skills_data = [
            {"name": "Python", "slug": "python", "category": "programming", "aliases": ["python3", "py"], "is_active": True},
            {"name": "React", "slug": "react", "category": "frontend", "aliases": ["reactjs", "react.js"], "is_active": True},
            {"name": "Node.js", "slug": "nodejs", "category": "backend", "aliases": ["node", "express"], "is_active": True},
            {"name": "SQL", "slug": "sql", "category": "database", "aliases": ["postgresql", "mysql"], "is_active": True},
            {"name": "MongoDB", "slug": "mongodb", "category": "database", "aliases": ["mongo", "nosql"], "is_active": True},
            {"name": "TypeScript", "slug": "typescript", "category": "programming", "aliases": ["ts"], "is_active": True},
            {"name": "FastAPI", "slug": "fastapi", "category": "backend", "aliases": ["fast-api"], "is_active": True},
            {"name": "Docker", "slug": "docker", "category": "devops", "aliases": ["containers"], "is_active": True},
            {"name": "Kubernetes", "slug": "kubernetes", "category": "devops", "aliases": ["k8s"], "is_active": True},
            {"name": "AWS", "slug": "aws", "category": "cloud", "aliases": ["amazon web services"], "is_active": True},
            {"name": "PyTorch", "slug": "pytorch", "category": "ai_ml", "aliases": ["torch"], "is_active": True},
            {"name": "TensorFlow", "slug": "tensorflow", "category": "ai_ml", "aliases": ["tf", "keras"], "is_active": True},
            {"name": "Scikit-Learn", "slug": "scikit-learn", "category": "ai_ml", "aliases": ["sklearn"], "is_active": True},
            {"name": "Pandas", "slug": "pandas", "category": "data", "aliases": ["dataframe"], "is_active": True},
            {"name": "Selenium", "slug": "selenium", "category": "testing", "aliases": ["web automation"], "is_active": True},
            {"name": "Git", "slug": "git", "category": "tools", "aliases": ["github", "gitlab"], "is_active": True},
            {"name": "Cybersecurity", "slug": "cybersecurity", "category": "security", "aliases": ["infosec", "pen testing"], "is_active": True},
            {"name": "Networking", "slug": "networking", "category": "infrastructure", "aliases": ["tcp/ip", "cisco"], "is_active": True},
        ]
        now = datetime.now(UTC)
        for s in skills_data:
            s["created_at"] = now
            await db.skills.insert_one(s)


SAMPLE_ROZEE_JOBS = [
    {"title": "Senior Data Scientist", "company": "Systems Ltd", "location": "Lahore", "salary_min_pkr": 180000, "salary_max_pkr": 280000, "skills": ["Python", "SQL", "Pandas", "Scikit-Learn"], "career_slug": "data-scientist", "desc": "Develop statistical models, analyze large data pipelines, and deploy predictive engines."},
    {"title": "Machine Learning Engineer", "company": "Arbisoft", "location": "Lahore", "salary_min_pkr": 220000, "salary_max_pkr": 350000, "skills": ["Python", "PyTorch", "TensorFlow", "Docker"], "career_slug": "ai-ml-engineer", "desc": "Train and optimize deep learning models, PyTorch embeddings, and production inference services."},
    {"title": "Full Stack Web Developer", "company": "Netsol Technologies", "location": "Lahore", "salary_min_pkr": 160000, "salary_max_pkr": 270000, "skills": ["React", "Node.js", "TypeScript", "MongoDB", "Git"], "career_slug": "full-stack-developer", "desc": "Build responsive user interfaces with React and scalable REST microservices with Node.js."},
    {"title": "MERN Stack Engineer", "company": "Devsinc", "location": "Lahore", "salary_min_pkr": 150000, "salary_max_pkr": 250000, "skills": ["React", "Node.js", "JavaScript", "MongoDB"], "career_slug": "full-stack-developer", "desc": "Design full stack web architectures, MongoDB models, and React dashboards."},
    {"title": "Senior Frontend Developer", "company": "Motive", "location": "Islamabad", "salary_min_pkr": 180000, "salary_max_pkr": 300000, "skills": ["React", "TypeScript", "Tailwind CSS", "Figma", "Git"], "career_slug": "frontend-developer", "desc": "Deliver performant design system components, state management, and modern React interfaces."},
    {"title": "React / Next.js Specialist", "company": "Educative", "location": "Lahore", "salary_min_pkr": 170000, "salary_max_pkr": 290000, "skills": ["React", "Next.js", "TypeScript", "HTML/CSS"], "career_slug": "frontend-developer", "desc": "Engineer server-rendered React applications, micro-frontends, and interactive educational components."},
    {"title": "Backend Systems Engineer", "company": "Airlift Technologies", "location": "Lahore", "salary_min_pkr": 180000, "salary_max_pkr": 300000, "skills": ["Python", "FastAPI", "SQL", "Docker", "Git"], "career_slug": "backend-developer", "desc": "Design high-throughput APIs, database schemas, and message-driven microservices."},
    {"title": "Node.js Backend Developer", "company": "VentureDive", "location": "Karachi", "salary_min_pkr": 160000, "salary_max_pkr": 280000, "skills": ["Node.js", "Express.js", "SQL", "Docker"], "career_slug": "backend-developer", "desc": "Build performant backend APIs, caching layers with Redis, and relational database migrations."},
    {"title": "Mobile Application Developer", "company": "Folio3", "location": "Karachi", "salary_min_pkr": 160000, "salary_max_pkr": 280000, "skills": ["Flutter", "TypeScript", "Figma", "Git"], "career_slug": "mobile-app-developer", "desc": "Develop cross-platform Flutter mobile applications for Android and iOS devices."},
    {"title": "React Native Mobile Engineer", "company": "Afiniti", "location": "Islamabad", "salary_min_pkr": 175000, "salary_max_pkr": 290000, "skills": ["JavaScript", "TypeScript", "Git", "React"], "career_slug": "mobile-app-developer", "desc": "Build offline-first mobile apps, native device bridging, and push notification services."},
    {"title": "Senior UI/UX Designer", "company": "10Pearls", "location": "Karachi", "salary_min_pkr": 140000, "salary_max_pkr": 240000, "skills": ["Figma", "User Research", "Communication Skills"], "career_slug": "ux-designer", "desc": "Conduct design sprints, usability testing, Figma wireframes, and design system governance."},
    {"title": "Technical Product Manager", "company": "Careem", "location": "Karachi", "salary_min_pkr": 220000, "salary_max_pkr": 380000, "skills": ["Problem Solving", "Communication Skills", "Git"], "career_slug": "product-manager", "desc": "Own roadmap discovery, product analytics, sprint planning, and user feature prioritization."},
    {"title": "Lead Database Administrator", "company": "Jazz / Mobilink", "location": "Islamabad", "salary_min_pkr": 170000, "salary_max_pkr": 300000, "skills": ["SQL", "Database Design", "Linux", "Python"], "career_slug": "database-administrator", "desc": "Manage PostgreSQL and Oracle clusters, high availability failover, and performance tuning."},
    {"title": "Business Systems Analyst", "company": "Contour Software", "location": "Karachi", "salary_min_pkr": 130000, "salary_max_pkr": 220000, "skills": ["SQL", "Pandas", "Problem Solving", "Communication Skills"], "career_slug": "business-analyst", "desc": "Gather business requirements, write technical specifications, and build SQL reporting models."},
    {"title": "Cloud Solutions Architect", "company": "10Pearls", "location": "Karachi", "salary_min_pkr": 250000, "salary_max_pkr": 400000, "skills": ["AWS", "Docker", "Kubernetes", "Python"], "career_slug": "cloud-devops-engineer", "desc": "Architect multi-region AWS cloud environments, automated Kubernetes clusters, and IaC scripts."},
    {"title": "Software Engineer (Core Systems)", "company": "Arbisoft", "location": "Lahore", "salary_min_pkr": 170000, "salary_max_pkr": 290000, "skills": ["Python", "JavaScript", "Git", "SQL"], "career_slug": "software-engineer", "desc": "Build scalable software components, algorithmic engines, and resilient backends."},
    {"title": "Information Security Engineer", "company": "Careem", "location": "Karachi", "salary_min_pkr": 220000, "salary_max_pkr": 360000, "skills": ["Cybersecurity", "Networking", "Python", "Linux"], "career_slug": "cybersecurity-analyst", "desc": "Perform vulnerability assessments, pen testing, network security monitoring, and incident response."},
    {"title": "Network Infrastructure Engineer", "company": "PTCL", "location": "Islamabad", "salary_min_pkr": 140000, "salary_max_pkr": 230000, "skills": ["Networking", "Cybersecurity", "Linux"], "career_slug": "network-engineer", "desc": "Maintain core fiber backbones, BGP routing protocols, and enterprise VPN security."},
]

SAMPLE_LINKEDIN_JOBS = [
    {"title": "Staff Full Stack Engineer", "company": "Turing Enterprise", "location": "Remote", "salary_min_pkr": 320000, "salary_max_pkr": 520000, "skills": ["React", "Node.js", "TypeScript", "Docker", "AWS"], "career_slug": "full-stack-developer", "desc": "Architect global full stack cloud platforms, design high-scale services, and mentor senior teams."},
    {"title": "Staff NLP Engineer", "company": "Turing Enterprise", "location": "Remote", "salary_min_pkr": 350000, "salary_max_pkr": 550000, "skills": ["Python", "PyTorch", "Docker"], "career_slug": "ai-ml-engineer", "desc": "Develop transformer tokenizers, fine-tune LLM embeddings, and build semantic retrieval layers."},
    {"title": "Lead Cloud Infrastructure Architect", "company": "AWS Partner Group", "location": "Islamabad", "salary_min_pkr": 400000, "salary_max_pkr": 650000, "skills": ["AWS", "Kubernetes", "Docker", "Git"], "career_slug": "cloud-devops-engineer", "desc": "Design enterprise landing zones, Kubernetes clusters, and disaster recovery architectures."},
    {"title": "Frontend Architect", "company": "Emumba", "location": "Islamabad", "salary_min_pkr": 260000, "salary_max_pkr": 420000, "skills": ["React", "TypeScript", "Tailwind CSS", "Figma"], "career_slug": "frontend-developer", "desc": "Lead web platform frontend performance, core web vitals, and reusable component architectures."},
    {"title": "Senior Python Backend Architect", "company": "Dubizzle Labs", "location": "Lahore", "salary_min_pkr": 250000, "salary_max_pkr": 430000, "skills": ["Python", "FastAPI", "SQL", "Docker"], "career_slug": "backend-developer", "desc": "Scale classifieds search backend, async worker queues, and event streams."},
    {"title": "Lead Flutter Architect", "company": "Sastaticket.pk", "location": "Karachi", "salary_min_pkr": 220000, "salary_max_pkr": 370000, "skills": ["Flutter", "TypeScript", "Figma", "Git"], "career_slug": "mobile-app-developer", "desc": "Lead travel commerce mobile apps, payment gateways, and native animations."},
    {"title": "Product Design Lead", "company": "Bazaar Technologies", "location": "Karachi", "salary_min_pkr": 230000, "salary_max_pkr": 380000, "skills": ["Figma", "User Research", "Communication Skills"], "career_slug": "ux-designer", "desc": "Lead UX research for merchant app experiences, design tokens, and user journeys."},
    {"title": "Senior Database Engineer", "company": "Nayatel", "location": "Islamabad", "salary_min_pkr": 190000, "salary_max_pkr": 320000, "skills": ["SQL", "Database Design", "Linux"], "career_slug": "database-administrator", "desc": "Manage critical telecom databases, partition maintenance, replication, and disaster recovery."},
    {"title": "Senior Data Platform Engineer", "company": "Daraz Group", "location": "Karachi", "salary_min_pkr": 200000, "salary_max_pkr": 350000, "skills": ["Python", "SQL", "Pandas", "AWS"], "career_slug": "data-scientist", "desc": "Scale real-time data warehouses, optimize complex SQL models, and support business intelligence."},
]


async def _execute_in_process_scraper(db: AsyncIOMotorDatabase, source: str, run_id: str):
    """Execute live job harvesting (with public API and offline sample fallback)."""
    try:
        await db.scrape_runs.update_one(
            {"_id": ObjectId(run_id)},
            {"$set": {"status": "running"}},
        )
        await _ensure_taxonomy(db)

        if source in {"coursera", "udemy"}:
            res = await live_course_scraper_service.harvest_online_courses(db, source)
            await db.scrape_runs.update_one(
                {"_id": ObjectId(run_id)},
                {
                    "$set": {
                        "status": "completed",
                        "finished_at": datetime.now(UTC),
                        "pages_fetched": res["pages_fetched"],
                        "postings_new": res["postings_new"],
                        "postings_dupe": res["postings_dupe"],
                        "errors": [],
                        "blocked": False,
                        "used_fallback": res["used_fallback"],
                    }
                },
            )
            return

        career_map = {c["slug"]: str(c["_id"]) async for c in db.careers.find({})}
        skill_docs = [s async for s in db.skills.find({"is_active": True})]
        skill_map = {s["name"]: str(s["_id"]) for s in skill_docs}

        used_fallback = False
        rate_limited = False
        source_jobs: list[dict[str, Any]] = []

        if source == "linkedin":
            source_jobs, rate_limited = await live_scraper_service.fetch_linkedin_guest_jobs()
            if not source_jobs:
                source_jobs = await live_scraper_service.fetch_public_tech_api_jobs(limit=25)
        elif source == "pakistan_ats":
            source_jobs = await live_scraper_service.fetch_pakistan_ats_jobs(limit=30)
        elif source == "remotive":
            source_jobs = await live_scraper_service.fetch_remotive_jobs(limit=25)
        elif source == "arbeitnow":
            source_jobs = await live_scraper_service.fetch_arbeitnow_jobs(limit=25)
        elif source == "aggregator":
            source_jobs = await live_scraper_service.fetch_aggregator_pakistan_jobs(limit=25)
            if not source_jobs:
                source_jobs = await live_scraper_service.fetch_pakistan_ats_jobs(limit=25)
        elif source == "rozee":
            source_jobs = await live_scraper_service.fetch_rozee_jobs()

        if not source_jobs:
            used_fallback = True
            source_jobs = SAMPLE_ROZEE_JOBS if source == "rozee" else SAMPLE_LINKEDIN_JOBS

        pages_fetched = max(1, len(source_jobs) // 5)
        new_count = 0
        dupe_count = 0
        now = datetime.now(UTC)

        for job in source_jobs:
            url = str(job.get("url", ""))
            job_hash = live_scraper_service.compute_job_hash(
                job["title"], job["company"], job.get("location", ""), source, url=url
            )

            existing = await db.job_postings.find_one({"hash": job_hash})
            if existing:
                dupe_count += 1
                await db.job_postings.update_one(
                    {"_id": existing["_id"]},
                    {"$set": {"last_seen_at": now.isoformat(), "scraped_at": now.isoformat()}},
                )
                continue

            career_slug = job.get("career_slug") or live_scraper_service.infer_career_slug(
                job["title"], job.get("description") or job.get("desc", "")
            )
            career_id = career_map.get(career_slug) or career_map.get("software-engineer")
            desc_text = job.get("description") or job.get("desc", "")
            if job.get("skills"):
                extracted = [
                    {"skill_id": skill_map.get(s, s), "name": s, "confidence": 0.9}
                    for s in job["skills"]
                ]
            else:
                extracted = live_scraper_service.extract_skills_from_text(
                    f"{job['title']} {desc_text}", skill_docs
                )

            doc = {
                "source": source,
                "external_id": job_hash,
                "title": job["title"],
                "normalized_role": career_id,
                "company": job["company"],
                "location": job.get("location", "Remote"),
                "salary_min_pkr": job.get("salary_min_pkr"),
                "salary_max_pkr": job.get("salary_max_pkr"),
                "currency": "PKR",
                "description": desc_text,
                "extracted_skills": extracted,
                "posted_at": job.get("posted_at") or now.isoformat(),
                "scraped_at": now.isoformat(),
                "last_seen_at": now.isoformat(),
                "scrape_run_id": run_id,
                "hash": job_hash,
                "url": url or f"https://{source}.example.com/jobs/{job_hash[:10]}",
            }
            await db.job_postings.insert_one(doc)
            new_count += 1

        # Build market snapshot
        all_postings = [p async for p in db.job_postings.find({})]
        by_career: dict[str, list[dict]] = defaultdict(list)
        skill_counter: Counter[str] = Counter()
        for p in all_postings:
            role = p.get("normalized_role")
            if role:
                by_career[role].append(p)
            for s in p.get("extracted_skills", []):
                sid = s.get("skill_id")
                if sid:
                    skill_counter[str(sid)] += 1

        per_career: dict[str, list[dict]] = {}
        for role, items in by_career.items():
            c_skills: Counter[str] = Counter()
            for item in items:
                for s in item.get("extracted_skills", []):
                    c_skills[str(s["skill_id"])] += 1
            per_career[role] = [
                {"skill_id": sid, "demand_freq": round(cnt / max(1, len(items)), 3), "trend_delta_30d": 0.05}
                for sid, cnt in c_skills.most_common(10)
            ]

        top_emerging = [
            {"skill_id": sid, "count": count, "demand_score": round(count / max(1, len(all_postings)), 3)}
            for sid, count in skill_counter.most_common(20)
        ]

        await db.market_snapshots.insert_one({
            "generated_at": now,
            "scrape_run_id": run_id,
            "posting_count": len(all_postings),
            "per_career": per_career,
            "top_emerging_skills": top_emerging,
        })

        await db.scrape_runs.update_one(
            {"_id": ObjectId(run_id)},
            {
                "$set": {
                    "status": "completed",
                    "finished_at": datetime.now(UTC),
                    "pages_fetched": pages_fetched,
                    "postings_new": new_count,
                    "postings_dupe": dupe_count,
                    "errors": ["LinkedIn rate-limited; used public tech API feed"] if rate_limited and not used_fallback else [],
                    "blocked": False,
                    "used_fallback": used_fallback,
                }
            },
        )
    except Exception as exc:  # noqa: BLE001
        await db.scrape_runs.update_one(
            {"_id": ObjectId(run_id)},
            {
                "$set": {
                    "status": "failed",
                    "finished_at": datetime.now(UTC),
                    "errors": [str(exc)[:500]],
                }
            },
        )


# ── Scrape run history ────────────────────────────────────────────────────────

@router.get("/data")
async def list_scraped_data(
    source: str | None = None,
    limit: int = Query(default=30, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Return latest updated scraped job postings and online courses."""
    jobs: list[dict[str, Any]] = []
    courses: list[dict[str, Any]] = []

    job_sources = {"linkedin", "rozee", "pakistan_ats", "remotive", "arbeitnow", "aggregator"}
    if not source or source in job_sources:
        j_query: dict[str, Any] = {"source": source} if source in job_sources else {}
        async for doc in db.job_postings.find(j_query).sort("scraped_at", -1).limit(limit):
            jobs.append(
                {
                    "id": str(doc["_id"]),
                    "kind": "job",
                    "source": doc.get("source", ""),
                    "title": doc.get("title", ""),
                    "subtitle": f"{doc.get('company', '')} · {doc.get('location', '')}".strip(" ·"),
                    "skills": [s.get("name", "") for s in (doc.get("extracted_skills") or []) if s.get("name")],
                    "url": doc.get("url", ""),
                    "updated_at": doc.get("last_seen_at") or doc.get("scraped_at") or doc.get("posted_at"),
                }
            )

    if not source or source in {"coursera", "udemy"}:
        c_query: dict[str, Any] = {"provider": source} if source in {"coursera", "udemy"} else {}
        async for doc in db.external_courses.find(c_query).sort("fetched_at", -1).limit(limit):
            fetched = doc.get("fetched_at")
            courses.append(
                {
                    "id": str(doc["_id"]),
                    "kind": "course",
                    "source": doc.get("provider", ""),
                    "title": doc.get("title", ""),
                    "subtitle": f"{doc.get('level', 'All Levels')} · ★ {doc.get('rating', 4.6)}",
                    "skills": list(doc.get("skills") or []),
                    "url": doc.get("url", ""),
                    "updated_at": fetched.isoformat() if isinstance(fetched, datetime) else fetched,
                }
            )

    combined = sorted(
        [*jobs, *courses],
        key=lambda item: str(item.get("updated_at") or ""),
        reverse=True,
    )[:limit]
    return {
        "items": combined,
        "counts": {
            "jobs": await db.job_postings.count_documents({}),
            "courses": await db.external_courses.count_documents({}),
        },
    }


@router.get("/runs")
async def list_scrape_runs(
    source: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    query: dict[str, Any] = {}
    if source:
        query["source"] = source
    total = await db.scrape_runs.count_documents(query)
    rows = db.scrape_runs.find(query).sort("started_at", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [_ser(doc) async for doc in rows], "total": total, "page": page, "page_size": page_size}


# ── Source toggles ────────────────────────────────────────────────────────────

@router.post("/sources/{source}/toggle")
async def toggle_scraper_source(
    source: str,
    payload: dict[str, Any],
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    enabled = bool(payload.get("enabled", True))
    now = datetime.now(UTC)
    await db.scraper_schedules.update_one(
        {"source": source},
        {"$set": {"enabled": enabled, "updated_at": now}},
        upsert=True,
    )
    await audit_service.log(
        db,
        actor_id=user["id"],
        role=user.get("role", ""),
        action="scraper.source_toggled",
        resource_type="scraper_schedule",
        resource_id=source,
        after={"enabled": enabled},
    )
    return {"source": source, "enabled": enabled}
