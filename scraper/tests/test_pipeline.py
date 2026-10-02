from __future__ import annotations

import csv

from scraper.pipeline import normalize_job, parse_salary_pkr
from scraper.sources.base import RawJob
from scraper.sources.csv_source import CsvJobSource


def test_normalization_strips_markup_parses_salary_and_stable_hash():
    first = normalize_job(RawJob(
        title="<b>Data Engineer</b>", company="Acme", location="Lahore",
        description="<p>Python&nbsp;and SQL</p>", salary_text="PKR 80k-1.2 lakh",
        posted_at="2026-09-20", source="csv",
    ))
    second = normalize_job(RawJob(
        title="Data Engineer", company="ACME", location="Lahore",
        description="Python and SQL", posted_at="2026-09-20", source="csv",
    ))
    assert first is not None and second is not None
    assert first["title"] == "Data Engineer"
    assert first["description"] == "Python and SQL"
    assert (first["salary_min_pkr"], first["salary_max_pkr"]) == (80_000, 120_000)
    assert first["hash"] == second["hash"]
    assert parse_salary_pkr("Rs. 95,000") == (95_000, 95_000)


def test_csv_source_reads_rows_and_filters_query(tmp_path):
    source_dir = tmp_path / "jobs"
    source_dir.mkdir()
    with (source_dir / "listings.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=["title", "company", "location", "description"])
        writer.writeheader()
        writer.writerow({"title": "Python Developer", "company": "Acme", "location": "Lahore", "description": "API work"})
        writer.writerow({"title": "Accountant", "company": "Beta", "location": "Karachi", "description": "Finance"})

    source = CsvJobSource(str(source_dir))
    jobs = source._read_csv_files("python")
    assert len(jobs) == 1
    assert jobs[0].title == "Python Developer"
    assert jobs[0].source == "csv"