from __future__ import annotations

import argparse
import csv
import json
import random
from pathlib import Path
from typing import Any

from engine.ml.features import DOMAINS, TOP_SKILLS

CAREER_AFFINITIES = {
    "software_engineer": (0, 0, 0, 0, 0, 1, 0, 0),
    "data_scientist": (0, 1, 0, 0, 0, 0, 0, 1),
    "ai_ml_engineer": (1, 1, 0, 0, 0, 1, 0, 1),
    "cybersecurity_analyst": (1, 0, 0, 0, 1, 0, 1, 0),
    "cloud_devops_engineer": (1, 0, 0, 0, 0, 1, 1, 0),
    "product_manager": (0, 0, 1, 0, 0, 0, 0, 0),
    "ux_designer": (0, 0, 0, 1, 0, 0, 0, 0),
    "business_analyst": (0, 1, 1, 0, 0, 0, 0, 1),
    "database_administrator": (1, 1, 0, 0, 0, 0, 0, 1),
    "network_engineer": (1, 0, 0, 0, 1, 0, 1, 0),
    "full_stack_developer": (1, 0, 0, 1, 0, 1, 0, 0),
    "frontend_developer": (1, 0, 0, 1, 0, 0, 0, 0),
    "backend_developer": (1, 1, 0, 0, 0, 1, 0, 0),
    "mobile_app_developer": (1, 0, 0, 1, 0, 0, 0, 0),
}

CAREER_SKILLS = {
    "software_engineer": ("python", "javascript", "data_structures", "algorithms", "git", "rest_apis"),
    "data_scientist": ("python", "sql", "statistics", "pandas", "machine_learning", "data_visualization"),
    "ai_ml_engineer": ("python", "machine_learning", "deep_learning", "statistics", "docker", "algorithms"),
    "cybersecurity_analyst": ("linux", "networking", "cybersecurity", "cryptography", "security_tools", "python"),
    "cloud_devops_engineer": ("cloud_computing", "docker", "kubernetes", "linux", "git", "testing"),
    "product_manager": ("product_strategy", "communication", "leadership", "agile", "project_management"),
    "ux_designer": ("user_research", "figma", "communication", "problem_solving"),
    "business_analyst": ("sql", "communication", "problem_solving", "data_visualization", "project_management"),
    "database_administrator": ("sql", "database_design", "linux", "python", "security_tools"),
    "network_engineer": ("networking", "linux", "cybersecurity", "cloud_computing", "problem_solving"),
    "full_stack_developer": ("javascript", "python", "git", "rest_apis", "database_design", "docker"),
    "frontend_developer": ("javascript", "figma", "git", "rest_apis", "problem_solving"),
    "backend_developer": ("python", "sql", "rest_apis", "database_design", "docker", "linux"),
    "mobile_app_developer": ("javascript", "git", "rest_apis", "data_structures", "problem_solving"),
}


def generate_seed_alumni(output_path: str | Path, rows: int = 3000, seed: int = 3411) -> int:
    if rows < 3000:
        raise ValueError("Synthetic alumni seed must contain at least 3,000 records.")
    rng = random.Random(seed)
    labels = tuple(CAREER_AFFINITIES)
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=["alumni_id", "career_label", "profile_json"])
        writer.writeheader()
        for row_index in range(rows):
            label = labels[row_index % len(labels)]
            profile = _profile_for_career(label, rng)
            writer.writerow(
                {
                    "alumni_id": f"SYN-{row_index + 1:05d}",
                    "career_label": label,
                    "profile_json": json.dumps(profile, separators=(",", ":")),
                }
            )
    return rows


def _profile_for_career(career: str, rng: random.Random) -> dict[str, Any]:
    affinities = CAREER_AFFINITIES[career]
    domain_gpa = {
        domain: round(rng.uniform(2.8, 4.0) if affinity else rng.uniform(2.0, 3.8), 2)
        for domain, affinity in zip(DOMAINS, affinities, strict=True)
    }
    course_counts = {domain: rng.randint(1, 8) if affinity else rng.randint(0, 6)
                     for domain, affinity in zip(DOMAINS, affinities, strict=True)}
    interest_weights = {domain: round(rng.uniform(0.55, 1) if affinity else rng.uniform(0, 0.6), 3)
                        for domain, affinity in zip(DOMAINS, affinities, strict=True)}
    target_skills = set(CAREER_SKILLS[career])
    verified_skills = {
        skill: round(rng.uniform(55, 100) if skill in target_skills else rng.uniform(0, 75), 1)
        for skill in TOP_SKILLS
        if skill in target_skills or rng.random() < 0.35
    }
    return {
        "cgpa": round(rng.uniform(2.2, 4.0), 2),
        "current_semester": rng.randint(6, 8),
        "profile_completeness": rng.randint(60, 100),
        "assessment_count": rng.randint(0, 15),
        "avg_assessment_score": round(rng.uniform(35, 100), 1),
        "domain_gpa": domain_gpa,
        "course_counts": course_counts,
        "interest_weights": interest_weights,
        "verified_skills": verified_skills,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate synthetic alumni training examples.")
    parser.add_argument("--output", default="engine/ml/data/seed_alumni.csv")
    parser.add_argument("--rows", type=int, default=3000)
    parser.add_argument("--seed", type=int, default=3411)
    args = parser.parse_args()
    count = generate_seed_alumni(args.output, args.rows, args.seed)
    print(f"Generated {count} synthetic alumni rows at {args.output}")


if __name__ == "__main__":
    main()