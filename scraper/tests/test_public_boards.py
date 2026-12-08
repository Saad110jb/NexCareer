from __future__ import annotations

import httpx
import pytest
from mongomock_motor import AsyncMongoMockClient

from scraper.pipeline.runner import ScrapePipeline
from scraper.sources.public_boards import (
    AggregatorApiSource,
    ArbeitnowJobSource,
    GreenhouseBoardSource,
    RemotiveJobSource,
)


@pytest.mark.asyncio
async def test_greenhouse_source_parses_and_filters_pakistan_tech_jobs():
    def _handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "jobs": [
                    {
                        "title": "Senior Backend Engineer (Python)",
                        "location": {"name": "Lahore, Pakistan"},
                        "content": "&lt;p&gt;Build FastAPI and Docker services.&lt;/p&gt;",
                        "updated_at": "2026-11-20T10:00:00Z",
                        "absolute_url": "https://job-boards.greenhouse.io/gomotive/jobs/1",
                    },
                    {
                        "title": "Office Receptionist",
                        "location": {"name": "Lahore, Pakistan"},
                        "content": "<p>Front desk duties</p>",
                        "absolute_url": "https://job-boards.greenhouse.io/gomotive/jobs/2",
                    },
                    {
                        "title": "Staff ML Engineer",
                        "location": {"name": "New York, USA"},
                        "content": "<p>PyTorch pipelines</p>",
                        "absolute_url": "https://job-boards.greenhouse.io/gomotive/jobs/3",
                    },
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_handler)) as client:
        src = GreenhouseBoardSource(boards=(("gomotive", "Motive"),), pakistan_only=True, client=client)
        jobs = await src.fetch_listings("python")

    assert len(jobs) == 1
    assert jobs[0].title == "Senior Backend Engineer (Python)"
    assert jobs[0].company == "Motive"
    assert jobs[0].location == "Lahore, Pakistan"
    assert "FastAPI and Docker" in jobs[0].description
    assert "<p>" not in jobs[0].description
    assert jobs[0].source == "pakistan_ats"


@pytest.mark.asyncio
async def test_remotive_source_parses_remote_tech_jobs():
    def _handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "jobs": [
                    {
                        "title": "Full Stack TypeScript Engineer",
                        "company_name": "RemoteCo",
                        "candidate_required_location": "Worldwide",
                        "description": "<div>React, Node.js, and PostgreSQL</div>",
                        "salary": "$90k - $120k",
                        "publication_date": "2026-11-25T12:00:00",
                        "url": "https://remotive.com/remote-jobs/123",
                    }
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_handler)) as client:
        src = RemotiveJobSource(limit=10, client=client)
        jobs = await src.fetch_listings("typescript")

    assert len(jobs) == 1
    assert jobs[0].company == "RemoteCo"
    assert jobs[0].location == "Worldwide"
    assert jobs[0].source == "remotive"


@pytest.mark.asyncio
async def test_arbeitnow_source_parses_timestamp_and_filters_query():
    def _handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "data": [
                    {
                        "title": "Cloud DevOps Engineer",
                        "company_name": "EuroTech",
                        "location": "Remote",
                        "description": "<p>Kubernetes, Docker, AWS Terraform</p>",
                        "created_at": 1764000000,
                        "url": "https://www.arbeitnow.com/view/cloud-devops",
                    },
                    {
                        "title": "Sales Manager",
                        "company_name": "RetailCo",
                        "location": "Berlin",
                        "description": "<p>B2B sales</p>",
                        "created_at": 1764000000,
                        "url": "https://www.arbeitnow.com/view/sales",
                    },
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_handler)) as client:
        src = ArbeitnowJobSource(client=client)
        jobs = await src.fetch_listings("kubernetes")

    assert len(jobs) == 1
    assert jobs[0].title == "Cloud DevOps Engineer"
    assert jobs[0].source == "arbeitnow"
    assert "T" in jobs[0].posted_at


@pytest.mark.asyncio
async def test_aggregator_source_handles_missing_keys_and_jsearch_and_serpapi():
    # No keys -> empty list without network calls
    empty_src = AggregatorApiSource(jsearch_key="", serpapi_key="")
    assert await empty_src.fetch_listings("python") == []

    # JSearch mock
    def _jsearch_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("x-rapidapi-key") == "test-key"
        return httpx.Response(
            200,
            json={
                "data": [
                    {
                        "job_title": "Data Scientist",
                        "employer_name": "Systems Limited",
                        "job_city": "Lahore",
                        "job_country": "Pakistan",
                        "job_description": "Python, SQL, and XGBoost modeling",
                        "job_apply_link": "https://example.pk/jobs/1",
                    }
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_jsearch_handler)) as client:
        src = AggregatorApiSource(jsearch_key="test-key", serpapi_key="", client=client)
        jobs = await src.fetch_listings("data scientist")
    assert len(jobs) == 1
    assert jobs[0].location == "Lahore, Pakistan"

    # SerpApi mock
    def _serp_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "jobs_results": [
                    {
                        "title": "Frontend Developer",
                        "company_name": "Arbisoft",
                        "location": "Lahore, Pakistan",
                        "description": "React and TypeScript",
                        "apply_options": [{"link": "https://example.pk/jobs/2"}],
                    }
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_serp_handler)) as client:
        src = AggregatorApiSource(jsearch_key="", serpapi_key="serp-key", client=client)
        jobs = await src.fetch_listings("frontend")
    assert len(jobs) == 1
    assert jobs[0].company == "Arbisoft"
    assert jobs[0].url == "https://example.pk/jobs/2"


@pytest.mark.asyncio
async def test_pipeline_ingests_and_deduplicates_pakistan_ats_jobs():
    client = AsyncMongoMockClient()
    db = client["nexcareer_scraper_test"]
    await db.job_postings.create_index("hash", unique=True)

    def _gh_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "jobs": [
                    {
                        "title": "AI Engineer",
                        "location": {"name": "Islamabad, Pakistan"},
                        "content": "<p>Python, PyTorch, Docker</p>",
                        "updated_at": "2026-11-28",
                        "absolute_url": "https://job-boards.greenhouse.io/gomotive/jobs/99",
                    }
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_gh_handler)) as http_client:
        src = GreenhouseBoardSource(boards=(("gomotive", "Motive"),), client=http_client)
        src.rate_limit = 0
        ai_mock = httpx.AsyncClient(
            base_url="http://ai-mock",
            transport=httpx.MockTransport(lambda req: httpx.Response(503)),
        )
        pipeline = ScrapePipeline(db, ai_client=ai_mock)
        first = await pipeline.run(src, query="ai")
        second = await pipeline.run(src, query="ai")
        await ai_mock.aclose()

    assert first["status"] == "completed"
    assert first["postings_new"] == 1
    assert second["postings_new"] == 0
    assert second["postings_dupe"] == 1
    assert await db.market_snapshots.count_documents({}) == 1
