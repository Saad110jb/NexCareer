"""
NexCareer — Import alumni CSV data.

Run via: python scripts/import_alumni.py <path_to_csv>
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ai-engine"))
from engine.ml.features import DOMAINS


def normalize_alumni_csv(source_path: str | Path, output_path: str | Path) -> int:
    count = 0
    with Path(source_path).open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        if not reader.fieldnames:
            raise ValueError("Alumni CSV must have a header row.")
        with Path(output_path).open("w", newline="", encoding="utf-8") as output:
            writer = csv.DictWriter(
                output,
                fieldnames=["alumni_id", "career_label", "profile_json", "source"],
            )
            writer.writeheader()
            for row_number, row in enumerate(reader, start=2):
                label = _career_label(row.get("career_label") or row.get("career") or "")
                if not label:
                    continue
                profile = _profile_from_row(row)
                writer.writerow(
                    {
                        "alumni_id": row.get("alumni_id") or row.get("roll_no") or f"REAL-{row_number}",
                        "career_label": label,
                        "profile_json": json.dumps(profile, separators=(",", ":")),
                        "source": "real",
                    }
                )
                count += 1
    return count


def _career_label(value: str) -> str:
    return "_".join(value.strip().lower().replace("/", " ").replace("-", " ").split())


def _profile_from_row(row: dict[str, str | None]) -> dict:
    if row.get("profile_json"):
        profile = json.loads(row["profile_json"])
        if not isinstance(profile, dict):
            raise ValueError("profile_json must contain a JSON object.")
        return profile
    domain_gpa = _parse_mapping(row.get("domain_gpa"))
    course_counts = _parse_mapping(row.get("course_counts"))
    interest_weights = _parse_mapping(row.get("interest_weights"))
    verified_skills = _parse_mapping(row.get("verified_skills"))
    for domain in DOMAINS:
        for prefix, target in (
            ("domain_gpa_", domain_gpa),
            ("course_count_", course_counts),
            ("interest_", interest_weights),
        ):
            value = row.get(prefix + domain)
            if value not in (None, ""):
                target[domain] = float(value)
    for column, value in row.items():
        if column.startswith("skill_") and value not in (None, ""):
            verified_skills[column.removeprefix("skill_")] = float(value)
    return {
        "cgpa": _to_float(row.get("cgpa")),
        "current_semester": _to_float(row.get("current_semester") or row.get("semester")),
        "profile_completeness": _to_float(row.get("profile_completeness")),
        "assessment_count": _to_float(row.get("assessment_count")),
        "avg_assessment_score": _to_float(row.get("avg_assessment_score")),
        "domain_gpa": domain_gpa,
        "course_counts": course_counts,
        "interest_weights": interest_weights,
        "verified_skills": verified_skills,
    }


def _parse_mapping(value: str | None) -> dict:
    if not value:
        return {}
    result = json.loads(value)
    if not isinstance(result, dict):
        raise ValueError("Nested profile columns must contain JSON objects.")
    return result


def _to_float(value: str | None):
    return float(value) if value not in (None, "") else None


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Normalize real alumni outcome data.")
    parser.add_argument("source_csv")
    parser.add_argument("--output", default="ai-engine/engine/ml/data/real_alumni.csv")
    arguments = parser.parse_args()
    imported = normalize_alumni_csv(arguments.source_csv, arguments.output)
    print(f"Imported {imported} real alumni rows.")
