"""Live online course harvesting for Coursera (public API/JSON-LD) and Udemy."""
from __future__ import annotations

import json
import re
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup

from app.core.config import settings
from app.services import live_scraper_service

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}

COURSERA_QUERIES = (
    "machine learning",
    "computer vision",
    "python programming",
    "react web development",
    "cybersecurity",
    "docker kubernetes aws",
    "sql data science",
)

CURATED_UDEMY_COURSES: list[dict[str, Any]] = [
    {"external_id": "udemy-python-bootcamp", "title": "100 Days of Code: The Complete Python Pro Bootcamp", "url": "https://www.udemy.com/course/100-days-of-code/", "description": "Master Python programming, scripting, web scraping, Flask, Pandas, and data science.", "rating": 4.7, "level": "All Levels", "skills": ["Python", "Pandas", "SQL"]},
    {"external_id": "udemy-ml-az", "title": "Machine Learning A-Z: AI, Python & R", "url": "https://www.udemy.com/course/machinelearning/", "description": "Learn Machine Learning, Scikit-Learn, Deep Learning, and NLP in Python.", "rating": 4.6, "level": "Intermediate", "skills": ["Python", "Scikit-Learn", "TensorFlow", "PyTorch"]},
    {"external_id": "udemy-pytorch-dl", "title": "PyTorch for Deep Learning & Computer Vision Bootcamp", "url": "https://www.udemy.com/course/pytorch-for-deep-learning/", "description": "Build neural networks, CNNs, computer vision, and NLP transformers with PyTorch.", "rating": 4.7, "level": "Intermediate", "skills": ["Python", "PyTorch", "TensorFlow"]},
    {"external_id": "udemy-react-complete", "title": "React - The Complete Guide (incl. Next.js & TypeScript)", "url": "https://www.udemy.com/course/react-the-complete-guide-incl-redux/", "description": "Dive in and learn React, Hooks, TypeScript, Next.js, and modern frontend architecture.", "rating": 4.7, "level": "All Levels", "skills": ["React", "TypeScript", "Git"]},
    {"external_id": "udemy-nodejs-complete", "title": "NodeJS - The Complete Guide (MVC, REST APIs, MongoDB)", "url": "https://www.udemy.com/course/nodejs-the-complete-guide/", "description": "Build scalable Node.js backends, Express REST APIs, SQL and MongoDB databases.", "rating": 4.6, "level": "Intermediate", "skills": ["Node.js", "MongoDB", "SQL"]},
    {"external_id": "udemy-fastapi-complete", "title": "FastAPI - The Complete Course (Python Backend & Docker)", "url": "https://www.udemy.com/course/fastapi-the-complete-course/", "description": "Build production REST APIs with FastAPI, PostgreSQL, SQL, and Docker containers.", "rating": 4.7, "level": "Intermediate", "skills": ["Python", "FastAPI", "SQL", "Docker"]},
    {"external_id": "udemy-docker-k8s", "title": "Docker & Kubernetes: The Practical Guide", "url": "https://www.udemy.com/course/docker-kubernetes-the-practical-guide/", "description": "Master containers, Docker Compose, Kubernetes clusters, and AWS cloud deployment.", "rating": 4.7, "level": "Intermediate", "skills": ["Docker", "Kubernetes", "AWS"]},
    {"external_id": "udemy-aws-saa", "title": "Ultimate AWS Certified Solutions Architect Associate", "url": "https://www.udemy.com/course/aws-certified-solutions-architect-associate-saa-c03/", "description": "Architect resilient AWS cloud infrastructure, VPC networking, and serverless apps.", "rating": 4.7, "level": "Intermediate", "skills": ["AWS", "Networking", "Docker"]},
    {"external_id": "udemy-cybersecurity-complete", "title": "The Complete Cyber Security Course: Network Security & Pentesting", "url": "https://www.udemy.com/course/the-complete-internet-security-privacy-course-volume-1/", "description": "Hands-on cybersecurity, network defense, vulnerability scanning, and ethical hacking.", "rating": 4.6, "level": "All Levels", "skills": ["Cybersecurity", "Networking"]},
    {"external_id": "udemy-sql-bootcamp", "title": "The Complete SQL Bootcamp: Go from Zero to Hero", "url": "https://www.udemy.com/course/the-complete-sql-bootcamp/", "description": "Master SQL queries, PostgreSQL, database design, and analytics reporting.", "rating": 4.7, "level": "Beginner", "skills": ["SQL", "Pandas"]},
]


async def fetch_coursera_courses(skill_docs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Fetch real Coursera courses via public search JSON-LD and public catalog v1 API."""
    courses: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True, headers=DEFAULT_HEADERS) as client:
        # 1. Public Coursera search pages (extract schema.org JSON-LD ItemList / Course items)
        for query in COURSERA_QUERIES:
            try:
                resp = await client.get(f"https://www.coursera.org/search?query={quote_plus(query)}")
                if resp.status_code != 200:
                    continue
                soup = BeautifulSoup(resp.text, "html.parser")
                for script in soup.select('script[type="application/ld+json"]'):
                    try:
                        payload = json.loads(script.string or "{}")
                    except Exception:
                        continue
                    items = []
                    if isinstance(payload, dict) and payload.get("@type") == "ItemList":
                        items = payload.get("itemListElement", [])
                    elif isinstance(payload, list):
                        items = payload
                    for entry in items[:8]:
                        node = entry.get("item", entry) if isinstance(entry, dict) else {}
                        if not isinstance(node, dict):
                            continue
                        name = str(node.get("name", "")).strip()
                        url = str(node.get("url", "")).strip()
                        if not name or not url or "coursera.org" not in url:
                            continue
                        ext_id = re.sub(r"[^a-z0-9-]+", "-", url.rstrip("/").split("/")[-1].lower()).strip("-") or name.lower()[:40]
                        if ext_id in seen_ids:
                            continue
                        seen_ids.add(ext_id)
                        desc = str(node.get("description", "")).strip() or f"{name} ({query})"
                        matched = live_scraper_service.extract_skills_from_text(f"{name} {desc} {query}", skill_docs)
                        skill_names = [m["name"] for m in matched] or [query.title()]
                        courses.append(
                            {
                                "provider": "coursera",
                                "external_id": f"coursera-{ext_id}",
                                "title": name,
                                "url": url,
                                "description": desc[:500],
                                "rating": 4.7,
                                "level": "Intermediate",
                                "skills": skill_names,
                            }
                        )
            except Exception:  # noqa: BLE001
                continue

        # 2. Supplement from Coursera public v1 catalog API if search returned few
        if len(courses) < 12:
            try:
                resp = await client.get(
                    "https://api.coursera.org/api/courses.v1?start=0&limit=50&fields=slug,name,description,workload"
                )
                if resp.status_code == 200:
                    for row in resp.json().get("elements", []):
                        slug = str(row.get("slug", "")).strip()
                        name = str(row.get("name", "")).strip()
                        desc = str(row.get("description", "")).strip()
                        if not slug or not name:
                            continue
                        if slug in seen_ids:
                            continue
                        matched = live_scraper_service.extract_skills_from_text(f"{name} {desc}", skill_docs)
                        if not matched:
                            continue
                        seen_ids.add(slug)
                        courses.append(
                            {
                                "provider": "coursera",
                                "external_id": f"coursera-{slug}",
                                "title": name,
                                "url": f"https://www.coursera.org/learn/{slug}",
                                "description": desc[:500],
                                "rating": 4.6,
                                "level": "All Levels",
                                "skills": [m["name"] for m in matched],
                            }
                        )
            except Exception:  # noqa: BLE001
                pass

    return courses


async def fetch_udemy_courses(skill_docs: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], bool]:
    """Use official UdemyProvider if API keys are configured; otherwise curated Udemy catalog."""
    if settings.UDEMY_CLIENT_ID and settings.UDEMY_CLIENT_SECRET:
        from app.integrations.udemy import UdemyProvider  # noqa: PLC0415

        provider = UdemyProvider()
        try:
            skill_names = [s["name"] for s in skill_docs[:8]]
            rows = await provider.search(skill_names, [], limit=15)
            if rows:
                out = []
                for r in rows:
                    matched = live_scraper_service.extract_skills_from_text(
                        f"{r.get('title', '')} {r.get('description', '')}", skill_docs
                    )
                    out.append(
                        {
                            "provider": "udemy",
                            "external_id": str(r["external_id"]),
                            "title": r["title"],
                            "url": r["url"],
                            "description": r.get("description", "")[:500],
                            "rating": float(r.get("rating") or 4.6),
                            "level": r.get("level") or "All Levels",
                            "skills": [m["name"] for m in matched] or skill_names[:2],
                        }
                    )
                return out, False
        except Exception:  # noqa: BLE001
            pass
        finally:
            await provider.close()

    return [
        {**item, "provider": "udemy"}
        for item in CURATED_UDEMY_COURSES
    ], True


async def harvest_online_courses(db: Any, source: str) -> dict[str, Any]:
    """Harvest Coursera or Udemy courses and upsert into db.external_courses."""
    skill_docs = [s async for s in db.skills.find({"is_active": True})]
    used_fallback = False

    if source == "coursera":
        items = await fetch_coursera_courses(skill_docs)
    else:
        items, used_fallback = await fetch_udemy_courses(skill_docs)

    now = datetime.now(UTC)
    expires = now + timedelta(days=90)
    new_count = 0
    dupe_count = 0

    for item in items:
        existing = await db.external_courses.find_one(
            {"provider": item["provider"], "external_id": item["external_id"]}
        )
        doc = {
            **item,
            "fetched_at": now,
            "expires_at": expires,
        }
        if existing:
            dupe_count += 1
            await db.external_courses.update_one({"_id": existing["_id"]}, {"$set": doc})
        else:
            await db.external_courses.insert_one(doc)
            new_count += 1

    return {
        "pages_fetched": max(1, len(items) // 5),
        "postings_new": new_count,
        "postings_dupe": dupe_count,
        "used_fallback": used_fallback,
    }
