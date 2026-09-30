from __future__ import annotations

from typing import Any

import numpy as np

DOMAINS = (
    "computer_science",
    "data",
    "business",
    "design",
    "security",
    "cloud",
    "networks",
    "math",
)

TOP_SKILLS = (
    "python", "javascript", "sql", "java", "c_plus_plus", "data_structures",
    "algorithms", "machine_learning", "deep_learning", "statistics", "pandas",
    "data_visualization", "cloud_computing", "docker", "kubernetes", "linux",
    "networking", "cybersecurity", "cryptography", "database_design", "git",
    "rest_apis", "communication", "leadership", "product_strategy", "user_research",
    "figma", "project_management", "agile", "problem_solving", "testing", "security_tools",
)

FEATURE_NAMES = (
    "cgpa",
    "semester",
    "profile_completeness",
    "assessment_count",
    "avg_assessment_score",
    *(f"domain_gpa_{domain}" for domain in DOMAINS),
    *(f"course_count_{domain}" for domain in DOMAINS),
    *(f"interest_{domain}" for domain in DOMAINS),
    *(f"skill_{skill}" for skill in TOP_SKILLS),
)


def build_feature_vector(profile: dict[str, Any]) -> np.ndarray:
    """Construct the canonical, version-stable feature vector for train and serve."""
    domain_gpa, course_counts = _course_features(profile)
    domain_gpa.update(profile.get("domain_gpa", {}))
    course_counts.update(profile.get("course_counts", {}))
    interest_weights = profile.get("interest_weights") or _interest_features(profile)
    verified_skills = _skill_features(profile)

    values: list[float] = [
        _number(profile.get("cgpa")),
        _number(profile.get("current_semester")),
        _number(profile.get("profile_completeness")),
        _number(profile.get("assessment_count")),
        _number(profile.get("avg_assessment_score")),
    ]
    values.extend(_number(domain_gpa.get(domain)) for domain in DOMAINS)
    values.extend(_number(course_counts.get(domain)) for domain in DOMAINS)
    values.extend(_number(interest_weights.get(domain)) for domain in DOMAINS)
    values.extend(_number(verified_skills.get(skill)) for skill in TOP_SKILLS)
    return np.asarray(values, dtype=np.float32)


def build_training_matrix(profiles: list[dict[str, Any]]) -> np.ndarray:
    if not profiles:
        return np.empty((0, len(FEATURE_NAMES)), dtype=np.float32)
    return np.stack([build_feature_vector(profile) for profile in profiles])


def _number(value: Any) -> float:
    if value is None or value == "":
        return float("nan")
    try:
        return float(value)
    except (TypeError, ValueError):
        return float("nan")


def _course_features(profile: dict[str, Any]) -> tuple[dict[str, float], dict[str, int]]:
    domain_totals: dict[str, float] = {}
    domain_credits: dict[str, float] = {}
    course_counts: dict[str, int] = {}
    course_domain_map = profile.get("course_domain_map", {})
    domain_id_map = profile.get("domain_id_to_slug", {})
    for course in profile.get("completed_courses", []):
        code = course.get("course_code") or course.get("courseCode") or course.get("code")
        domain = course.get("domain_slug") or course.get("domain") or course_domain_map.get(code)
        if not domain and course.get("domain_id"):
            domain = domain_id_map.get(str(course["domain_id"]))
        if domain not in DOMAINS:
            continue
        course_counts[domain] = course_counts.get(domain, 0) + 1
        try:
            points = float(course.get("grade_points"))
            credits = max(1.0, float(course.get("credit_hours", 1)))
        except (TypeError, ValueError):
            continue
        domain_totals[domain] = domain_totals.get(domain, 0.0) + points * credits
        domain_credits[domain] = domain_credits.get(domain, 0.0) + credits
    domain_gpa = {
        domain: domain_totals[domain] / credit_count
        for domain, credit_count in domain_credits.items()
    }
    return domain_gpa, course_counts


def _interest_features(profile: dict[str, Any]) -> dict[str, float]:
    domain_map = profile.get("domain_id_to_slug", {})
    weights: dict[str, float] = {}
    for tag in profile.get("interest_tags", []):
        domain = tag.get("domain_slug") or domain_map.get(str(tag.get("domain_id")))
        if domain in DOMAINS:
            weights[domain] = max(weights.get(domain, 0.0), _number(tag.get("confidence")))
    return weights


def _skill_features(profile: dict[str, Any]) -> dict[str, float]:
    source = profile.get("verified_skills", {})
    if isinstance(source, dict):
        return source
    id_to_slug = profile.get("skill_id_to_slug", {})
    result = {}
    for item in source:
        slug = item.get("slug") or id_to_slug.get(str(item.get("skill_id")))
        if slug:
            result[slug] = item.get("score")
    return result