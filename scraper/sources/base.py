"""
NexCareer Scraper — Base job source class (Section 10).

All scrapers extend JobSource. Concrete implementations in Phase 6.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class RawJob:
    """Raw job posting from a source, before normalisation."""
    title: str = ""
    company: str = ""
    location: str = ""
    description: str = ""
    salary_text: str = ""
    posted_at: str = ""
    url: str = ""
    source: str = ""
    raw_data: dict[str, Any] = field(default_factory=dict)


class JobSource(ABC):
    """Base class for job data sources."""

    name: str = "base"
    rate_limit: float = 2.0  # seconds between requests
    robots_policy: bool = True  # respect robots.txt
    enabled: bool = True

    @abstractmethod
    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        """Fetch raw job listings from the source."""
        ...

    def parse(self, raw: RawJob) -> dict[str, Any]:
        """Convert RawJob to normalised format. Override for custom parsing."""
        return {
            "title": raw.title,
            "company": raw.company,
            "location": raw.location,
            "description": raw.description,
            "salary_text": raw.salary_text,
            "posted_at": raw.posted_at,
            "url": raw.url,
            "source": self.name,
        }
