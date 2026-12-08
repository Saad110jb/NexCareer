"""
NexCareer Scraper — Zero-block public JSON job sources.

Includes:
1. GreenhouseBoardSource: Public ATS JSON boards of major Pakistani tech employers (Motive, Careem, etc.).
2. RemotiveJobSource: Free public Remote Tech Jobs JSON API (no API key required).
3. ArbeitnowJobSource: Free public Tech Job Board JSON API (no API key required).
4. AggregatorApiSource: Optional JSearch (RapidAPI) / SerpApi Google Jobs filtered by Pakistan.
"""
from __future__ import annotations

import html
import os
import re
from datetime import UTC, datetime
from typing import Any

import httpx

from scraper.sources.base import JobSource, RawJob

DEFAULT_HEADERS = {
    "User-Agent": "NexCareer-MarketIntel/2.0 (+https://nexcareer.nu.edu.pk)",
    "Accept": "application/json",
}

DEFAULT_PAKISTAN_GH_BOARDS: tuple[tuple[str, str], ...] = (
    ("gomotive", "Motive"),
    ("careem", "Careem"),
)

TECH_KEYWORDS = (
    "software", "developer", "engineer", "data", "machine learning", "ai", "ml",
    "python", "react", "node", "cloud", "devops", "cyber", "security", "analyst",
    "ux", "ui", "product", "database", "backend", "frontend", "full stack", "qa",
    "flutter", "mobile", "network", "architect", "java", "typescript", "sre",
)

PAKISTAN_LOCATION_HINTS = (
    "pakistan", "lahore", "islamabad", "karachi", "rawalpindi",
    "faisalabad", "multan", "peshawar", "remote", "anywhere", "worldwide",
)


def _clean_html(raw_html: str, limit: int = 2000) -> str:
    if not raw_html:
        return ""
    unescaped = html.unescape(raw_html)
    stripped = re.sub(r"<[^>]+>", " ", unescaped)
    return re.sub(r"\s+", " ", stripped).strip()[:limit]


def _matches_query(text: str, query: str) -> bool:
    if not query.strip():
        return True
    haystack = text.casefold()
    terms = [t for t in query.casefold().split() if len(t) >= 2]
    return any(term in haystack for term in terms)


_TECH_TITLE_RE = re.compile(
    r"\b(software|developer|engineer|engineering|data|machine learning|ai|ml|nlp|llm|"
    r"python|react|node|cloud|devops|cyber|security|analyst|analytics|ux|ui/ux|"
    r"product manager|product design|database|dba|backend|back-end|frontend|front-end|"
    r"full[- ]?stack|qa|quality assurance|flutter|mobile|ios|android|network|architect|"
    r"java|typescript|sre|site reliability|devops|infrastructure|scrum|blockchain)\b",
    re.IGNORECASE,
)


def _is_tech_role(title: str, description: str = "") -> bool:
    return bool(_TECH_TITLE_RE.search(title or ""))


class GreenhouseBoardSource(JobSource):
    """Fetches public JSON job boards from Greenhouse ATS for top Pakistani tech employers."""

    name = "pakistan_ats"
    rate_limit = 0.5

    def __init__(
        self,
        boards: tuple[tuple[str, str], ...] | None = None,
        pakistan_only: bool = False,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        if boards is not None:
            self.boards = boards
        else:
            env_boards = os.getenv("PAKISTAN_ATS_BOARDS", "").strip()
            if env_boards:
                parsed: list[tuple[str, str]] = []
                for entry in env_boards.split(","):
                    slug = entry.strip()
                    if slug:
                        parsed.append((slug, slug.title()))
                self.boards = tuple(parsed) or DEFAULT_PAKISTAN_GH_BOARDS
            else:
                self.boards = DEFAULT_PAKISTAN_GH_BOARDS
        self.pakistan_only = pakistan_only
        self._client = client

    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        if page > 1:
            return []
        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=DEFAULT_HEADERS)
        results: list[RawJob] = []
        try:
            for slug, company_label in self.boards:
                url = f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true"
                try:
                    resp = await client.get(url)
                    if resp.status_code != 200:
                        continue
                    payload = resp.json()
                except Exception:  # noqa: BLE001
                    continue

                for item in payload.get("jobs", []):
                    title = str(item.get("title") or "").strip()
                    if not title:
                        continue
                    loc_obj = item.get("location") or {}
                    location = str(loc_obj.get("name") if isinstance(loc_obj, dict) else loc_obj or "Remote").strip()
                    desc = _clean_html(str(item.get("content") or "")) or title
                    if not _is_tech_role(title, desc):
                        continue
                    if self.pakistan_only and not any(h in location.casefold() for h in PAKISTAN_LOCATION_HINTS):
                        continue
                    if not _matches_query(f"{title} {desc} {location}", query):
                        continue
                    results.append(
                        RawJob(
                            title=title,
                            company=company_label,
                            location=location or "Pakistan",
                            description=desc,
                            salary_text="",
                            posted_at=str(item.get("updated_at") or datetime.now(UTC).isoformat()),
                            url=str(item.get("absolute_url") or ""),
                            source=self.name,
                            raw_data=item,
                        )
                    )
        finally:
            if owns_client:
                await client.aclose()
        return results


class RemotiveJobSource(JobSource):
    """Fetches live remote tech jobs from Remotive's free public JSON API."""

    name = "remotive"
    rate_limit = 1.0
    API_URL = "https://remotive.com/api/remote-jobs"

    def __init__(self, limit: int = 50, client: httpx.AsyncClient | None = None) -> None:
        self.limit = limit
        self._client = client

    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        if page > 1:
            return []
        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=DEFAULT_HEADERS)
        params: dict[str, Any] = {"category": "software-dev", "limit": self.limit}
        if query.strip():
            params["search"] = query.strip()
        try:
            resp = await client.get(self.API_URL, params=params)
            resp.raise_for_status()
            payload = resp.json()
        finally:
            if owns_client:
                await client.aclose()

        results: list[RawJob] = []
        for item in payload.get("jobs", []):
            title = str(item.get("title") or "").strip()
            company = str(item.get("company_name") or "").strip()
            if not title or not company:
                continue
            desc = _clean_html(str(item.get("description") or "")) or title
            if not _is_tech_role(title, desc):
                continue
            results.append(
                RawJob(
                    title=title,
                    company=company,
                    location=str(item.get("candidate_required_location") or "Remote").strip(),
                    description=desc,
                    salary_text=str(item.get("salary") or ""),
                    posted_at=str(item.get("publication_date") or datetime.now(UTC).isoformat()),
                    url=str(item.get("url") or ""),
                    source=self.name,
                    raw_data=item,
                )
            )
        return results


class ArbeitnowJobSource(JobSource):
    """Fetches live tech jobs from Arbeitnow's free public JSON API."""

    name = "arbeitnow"
    rate_limit = 1.0
    API_URL = "https://www.arbeitnow.com/api/job-board-api"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=DEFAULT_HEADERS)
        try:
            resp = await client.get(self.API_URL, params={"page": page})
            resp.raise_for_status()
            payload = resp.json()
        finally:
            if owns_client:
                await client.aclose()

        results: list[RawJob] = []
        for item in payload.get("data", []):
            title = str(item.get("title") or "").strip()
            company = str(item.get("company_name") or "").strip()
            if not title or not company:
                continue
            desc = _clean_html(str(item.get("description") or "")) or title
            if not _is_tech_role(title, desc):
                continue
            if not _matches_query(f"{title} {desc}", query):
                continue
            created = item.get("created_at")
            posted_at = (
                datetime.fromtimestamp(int(created), tz=UTC).isoformat()
                if isinstance(created, (int, float))
                else datetime.now(UTC).isoformat()
            )
            results.append(
                RawJob(
                    title=title,
                    company=company,
                    location=str(item.get("location") or "Remote").strip(),
                    description=desc,
                    salary_text="",
                    posted_at=posted_at,
                    url=str(item.get("url") or ""),
                    source=self.name,
                    raw_data=item,
                )
            )
        return results


class AggregatorApiSource(JobSource):
    """Optional JSearch (RapidAPI) / SerpApi Google Jobs adapter filtered for Pakistan."""

    name = "aggregator"
    rate_limit = 1.0

    def __init__(
        self,
        jsearch_key: str | None = None,
        serpapi_key: str | None = None,
        location: str = "Pakistan",
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.jsearch_key = jsearch_key if jsearch_key is not None else os.getenv("JSEARCH_API_KEY", "")
        self.serpapi_key = serpapi_key if serpapi_key is not None else os.getenv("SERPAPI_API_KEY", "")
        self.location = location
        self._client = client

    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        if not self.jsearch_key and not self.serpapi_key:
            return []
        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=DEFAULT_HEADERS)
        q = f"{query.strip() or 'software engineer'} in {self.location}"
        results: list[RawJob] = []
        try:
            if self.jsearch_key:
                resp = await client.get(
                    "https://jsearch.p.rapidapi.com/search",
                    params={"query": q, "page": str(page), "num_pages": "1"},
                    headers={
                        "X-RapidAPI-Key": self.jsearch_key,
                        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                    },
                )
                resp.raise_for_status()
                for item in resp.json().get("data", []):
                    title = str(item.get("job_title") or "").strip()
                    company = str(item.get("employer_name") or "").strip()
                    if not title or not company:
                        continue
                    loc = ", ".join(p for p in (item.get("job_city"), item.get("job_country")) if p) or self.location
                    results.append(
                        RawJob(
                            title=title,
                            company=company,
                            location=loc,
                            description=_clean_html(str(item.get("job_description") or "")) or title,
                            salary_text="",
                            posted_at=str(item.get("job_posted_at_datetime_utc") or datetime.now(UTC).isoformat()),
                            url=str(item.get("job_apply_link") or ""),
                            source=self.name,
                            raw_data=item,
                        )
                    )
            elif self.serpapi_key and page == 1:
                resp = await client.get(
                    "https://serpapi.com/search.json",
                    params={"engine": "google_jobs", "q": q, "api_key": self.serpapi_key},
                )
                resp.raise_for_status()
                for item in resp.json().get("jobs_results", []):
                    title = str(item.get("title") or "").strip()
                    company = str(item.get("company_name") or "").strip()
                    if not title or not company:
                        continue
                    apply_links = item.get("apply_options") or []
                    apply_url = str(apply_links[0].get("link", "")) if apply_links and isinstance(apply_links[0], dict) else ""
                    results.append(
                        RawJob(
                            title=title,
                            company=company,
                            location=str(item.get("location") or self.location),
                            description=_clean_html(str(item.get("description") or "")) or title,
                            salary_text="",
                            posted_at=datetime.now(UTC).isoformat(),
                            url=apply_url,
                            source=self.name,
                            raw_data=item,
                        )
                    )
        finally:
            if owns_client:
                await client.aclose()
        return results
