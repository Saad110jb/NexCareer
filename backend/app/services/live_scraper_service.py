"""Live job harvesting for LinkedIn guest search, Rozee, and public tech job APIs."""
from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}

TECH_QUERIES = (
    "software engineer",
    "machine learning",
    "data analyst",
    "cybersecurity",
    "full stack developer",
)


def infer_career_slug(title: str, description: str = "") -> str:
    text = f"{title} {description}".lower()
    if any(k in text for k in ("ai", "machine learning", "ml ", "nlp", "llm", "deep learning", "pytorch")):
        return "ai-ml-engineer"
    if any(k in text for k in ("data scientist", "data engineer", "analytics", "data analyst", "pandas")):
        return "data-scientist"
    if any(k in text for k in ("security", "cyber", "infosec", "soc ", "penetration")):
        return "cybersecurity-analyst"
    if any(k in text for k in ("devops", "cloud", "kubernetes", "aws", "sre", "infrastructure")):
        return "cloud-devops-engineer"
    if any(k in text for k in ("ux", "ui/ux", "product design", "figma")):
        return "ux-designer"
    if any(k in text for k in ("product manager", "product owner")):
        return "product-manager"
    if any(k in text for k in ("business analyst", "systems analyst")):
        return "business-analyst"
    if any(k in text for k in ("database", "dba", "postgres", "oracle")):
        return "database-administrator"
    if any(k in text for k in ("network", "cisco", "routing")):
        return "network-engineer"
    return "software-engineer"


async def fetch_linkedin_guest_jobs(
    queries: tuple[str, ...] = TECH_QUERIES,
    location: str = "Pakistan",
    limit_per_query: int = 10,
) -> tuple[list[dict[str, Any]], bool]:
    """Fetch public job cards from LinkedIn's unauthenticated guest search endpoint."""
    jobs: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    rate_limited = False

    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True, headers=DEFAULT_HEADERS) as client:
        for query in queries:
            url = (
                "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
                f"?keywords={quote_plus(query)}&location={quote_plus(location)}&start=0"
            )
            try:
                resp = await client.get(url)
            except httpx.HTTPError:
                continue

            if resp.status_code in {429, 999}:
                rate_limited = True
                break
            if resp.status_code != 200:
                continue

            soup = BeautifulSoup(resp.text, "html.parser")
            for card in soup.select("li")[:limit_per_query]:
                title_el = card.select_one("h3.base-search-card__title")
                comp_el = card.select_one("h4.base-search-card__subtitle")
                loc_el = card.select_one("span.job-search-card__location")
                link_el = card.select_one("a.base-card__full-link")
                time_el = card.select_one("time")

                title = title_el.get_text(" ", strip=True) if title_el else ""
                company = comp_el.get_text(" ", strip=True) if comp_el else ""
                loc = loc_el.get_text(" ", strip=True) if loc_el else location
                href = str(link_el.get("href", "")).split("?")[0] if link_el else ""
                posted_at = str(time_el.get("datetime", "")) if time_el and time_el.get("datetime") else datetime.now(UTC).isoformat()

                if not title or not company:
                    continue
                if href and href in seen_urls:
                    continue
                if href:
                    seen_urls.add(href)

                jobs.append(
                    {
                        "title": title,
                        "company": company,
                        "location": loc,
                        "description": f"{title} at {company} ({loc}). Query: {query}.",
                        "url": href,
                        "posted_at": posted_at,
                        "salary_min_pkr": None,
                        "salary_max_pkr": None,
                        "career_slug": infer_career_slug(title, query),
                    }
                )
    return jobs, rate_limited


TECH_FILTER_KEYWORDS = (
    "software", "developer", "engineer", "data", "machine learning", "ai", "ml",
    "python", "react", "node", "cloud", "devops", "cyber", "security", "analyst",
    "ux", "ui", "product", "database", "backend", "frontend", "full stack", "qa",
    "flutter", "mobile", "network", "architect", "java", "typescript",
)


def _is_tech_role(title: str, description: str = "") -> bool:
    text = f"{title} {description[:200]}".lower()
    return any(kw in text for kw in TECH_FILTER_KEYWORDS)


async def fetch_pakistan_ats_jobs(limit: int = 30) -> list[dict[str, Any]]:
    """Fetch live tech jobs from public Greenhouse ATS boards of top Pakistani tech employers."""
    boards = (("gomotive", "Motive"), ("careem", "Careem"))
    pk_hints = ("pakistan", "lahore", "islamabad", "karachi", "remote", "anywhere")
    jobs: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True, headers=DEFAULT_HEADERS) as client:
        for slug, company in boards:
            try:
                resp = await client.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true")
                if resp.status_code != 200:
                    continue
                raw_items = resp.json().get("jobs", [])
            except Exception:  # noqa: BLE001
                continue

            # Prioritize Pakistan/Remote roles first, then other tech roles from these employers
            def _priority(item: dict[str, Any]) -> int:
                loc = str((item.get("location") or {}).get("name", "")).lower()
                return 0 if any(h in loc for h in pk_hints) else 1

            for item in sorted(raw_items, key=_priority):
                title = str(item.get("title", "")).strip()
                if not title or not _is_tech_role(title):
                    continue
                url = str(item.get("absolute_url", ""))
                if url and url in seen_urls:
                    continue
                if url:
                    seen_urls.add(url)
                loc = str((item.get("location") or {}).get("name", "Pakistan") or "Pakistan").strip()
                raw_desc = re.sub(r"<[^>]+>", " ", str(item.get("content", "")))
                desc = re.sub(r"\s+", " ", raw_desc).strip()[:1500] or title
                jobs.append(
                    {
                        "title": title,
                        "company": company,
                        "location": loc,
                        "description": desc,
                        "url": url,
                        "posted_at": str(item.get("updated_at") or datetime.now(UTC).isoformat()),
                        "salary_min_pkr": None,
                        "salary_max_pkr": None,
                        "career_slug": infer_career_slug(title, desc),
                    }
                )
                if len(jobs) >= limit:
                    return jobs
    return jobs


async def fetch_remotive_jobs(limit: int = 25) -> list[dict[str, Any]]:
    """Fetch live remote software-dev jobs from Remotive's free public JSON API."""
    jobs: list[dict[str, Any]] = []
    seen_tc: set[tuple[str, str]] = set()
    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True, headers=DEFAULT_HEADERS) as client:
        try:
            resp = await client.get(f"https://remotive.com/api/remote-jobs?category=software-dev&limit={limit * 2}")
            if resp.status_code == 200:
                for item in resp.json().get("jobs", []):
                    title = str(item.get("title", "")).strip()
                    company = str(item.get("company_name", "")).strip()
                    if not title or not company or not _is_tech_role(title):
                        continue
                    key = (title.lower(), company.lower())
                    if key in seen_tc:
                        continue
                    seen_tc.add(key)
                    raw_desc = re.sub(r"<[^>]+>", " ", str(item.get("description", "")))
                    desc = re.sub(r"\s+", " ", raw_desc).strip()[:1500]
                    jobs.append(
                        {
                            "title": title,
                            "company": company,
                            "location": str(item.get("candidate_required_location", "Remote") or "Remote"),
                            "description": desc or title,
                            "url": str(item.get("url", "")),
                            "posted_at": str(item.get("publication_date") or datetime.now(UTC).isoformat()),
                            "salary_min_pkr": None,
                            "salary_max_pkr": None,
                            "career_slug": infer_career_slug(title, desc),
                        }
                    )
                    if len(jobs) >= limit:
                        break
        except Exception:  # noqa: BLE001
            pass
    return jobs


async def fetch_arbeitnow_jobs(limit: int = 25) -> list[dict[str, Any]]:
    """Fetch live tech jobs from Arbeitnow's free public JSON API."""
    jobs: list[dict[str, Any]] = []
    seen_tc: set[tuple[str, str]] = set()
    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True, headers=DEFAULT_HEADERS) as client:
        try:
            resp = await client.get("https://www.arbeitnow.com/api/job-board-api?page=1")
            if resp.status_code == 200:
                for item in resp.json().get("data", []):
                    title = str(item.get("title", "")).strip()
                    company = str(item.get("company_name", "")).strip()
                    if not title or not company or not _is_tech_role(title):
                        continue
                    key = (title.lower(), company.lower())
                    if key in seen_tc:
                        continue
                    seen_tc.add(key)
                    raw_desc = re.sub(r"<[^>]+>", " ", str(item.get("description", "")))
                    desc = re.sub(r"\s+", " ", raw_desc).strip()[:1500]
                    jobs.append(
                        {
                            "title": title,
                            "company": company,
                            "location": str(item.get("location", "Remote") or "Remote"),
                            "description": desc or title,
                            "url": str(item.get("url", "")),
                            "posted_at": datetime.now(UTC).isoformat(),
                            "salary_min_pkr": None,
                            "salary_max_pkr": None,
                            "career_slug": infer_career_slug(title, desc),
                        }
                    )
                    if len(jobs) >= limit:
                        break
        except Exception:  # noqa: BLE001
            pass
    return jobs


async def fetch_aggregator_pakistan_jobs(limit: int = 25) -> list[dict[str, Any]]:
    """Fetch Pakistan tech jobs from JSearch/SerpApi if configured; returns [] otherwise."""
    try:
        from scraper.sources.public_boards import AggregatorApiSource  # noqa: PLC0415

        raw_list = await AggregatorApiSource(location="Pakistan").fetch_listings("software engineer", page=1)
        return [
            {
                "title": raw.title,
                "company": raw.company,
                "location": raw.location or "Pakistan",
                "description": raw.description or raw.title,
                "url": raw.url,
                "posted_at": raw.posted_at or datetime.now(UTC).isoformat(),
                "salary_min_pkr": None,
                "salary_max_pkr": None,
                "career_slug": infer_career_slug(raw.title, raw.description),
            }
            for raw in raw_list[:limit]
            if raw.title and raw.company
        ]
    except Exception:  # noqa: BLE001
        return []


async def fetch_public_tech_api_jobs(limit: int = 25) -> list[dict[str, Any]]:
    """Fetch live tech job postings from zero-block public JSON APIs (Pakistan ATS, Remotive, Arbeitnow)."""
    jobs: list[dict[str, Any]] = await fetch_pakistan_ats_jobs(limit=min(limit, 15))
    seen_tc: set[tuple[str, str]] = {(j["title"].lower(), j["company"].lower()) for j in jobs}
    if len(jobs) < limit:
        for item in await fetch_remotive_jobs(limit=limit):
            key = (item["title"].lower(), item["company"].lower())
            if key not in seen_tc:
                seen_tc.add(key)
                jobs.append(item)
            if len(jobs) >= limit:
                break
    if len(jobs) < limit:
        for item in await fetch_arbeitnow_jobs(limit=limit):
            key = (item["title"].lower(), item["company"].lower())
            if key not in seen_tc:
                seen_tc.add(key)
                jobs.append(item)
            if len(jobs) >= limit:
                break
    return jobs[:limit]


async def fetch_rozee_jobs(queries: tuple[str, ...] = TECH_QUERIES[:3]) -> list[dict[str, Any]]:
    """Try RozeeJobSource (Selenium if available), then fall back to public tech APIs."""
    try:
        from scraper.sources.rozee import RozeeJobSource  # noqa: PLC0415

        src = RozeeJobSource()
        if src.selectors_path.exists():
            collected: list[dict[str, Any]] = []
            for q in queries:
                raw_list = await src.fetch_listings(q, page=1)
                for raw in raw_list:
                    if not raw.title or not raw.company:
                        continue
                    collected.append(
                        {
                            "title": raw.title,
                            "company": raw.company,
                            "location": raw.location or "Pakistan",
                            "description": raw.description or raw.title,
                            "url": raw.url,
                            "posted_at": raw.posted_at or datetime.now(UTC).isoformat(),
                            "salary_min_pkr": None,
                            "salary_max_pkr": None,
                            "career_slug": infer_career_slug(raw.title, raw.description),
                        }
                    )
            if collected:
                return collected
    except Exception:  # noqa: BLE001
        pass

    return await fetch_public_tech_api_jobs(limit=20)


def extract_skills_from_text(text: str, skills: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Match job title/description against active skill catalog."""
    lower = text.lower()
    matched: list[dict[str, Any]] = []
    seen: set[str] = set()
    for skill in skills:
        sid = str(skill.get("_id", ""))
        name = str(skill.get("name", ""))
        terms = [name, *(skill.get("aliases") or [])]
        for term in terms:
            t = str(term).strip().lower()
            if not t:
                continue
            pattern = rf"(?<!\w){re.escape(t)}(?!\w)" if len(t) <= 3 else re.escape(t)
            if re.search(pattern, lower):
                if sid not in seen:
                    seen.add(sid)
                    matched.append({"skill_id": sid, "name": name, "confidence": 0.85})
                break
    return matched


def compute_job_hash(title: str, company: str, location: str, source: str, url: str = "") -> str:
    canonical = (
        f"{source}|{url.strip()}".casefold()
        if url.strip()
        else f"{title}|{company}|{location}|{source}".casefold()
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()
