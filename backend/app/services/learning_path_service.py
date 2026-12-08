from __future__ import annotations

import math
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId


def calculate_gap(
    career: dict[str, Any],
    profile: dict[str, Any],
    market_demand: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Apply assessment > course > self-reported evidence and weighted gap math."""
    market_demand = market_demand or {}
    assessed: dict[str, float] = {}
    course_scores: dict[str, float] = {}
    self_reported = {str(value) for value in profile.get("self_reported_skills", [])}
    for skill in profile.get("verified_skills", []):
        skill_id = str(skill.get("skill_id", ""))
        score = max(0.0, min(100.0, float(skill.get("score", 0))))
        if skill_id and skill.get("source") == "assessment":
            assessed[skill_id] = max(score, assessed.get(skill_id, 0))
    for course in profile.get("completed_courses", []):
        score = min(60.0, max(0.0, float(course.get("grade_points", 0)) * 15))
        for skill_id in course.get("skill_ids", []):
            course_scores[str(skill_id)] = max(score, course_scores.get(str(skill_id), 0))

    required: list[dict[str, Any]] = []
    denominator = 0.0
    covered = 0.0
    for item in career.get("required_skills", []):
        skill_id = str(item.get("skill_id", ""))
        required_level = max(
            0.0, min(100.0, float(item.get("min_level", item.get("required_level", 0))))
        )
        importance = max(0.0, float(item.get("importance", 1)))
        if skill_id in assessed:
            student_level, evidence = assessed[skill_id], "assessment"
        elif skill_id in course_scores:
            student_level, evidence = course_scores[skill_id], "course"
        elif skill_id in self_reported:
            student_level, evidence = 30.0, "self"
        else:
            student_level, evidence = 0.0, "none"
        gap = max(0.0, required_level - student_level)
        priority = importance * max(0.0, market_demand.get(skill_id, 1.0)) * gap
        required.append(
            {
                "skill_id": skill_id,
                "required_level": required_level,
                "student_level": student_level,
                "gap": gap,
                "priority": priority,
                "evidence": evidence,
            }
        )
        denominator += required_level * importance
        covered += min(student_level, required_level) * importance
    required.sort(key=lambda row: row["priority"], reverse=True)
    assessed_count = sum(item["evidence"] == "assessment" for item in required)
    return {
        "required": required,
        "coverage_pct": 100 * covered / denominator if denominator else 100.0,
        "confidence_note": "assessment_based" if assessed_count else "course_title_only",
    }


def filter_eligible_courses(
    courses: list[dict[str, Any]], profile: dict[str, Any]
) -> list[dict[str, Any]]:
    completed_codes = {
        str(row.get("course_code", "")).upper() for row in profile.get("completed_courses", [])
    }
    semester = profile.get("current_semester")
    eligible = []
    for course in courses:
        if course.get("status") != "offered" or course.get("deleted_at"):
            continue
        prerequisites = {str(code).upper() for code in (course.get("prerequisites") or [])}
        semesters = course.get("semester_offered") or []
        if prerequisites - completed_codes or (semesters and semester not in semesters):
            continue
        eligible.append(course)
    return eligible


def fallback_rank_courses(
    courses: list[dict[str, Any]],
    gap_items: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    priorities = {str(item["skill_id"]): float(item.get("priority", 0)) for item in gap_items}
    maximum = max(priorities.values(), default=0.0)
    ranked = []
    for course in courses:
        covered = sorted(set(map(str, course.get("skill_ids", []))) & set(priorities))
        score = sum(priorities[skill] for skill in covered) / maximum if maximum else 0.0
        ranked.append(
            {
                "course_id": str(course["_id"]),
                "similarity": 0.0,
                "skill_coverage": len(covered) / max(1, len(priorities)),
                "score": score,
                "skill_ids_covered": covered,
            }
        )
    return sorted(ranked, key=lambda item: item["score"], reverse=True)


def merge_overrides(
    ranked: list[dict[str, Any]],
    overrides: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    items = {str(item.get("course_id")): item for item in ranked}
    visible = dict(items)
    for override in overrides:
        item_ref = str(override.get("item_ref", ""))
        action = override.get("action")
        if action == "reject":
            visible.pop(item_ref, None)
        elif action in {"modify", "approve"} and item_ref in visible:
            visible[item_ref] = visible[item_ref] | override.get("payload", {}) | {
                "counselor_override": action,
                "override_note": override.get("note", ""),
            }
        elif action == "add":
            payload = override.get("payload", {})
            course_id = str(payload.get("course_id", item_ref))
            visible[course_id] = {
                **payload,
                "course_id": course_id,
                "source": "counselor",
                "counselor_override": "add",
                "override_note": override.get("note", ""),
            }
    orphaned = [
        override | {"orphaned": True}
        for override in overrides
        if override.get("action") in {"modify", "approve"}
        and str(override.get("item_ref", "")) not in items
    ]
    return list(visible.values()), orphaned


def average_vectors(vectors: list[list[float]], weights: list[float] | None = None) -> list[float]:
    if not vectors:
        return []
    weights = weights or [1.0] * len(vectors)
    total_weight = sum(weights) or 1.0
    average = [
        sum(vector[index] * weight for vector, weight in zip(vectors, weights, strict=True))
        / total_weight
        for index in range(len(vectors[0]))
    ]
    norm = math.sqrt(sum(value * value for value in average))
    return [value / norm for value in average] if norm else []


def serialize(value: Any) -> Any:
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC).isoformat()
        return value.isoformat()
    if isinstance(value, list):
        return [serialize(item) for item in value]
    if isinstance(value, dict):
        return {("id" if key == "_id" else key): serialize(item) for key, item in value.items()}
    return value
