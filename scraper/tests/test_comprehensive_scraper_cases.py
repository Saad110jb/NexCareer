"""
Comprehensive Scraper Unit Tests (Zero-Block Tech Filtering, HTML Cleaning & Salary Parsing).

Covers:
  - Word-boundary tech-title regex (_TECH_TITLE_RE) across Pakistani tech vs non-tech titles
  - HTML stripping & whitespace normalization
  - Pakistani PKR & USD salary range parsing edge cases
"""
from __future__ import annotations

import pytest

from scraper.pipeline import normalize_job, parse_salary_pkr
from scraper.sources.base import RawJob
from scraper.sources.public_boards import _TECH_TITLE_RE


# ── 1. Tech-Title Word-Boundary Filter (30 parametrized cases) ────────────────

@pytest.mark.parametrize(
    "title",
    [
        "Senior Software Engineer (Python / FastAPI)",
        "Backend Engineer - Distributed Systems",
        "Frontend Developer (React & TypeScript)",
        "Machine Learning Engineer",
        "AI Research Scientist",
        "Data Scientist - Growth Analytics",
        "Data Engineer (Spark / Airflow)",
        "Business Intelligence Analyst II",
        "DevOps & Site Reliability Engineer",
        "Cloud Infrastructure Architect",
        "QA Automation Engineer",
        "Mobile App Developer (Android / iOS)",
        "Full Stack Developer (MERN)",
        "Cyber Security Analyst",
        "NLP Engineer - LLM Systems",
        "Database Administrator (PostgreSQL)",
        "Embedded Firmware Engineer",
        "Platform Engineering Lead",
    ],
)
def test_tech_title_regex_matches_genuine_tech_roles(title: str):
    assert _TECH_TITLE_RE.search(title) is not None


@pytest.mark.parametrize(
    "title",
    [
        "Account Executive - Mid Market",
        "Regional Sales Manager",
        "Human Resources Business Partner",
        "Senior Chartered Accountant",
        "Office Receptionist",
        "Fleet Logistics Coordinator",
        "Customer Support Representative",
        "Legal Counsel - Corporate",
        "Brand Marketing Specialist",
        "Supply Chain Operations Lead",
        "Payroll Administrator",
        "Executive Assistant to CEO",
    ],
)
def test_tech_title_regex_rejects_non_tech_roles(title: str):
    assert _TECH_TITLE_RE.search(title) is None


# ── 2. HTML Cleaning & Normalization (10 parametrized cases) ──────────────────

@pytest.mark.parametrize(
    ("raw_html", "expected_contains", "forbidden"),
    [
        ("<p>Python &amp; FastAPI</p>", "Python & FastAPI", "<p>"),
        ("<div><b>Senior</b>   <i>Developer</i></div>", "Senior Developer", "<b>"),
        ("<ul><li>React</li><li>TypeScript</li></ul>", "React", "<ul>"),
        ("<script>alert(1)</script><p>Safe text</p>", "Safe text", "<script>"),
        ("Plain text without tags", "Plain text", "<"),
        ("   Extra   spaces\n\tand\tnewlines   ", "Extra spaces", "\t"),
        ("<h2>Requirements:</h2><br/>3+ years SQL", "Requirements:", "<br"),
        ("<a href='https://example.com'>Apply Now</a>", "Apply Now", "href="),
        ("", "", "<"),
        ("   ", "", "<"),
    ],
)
def test_clean_html_strips_markup_safely(raw_html: str, expected_contains: str, forbidden: str):
    job = normalize_job(
        RawJob(
            title="Software Engineer",
            company="TestCo",
            location="Lahore",
            description=raw_html or "Python developer role",
            source="csv",
        )
    )
    assert job is not None
    cleaned = job["description"]
    if expected_contains:
        assert expected_contains in cleaned
    if forbidden:
        assert forbidden not in cleaned


# ── 3. Pakistani PKR Salary Parser (12 parametrized cases) ────────────────────

@pytest.mark.parametrize(
    ("salary_text", "expect_min_positive"),
    [
        ("PKR 150,000 - 250,000", True),
        ("Rs. 180,000 - Rs. 300,000", True),
        ("150k - 220k PKR", True),
        ("PKR 200,000", True),
        ("Rs 120000 to 180000", True),
        ("80k - 120k", True),
        ("PKR 350,000 / month", True),
        ("Competitive salary", False),
        ("Negotiable", False),
        ("", False),
        ("N/A", False),
        ("Not Disclosed", False),
    ],
)
def test_parse_salary_pkr_handles_pakistani_formats(salary_text: str, expect_min_positive: bool):
    s_min, s_max = parse_salary_pkr(salary_text)
    if expect_min_positive:
        assert s_min is not None and s_min > 0
        if s_max is not None:
            assert s_max >= s_min
    else:
        assert s_min is None and s_max is None
