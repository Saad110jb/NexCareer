from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime
from html import unescape
from html.parser import HTMLParser
from typing import Any

from scraper.sources.base import RawJob


def normalize_job(raw: RawJob, scraped_at: datetime | None = None) -> dict[str, Any] | None:
	"""Clean a raw listing and produce the stable Mongo posting shape."""
	title = _clean(raw.title)
	company = _clean(raw.company)
	location = _clean(raw.location)
	description = _clean(raw.description)
	if not title or not company or not location:
		return None

	posted_at = _parse_date(raw.posted_at)
	canonical = "|".join((title.casefold(), company.casefold(), location.casefold(), posted_at[:10]))
	salary_min, salary_max = parse_salary_pkr(raw.salary_text)
	return {
		"source": raw.source,
		"external_id": raw.url or hashlib.sha256(canonical.encode()).hexdigest(),
		"title": title,
		"normalized_role": None,
		"company": company,
		"location": location,
		"salary_min_pkr": salary_min,
		"salary_max_pkr": salary_max,
		"currency": "PKR" if salary_min is not None else None,
		"description": description,
		"extracted_skills": [],
		"posted_at": posted_at,
		"scraped_at": (scraped_at or datetime.now(UTC)).isoformat(),
		"scrape_run_id": None,
		"hash": hashlib.sha256(canonical.encode("utf-8")).hexdigest(),
		"url": raw.url,
	}


def parse_salary_pkr(value: str) -> tuple[int | None, int | None]:
	"""Parse common PKR monthly ranges such as 'PKR 80k-120k' or 'Rs 100,000'."""
	text = value.casefold().replace(",", "")
	numbers = re.findall(r"(\d+(?:\.\d+)?)\s*(k|lakh|lac)?", text)
	amounts: list[int] = []
	for number, unit in numbers:
		amount = float(number)
		if unit == "k":
			amount *= 1_000
		elif unit in {"lakh", "lac"}:
			amount *= 100_000
		if amount >= 10_000:
			amounts.append(round(amount))
	if not amounts:
		return None, None
	amounts.sort()
	return amounts[0], amounts[-1]


def _clean(value: str) -> str:
	parser = _TextExtractor()
	parser.feed(unescape(value or ""))
	text = " ".join(parser.parts)
	return re.sub(r"\s+", " ", text).strip()


def _parse_date(value: str) -> str:
	if not value:
		return datetime.now(UTC).date().isoformat()
	try:
		return datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
	except ValueError:
		return value[:10]


class _TextExtractor(HTMLParser):
	def __init__(self) -> None:
		super().__init__()
		self.parts: list[str] = []

	def handle_data(self, data: str) -> None:
		self.parts.append(data)
