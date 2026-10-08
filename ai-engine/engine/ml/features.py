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
        if not domain and code:
            code_upper = str(code).upper()
            if code_upper.startswith(("CS", "CL", "SE", "SL")):
                domain = "computer_science"
            elif code_upper.startswith(("AI", "DS")):
                domain = "data"
            elif code_upper.startswith("MT"):
                domain = "math"
            elif code_upper.startswith(("EE", "EL")):
                domain = "networks"
            elif code_upper.startswith(("SS", "MG")):
                domain = "business"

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

    # Also extract domain intent directly from student's self-described interests & career goals
    text = f"{profile.get('interests_text', '')} {profile.get('career_goals_text', '')}".lower()
    if text.strip():
        if any(w in text for w in ["ai", "machine learning", "deep learning", "nlp", "vision", "data", "intelligence", "neural"]):
            weights["data"] = max(weights.get("data", 0.0), 0.95)
            weights["computer_science"] = max(weights.get("computer_science", 0.0), 0.85)
        if any(w in text for w in ["software", "developer", "engineering", "coding", "programming", "full stack", "backend", "frontend", "web"]):
            weights["computer_science"] = max(weights.get("computer_science", 0.0), 0.95)
        if any(w in text for w in ["cloud", "devops", "aws", "docker", "kubernetes"]):
            weights["cloud"] = max(weights.get("cloud", 0.0), 0.95)
        if any(w in text for w in ["security", "cyber", "ethical hacking", "cryptography"]):
            weights["security"] = max(weights.get("security", 0.0), 0.95)
        if any(w in text for w in ["ux", "ui", "design", "user experience", "figma"]):
            weights["design"] = max(weights.get("design", 0.0), 0.95)
        if any(w in text for w in ["business", "analyst", "product", "management", "consulting"]):
            weights["business"] = max(weights.get("business", 0.0), 0.95)

    return weights


def _skill_features(profile: dict[str, Any]) -> dict[str, float]:
    source = profile.get("verified_skills", {})
    result: dict[str, float] = {}
    if isinstance(source, dict):
        result = {k: float(v) for k, v in source.items() if _number(v) > 0}
    else:
        id_to_slug = profile.get("skill_id_to_slug", {})
        for item in source:
            slug = item.get("slug") or id_to_slug.get(str(item.get("skill_id")))
            if slug:
                result[slug] = _number(item.get("score", 70.0))

    # Also incorporate self-reported skills
    for s in profile.get("self_reported_skills", []):
        slug = str(s).lower().replace(" ", "_").replace("-", "_")
        if slug in TOP_SKILLS and slug not in result:
            result[slug] = 70.0

    # Map confirmed interest tags to top skills
    tag_skill_map = {
        "react": ["javascript", "rest_apis"],
        "node": ["javascript", "rest_apis"],
        "mern": ["javascript", "rest_apis", "database_design"],
        "web": ["javascript", "rest_apis"],
        "full stack": ["javascript", "rest_apis", "git", "database_design"],
        "frontend": ["javascript", "figma"],
        "backend": ["rest_apis", "database_design", "git"],
        "typescript": ["javascript"],
        "javascript": ["javascript"],
        "figma": ["figma", "user_research"],
        "ui": ["figma"],
        "ux": ["user_research", "figma"],
        "docker": ["docker"],
        "kubernetes": ["kubernetes"],
        "aws": ["cloud_computing"],
        "cloud": ["cloud_computing"],
        "sql": ["sql", "database_design"],
        "python": ["python"],
        "machine learning": ["machine_learning", "python"],
        "deep learning": ["deep_learning", "machine_learning"],
        "cyber": ["cybersecurity", "security_tools"],
        "security": ["cybersecurity", "security_tools"],
        "git": ["git"],
    }
    for tag in profile.get("interest_tags", []):
        tag_str = str(tag.get("tag", "")).lower().strip()
        conf = max(65.0, float(tag.get("confidence", 0.75)) * 100.0)
        for keyword, mapped_skills in tag_skill_map.items():
            if keyword in tag_str:
                for target_skill in mapped_skills:
                    if target_skill in TOP_SKILLS:
                        result[target_skill] = max(result.get(target_skill, 0.0), conf)

    # Activate foundational skills directly from student's stated interests & goals
    goals = f"{profile.get('interests_text', '')} {profile.get('career_goals_text', '')}".lower()
    if any(w in goals for w in ["web", "full stack", "fullstack", "frontend", "backend", "mern", "developer"]):
        result["javascript"] = max(result.get("javascript", 0.0), 85.0)
        result["rest_apis"] = max(result.get("rest_apis", 0.0), 80.0)
        result["git"] = max(result.get("git", 0.0), 75.0)
        result["database_design"] = max(result.get("database_design", 0.0), 75.0)

    if any(w in goals for w in ["ai", "machine learning", "data science"]):
        for sk in ["python", "machine_learning", "deep_learning", "statistics"]:
            result[sk] = max(result.get(sk, 0.0), 80.0)

    if any(w in goals for w in ["cloud", "devops"]):
        for sk in ["cloud_computing", "docker", "kubernetes"]:
            result[sk] = max(result.get(sk, 0.0), 80.0)

    if any(w in goals for w in ["security", "cyber"]):
        for sk in ["cybersecurity", "security_tools"]:
            result[sk] = max(result.get(sk, 0.0), 80.0)

    if any(w in goals for w in ["ux", "design", "figma"]):
        for sk in ["figma", "user_research"]:
            result[sk] = max(result.get(sk, 0.0), 80.0)

    return result