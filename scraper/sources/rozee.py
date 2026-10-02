from __future__ import annotations

import asyncio
import os
from pathlib import Path
from urllib.parse import quote_plus

import yaml
from bs4 import BeautifulSoup
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

from scraper.sources.base import JobSource, RawJob


class RozeeJobSource(JobSource):
    name = "rozee"
    rate_limit = 3.0

    def __init__(self, selectors_path: str | None = None) -> None:
        self.selectors_path = Path(selectors_path or os.getenv("ROZEE_SELECTORS", "/app/sources/rozee.selectors.yaml"))
        self.search_url = os.getenv("ROZEE_SEARCH_URL", "https://www.rozee.pk/job/jsearch/q/")

    async def fetch_listings(self, query: str, page: int = 1) -> list[RawJob]:
        return await asyncio.to_thread(self._fetch_page, query, page)

    def _fetch_page(self, query: str, page: int) -> list[RawJob]:
        selectors = yaml.safe_load(self.selectors_path.read_text(encoding="utf-8"))
        options = Options()
        options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--disable-gpu")
        if binary := os.getenv("CHROME_BINARY"):
            options.binary_location = binary
        driver = webdriver.Chrome(options=options)
        try:
            driver.set_page_load_timeout(25)
            driver.get(f"{self.search_url}{quote_plus(query)}?page={page}")
            soup = BeautifulSoup(driver.page_source, "lxml")
        finally:
            driver.quit()

        jobs: list[RawJob] = []
        for card in soup.select(selectors["card"]):
            title = _select_text(card, selectors["title"])
            company = _select_text(card, selectors["company"])
            location = _select_text(card, selectors["location"])
            description = _select_text(card, selectors["description"])
            salary = _select_text(card, selectors.get("salary", ""))
            posted = _select_text(card, selectors.get("posted_at", ""))
            anchor = card.select_one(selectors["url"])
            jobs.append(RawJob(title, company, location, description, salary, posted,
                               anchor.get("href", "") if anchor else "", self.name))
        return jobs


def _select_text(element, selector: str) -> str:
    if not selector:
        return ""
    match = element.select_one(selector)
    return match.get_text(" ", strip=True) if match else ""