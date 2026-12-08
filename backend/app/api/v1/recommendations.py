from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase  # noqa: TC002

from app.core.deps import get_ai_client, get_current_user, get_db
from app.core.errors import NotFound, ValidationFailed
from app.core.rbac import Permission, Role, require_perm, require_roles
from app.schemas.learning_path import RecommendationGenerateRequest  # noqa: TC001
from app.services.external_course_service import (
    cached_courses,
    fallback_search_urls,
    resolve_skill_names,
)
from app.services.learning_path_service import (
    average_vectors,
    fallback_rank_courses,
    filter_eligible_courses,
    merge_overrides,
    serialize,
)
from app.services.profile_service import get_profile
from app.workers.tasks.external_courses import refresh_external_course_cache

router = APIRouter(prefix="/recommendations", tags=["recommendations"])
student_access = [require_perm(Permission.REC_READ_OWN), require_roles(Role.STUDENT)]


def _course_career_relevance(
    course: dict[str, Any],
    career: dict[str, Any] | None,
    gap_skill_names: list[str],
    all_skill_names: dict[str, str],
) -> float:
    """Compute normalized [0, 1] lexical/domain relevance between a course and target career/gaps."""
    import re

    course_skills = [all_skill_names.get(str(sid), "") for sid in course.get("skill_ids", [])]
    course_text = " ".join(
        [
            str(course.get("title", "")),
            str(course.get("description", "")),
            str(course.get("department", "")),
            *course_skills,
        ]
    ).lower()
    course_tokens = set(re.findall(r"[a-z0-9+#.]+", course_text))

    target_parts = list(gap_skill_names)
    if career:
        target_parts.append(str(career.get("title", "")))
        target_parts.append(str(career.get("slug", "")).replace("-", " ").replace("_", " "))
        target_parts.append(str(career.get("description", "")))
    # Expand common AI/ML domain synonyms so courses like Machine Learning / Deep Learning / NLP match AI/ML Engineer
    target_text = " ".join(target_parts).lower()
    if any(k in target_text for k in ("ai/ml", "ai ml", "artificial intelligence", "machine learning")):
        target_text += " artificial intelligence machine learning deep learning neural nlp vision data"
    elif any(k in target_text for k in ("full stack", "full-stack", "frontend", "web")):
        target_text += " web frontend backend full-stack html css javascript react node"
    elif any(k in target_text for k in ("cyber", "security")):
        target_text += " cybersecurity network defense penetration cryptography"
    elif any(k in target_text for k in ("cloud", "devops")):
        target_text += " cloud devops docker kubernetes aws ci/cd"
    elif any(k in target_text for k in ("data scientist", "data analyst", "business analyst")):
        target_text += " data analytics statistics machine learning sql pandas big data"

    target_tokens = {
        tok
        for tok in re.findall(r"[a-z0-9+#.]+", target_text)
        if len(tok) > 1 and tok not in {"and", "the", "for", "with", "engineer", "developer"}
    }
    if not target_tokens or not course_tokens:
        return 0.0
    overlap = len(course_tokens & target_tokens)
    return min(1.0, overlap / max(4.0, min(10.0, float(len(target_tokens)) * 0.45)))


def _course_interest_boost(
    course: dict[str, Any],
    interest_tags: list[dict[str, Any]],
    interests_text: str,
    skill_names: dict[str, str],
) -> float:
    """Compute 0.0-1.0 boost when a course matches the student's confirmed interest tags/text."""
    course_skills = " ".join(skill_names.get(str(sid), "") for sid in course.get("skill_ids", []))
    haystack = f"{course.get('title', '')} {course.get('description', '')} {course_skills}".lower()
    best = 0.0
    hits = 0.0
    for tag_item in interest_tags:
        tag = str(tag_item.get("tag", "")).strip().lower()
        if not tag or len(tag) < 2:
            continue
        conf = float(tag_item.get("confidence", 0.8) or 0.8)
        if tag in haystack:
            hits += conf
            best = max(best, conf)
        else:
            words = [w for w in re.split(r"[^a-z0-9]+", tag) if len(w) >= 4]
            if words and all(w in haystack for w in words):
                hits += conf * 0.85
                best = max(best, conf * 0.85)
    if interests_text.strip():
        for phrase in re.findall(r"\b[a-zA-Z]{4,}(?:\s+[a-zA-Z]{4,})?\b", interests_text.lower()):
            if phrase in haystack:
                hits += 0.35
                best = max(best, 0.5)
    return min(1.0, 0.65 * best + 0.35 * min(1.0, hits / 2.0))


async def _resolve_career(db: AsyncIOMotorDatabase, career_ref: str | None) -> dict[str, Any] | None:
    if not career_ref:
        return None
    ref = career_ref.strip()
    if ObjectId.is_valid(ref):
        doc = await db.careers.find_one({"_id": ObjectId(ref)})
        if doc:
            return doc
    normalized_slug = ref.lower().replace("_", "-")
    doc = await db.careers.find_one({"slug": {"$in": [ref, normalized_slug]}})
    if doc:
        return doc
    return await db.careers.find_one({"title": {"$regex": f"^{normalized_slug.replace('-', '.*')}$", "$options": "i"}})


async def _generate_for_gap_report(
    *,
    user: dict[str, Any],
    db: AsyncIOMotorDatabase,
    ai_client: Any,
    gap_report: dict[str, Any],
) -> dict[str, Any]:
    profile = await get_profile(db, user["id"])
    courses = await db.courses.find({"deleted_at": None}).to_list(length=2000)
    eligible = filter_eligible_courses(courses, profile)
    gap_items = sorted(
        gap_report.get("required", []), key=lambda item: item.get("priority", 0), reverse=True
    )[:8]
    skill_ids = [str(item["skill_id"]) for item in gap_items]
    all_skills = await db.skills.find({"is_active": True}).to_list(length=500)
    skill_names = {str(item["_id"]): item["name"] for item in all_skills}
    career = await _resolve_career(db, str(gap_report.get("career_id", "")))
    career_title = career.get("title") if career else None
    interest_tags = (profile or {}).get("interest_tags", [])
    interests_text = str((profile or {}).get("interests_text", ""))
    gap_skill_names = [skill_names.get(sid, "") for sid in skill_ids if skill_names.get(sid)]

    ranked: list[dict[str, Any]] = []
    fallback_reason = None
    if eligible and (gap_skill_names or career_title):
        texts = [name for name in gap_skill_names]
        if career_title:
            texts.append(f"{career_title} {' '.join(gap_skill_names)}")
        vector_response = await ai_client.post(
            "/v1/embed", {"texts": texts}, fallback={"vectors": []}
        )
        vectors = vector_response.get("vectors", [])
        weights = [max(0.01, float(item.get("priority", 0))) for item in gap_items if skill_names.get(str(item["skill_id"]))]
        if career_title and len(vectors) == len(weights) + 1:
            weights.append(max(weights or [1.0]) * 1.5)
        query_vector = average_vectors(vectors, weights)
        if query_vector:
            response = await ai_client.recommendations(
                {
                    "query_vector": query_vector,
                    "required_skill_ids": skill_ids,
                    "limit": 50,
                }
            )
            eligible_by_id = {str(course["_id"]): course for course in eligible}
            seen_ids: set[str] = set()
            for item in response.get("items", []):
                course_id = str(item.get("course_id", ""))
                if course_id not in eligible_by_id or course_id in seen_ids:
                    continue
                seen_ids.add(course_id)
                course = eligible_by_id[course_id]
                covered = sorted(set(map(str, course.get("skill_ids", []))) & set(skill_ids))
                lex_rel = _course_career_relevance(course, career, gap_skill_names, skill_names)
                int_boost = _course_interest_boost(course, interest_tags, interests_text, skill_names)
                sim = max(0.0, float(item.get("similarity", 0)))
                cov = float(item.get("skill_coverage", 0))
                trend = max(0.0, min(1.0, float(course.get("market_trend_weight", 0))))
                # Blend vector similarity, skill gap coverage, career/domain lexical match, interest match, and market trend
                blended_sim = max(sim, lex_rel * 0.85, int_boost * 0.85)
                blended_score = (
                    0.30 * blended_sim
                    + 0.25 * cov
                    + 0.15 * lex_rel
                    + 0.25 * int_boost
                    + 0.05 * trend
                )
                enriched = {**item, "similarity": blended_sim, "score": blended_score}
                ranked.append(_recommendation_item(enriched, course, covered, skill_names))
            # Include any eligible courses missed by vector search if they have strong domain/skill/interest match
            for course_id, course in eligible_by_id.items():
                if course_id in seen_ids:
                    continue
                covered = sorted(set(map(str, course.get("skill_ids", []))) & set(skill_ids))
                lex_rel = _course_career_relevance(course, career, gap_skill_names, skill_names)
                int_boost = _course_interest_boost(course, interest_tags, interests_text, skill_names)
                cov = len(covered) / len(skill_ids) if skill_ids else 0.0
                if lex_rel > 0.15 or cov > 0 or int_boost > 0.15:
                    trend = max(0.0, min(1.0, float(course.get("market_trend_weight", 0))))
                    blended_sim = max(lex_rel, int_boost) * 0.85
                    blended_score = (
                        0.30 * blended_sim
                        + 0.25 * cov
                        + 0.15 * lex_rel
                        + 0.25 * int_boost
                        + 0.05 * trend
                    )
                    ranked.append(
                        _recommendation_item(
                            {"similarity": blended_sim, "skill_coverage": cov, "score": blended_score},
                            course,
                            covered,
                            skill_names,
                        )
                    )
            if response.get("fallback"):
                fallback_reason = response["fallback"]
    else:
        fallback_reason = "no_eligible_courses_or_skill_vectors"

    if not ranked:
        fallback_reason = fallback_reason or "popularity_by_domain"
        fallback = fallback_rank_courses(eligible, gap_items)
        eligible_by_id = {str(course["_id"]): course for course in eligible}
        ranked = [
            _recommendation_item(
                item, eligible_by_id[item["course_id"]], item["skill_ids_covered"], skill_names
            )
            for item in fallback
        ]
    ranked.sort(key=lambda item: item["score"], reverse=True)
    overrides = [
        item
        async for item in db.recommendation_overrides.find(
            {
                "student_id": user["id"],
                "status": "active",
            }
        ).sort("version", 1)
    ]
    effective, orphaned = merge_overrides(ranked, overrides)
    document = {
        "student_id": user["id"],
        "gap_report_id": str(gap_report["_id"]),
        "career_id": str(gap_report.get("career_id", "")),
        "career_title": career_title or str(gap_report.get("career_id", "")),
        "items": ranked,
        "effective_items": effective,
        "orphaned_overrides": orphaned,
        "fallback": fallback_reason,
        "generated_at": datetime.now(UTC),
        "is_current": True,
    }
    await db.recommendations.update_many(
        {"student_id": user["id"], "is_current": True}, {"$set": {"is_current": False}}
    )
    document["_id"] = (await db.recommendations.insert_one(document)).inserted_id
    return serialize(document)


@router.post("/generate", dependencies=student_access)
async def generate_recommendations(
    payload: RecommendationGenerateRequest,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),  # noqa: B008
):
    gap_report = await db.skill_gap_reports.find_one({"_id": _object_id(payload.gap_report_id)})
    if gap_report is None or gap_report.get("student_id") != user["id"]:
        raise NotFound("Skill-gap report not found.")
    return await _generate_for_gap_report(
        user=user, db=db, ai_client=ai_client, gap_report=gap_report
    )


@router.get("/current", dependencies=student_access)
async def current_recommendations(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    recommendation = await db.recommendations.find_one(
        {"student_id": user["id"], "is_current": True}, sort=[("generated_at", -1)]
    )
    if recommendation is None:
        raise NotFound("No current recommendations were found.")
    overrides = [
        item
        async for item in db.recommendation_overrides.find(
            {
                "student_id": user["id"],
                "status": "active",
            }
        ).sort("version", 1)
    ]
    effective, orphaned = merge_overrides(recommendation.get("items", []), overrides)
    recommendation["effective_items"] = effective
    recommendation["orphaned_overrides"] = orphaned
    return serialize(recommendation)


@router.post("/sync-latest", dependencies=student_access)
async def sync_latest_recommendations(
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
    ai_client=Depends(get_ai_client),  # noqa: B008
):
    """Regenerate elective recommendations aligned with the student's latest top career prediction."""
    from app.services.learning_path_service import calculate_gap

    prediction = await db.career_predictions.find_one(
        {"student_id": user["id"], "is_current": True}, sort=[("generated_at", -1)]
    )
    top_career_ref = None
    if prediction and prediction.get("top_paths"):
        top_career_ref = str(prediction["top_paths"][0].get("career_id", ""))
    career = await _resolve_career(db, top_career_ref)
    if career is None:
        gap_report = await db.skill_gap_reports.find_one(
            {"student_id": user["id"]}, sort=[("generated_at", -1)]
        )
        if gap_report is None:
            raise NotFound("Run a career prediction or skill-gap analysis first.")
    else:
        career_id_str = str(career["_id"])
        profile = await get_profile(db, user["id"])
        gap_report = await db.skill_gap_reports.find_one(
            {"student_id": user["id"], "career_id": career_id_str},
            sort=[("generated_at", -1)],
        )
        if gap_report is None:
            snapshot = await db.market_snapshots.find_one({}, sort=[("generated_at", -1)])
            demand_rows = (snapshot or {}).get("per_career", {}).get(career_id_str, [])
            market_demand = {
                str(row.get("skill_id")): float(row.get("demand_freq", 1.0))
                for row in demand_rows
                if row.get("skill_id")
            }
            computed = calculate_gap(career, profile, market_demand)
            gap_report = {
                "student_id": user["id"],
                "career_id": career_id_str,
                "career_title": career.get("title"),
                "career_slug": career.get("slug"),
                **computed,
                "market_data_stale": False,
                "generated_at": datetime.now(UTC),
            }
            gap_report["_id"] = (await db.skill_gap_reports.insert_one(gap_report)).inserted_id

    return await _generate_for_gap_report(
        user=user, db=db, ai_client=ai_client, gap_report=gap_report
    )


@router.get("/electives/{course_id}/availability", dependencies=student_access)
async def course_availability(
    course_id: str,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    course = await db.courses.find_one({"_id": _object_id(course_id), "deleted_at": None})
    if course is None:
        raise NotFound("Course not found.")
    profile = await get_profile(db, user["id"])
    skill_names = await resolve_skill_names(db, list(map(str, course.get("skill_ids", []))))
    domain_tags = [
        item.get("tag", "") for item in profile.get("interest_tags", []) if item.get("tag")
    ]
    alternatives = await cached_courses(db, skill_names or domain_tags, limit=10)
    if not alternatives:
        search_terms = [t for t in [*(skill_names or []), *(domain_tags or []), course.get("title", "")] if t]
        if search_terms:
            regex = "|".join(re.escape(t) for t in search_terms[:6])
            alternatives = await db.external_courses.find(
                {
                    "$or": [
                        {"skills": {"$regex": regex, "$options": "i"}},
                        {"title": {"$regex": regex, "$options": "i"}},
                    ]
                }
            ).sort("rating", -1).limit(8).to_list(length=8)
    refresh_external_course_cache.apply_async(args=[skill_names, domain_tags])
    return {
        "course_id": course_id,
        "status": course.get("status"),
        "alternatives": serialize(alternatives),
        "refresh_queued": True,
        "fallback_search_urls": fallback_search_urls(" ".join(skill_names or domain_tags))
        if not alternatives
        else {},
    }


@router.get("/online-courses", dependencies=student_access)
async def recommended_online_courses(
    limit: int = 24,
    provider: str | None = None,
    q: str | None = None,
    mode: str = "matched",
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Return scraped Coursera & Udemy courses separately from university electives, with search, provider filter, and gap-skill matching."""
    safe_limit = max(1, min(limit, 100))
    profile = await get_profile(db, user["id"]) or {}
    gap_report = await db.skill_gap_reports.find_one(
        {"student_id": user["id"]}, sort=[("generated_at", -1)]
    )
    prediction = await db.career_predictions.find_one(
        {"student_id": user["id"]}, sort=[("generated_at", -1)]
    )

    missing_skill_ids = [
        str(item["skill_id"])
        for item in sorted(
            (gap_report or {}).get("required", []),
            key=lambda x: x.get("priority", 0),
            reverse=True,
        )[:10]
        if float(item.get("gap", 0)) > 0
    ]
    missing_names = await resolve_skill_names(db, missing_skill_ids) if missing_skill_ids else []
    interest_tags = [
        str(item.get("tag", "")).strip()
        for item in profile.get("interest_tags", [])
        if item.get("tag")
    ]
    top_career_title = ""
    top_careers = (prediction or {}).get("top_careers") or []
    if top_careers and isinstance(top_careers[0], dict):
        top_career_title = str(top_careers[0].get("title") or "").strip()

    terms = list(dict.fromkeys([t for t in [*missing_names, *interest_tags, top_career_title] if t]))
    lower_terms = [t.lower() for t in terms]

    # Auto-populate scraped Coursera & Udemy courses once if the collection is empty (e.g. after TTL expiry)
    if await db.external_courses.count_documents({}) == 0:
        try:
            from app.services.live_course_scraper_service import harvest_online_courses

            await harvest_online_courses(db, "coursera")
            await harvest_online_courses(db, "udemy")
        except Exception:
            pass

    # Build provider counts across all cached external courses
    all_providers_cursor = db.external_courses.find({}, {"provider": 1})
    provider_counts: dict[str, int] = {}
    async for doc in all_providers_cursor:
        prov = str(doc.get("provider") or "other").strip().lower()
        provider_counts[prov] = provider_counts.get(prov, 0) + 1

    base_filter: dict[str, Any] = {}
    if provider and provider.strip().lower() not in ("", "all"):
        base_filter["provider"] = {"$regex": f"^{re.escape(provider.strip())}$", "$options": "i"}

    search_filter: dict[str, Any] | None = None
    if q and q.strip():
        q_re = re.escape(q.strip())
        search_filter = {
            "$or": [
                {"title": {"$regex": q_re, "$options": "i"}},
                {"skills": {"$regex": q_re, "$options": "i"}},
                {"description": {"$regex": q_re, "$options": "i"}},
                {"provider": {"$regex": q_re, "$options": "i"}},
            ]
        }

    and_clauses: list[dict[str, Any]] = []
    if base_filter:
        and_clauses.append(base_filter)
    if search_filter:
        and_clauses.append(search_filter)

    if mode != "all" and terms:
        regex = "|".join(re.escape(t) for t in terms[:12])
        and_clauses.append(
            {
                "$or": [
                    {"skills": {"$regex": regex, "$options": "i"}},
                    {"title": {"$regex": regex, "$options": "i"}},
                    {"description": {"$regex": regex, "$options": "i"}},
                ]
            }
        )

    query: dict[str, Any] = {"$and": and_clauses} if len(and_clauses) > 1 else (and_clauses[0] if and_clauses else {})
    rows = await db.external_courses.find(query).sort("rating", -1).limit(safe_limit).to_list(length=safe_limit)

    # If matched mode yields 0 results (and no explicit search query), gracefully fall back to provider-filtered catalog
    fell_back_to_all = False
    if not rows and mode != "all" and not search_filter:
        rows = await db.external_courses.find(base_filter).sort("rating", -1).limit(safe_limit).to_list(length=safe_limit)
        fell_back_to_all = True

    serialized = serialize(rows)
    for item in serialized:
        course_skills = [str(s) for s in (item.get("skills") or []) if s]
        title_desc = f"{item.get('title', '')} {item.get('description', '')}".lower()
        matched_skills = [
            term
            for term, lt in zip(terms, lower_terms)
            if any(lt in cs.lower() or cs.lower() in lt for cs in course_skills) or lt in title_desc
        ]
        item["matched_skills"] = matched_skills[:5]

    return {
        "matched_terms": terms[:8],
        "providers": provider_counts,
        "total": sum(provider_counts.values()),
        "fell_back_to_all": fell_back_to_all,
        "items": serialized,
    }


@router.get("/catalog/current-semester", dependencies=student_access)
async def current_semester_catalog(
    department: str | None = None,
    user=Depends(get_current_user),  # noqa: B008
    db: AsyncIOMotorDatabase = Depends(get_db),  # noqa: B008
):
    """Return courses matching the student's current semester across all departments."""
    profile = await get_profile(db, user["id"]) or {}
    current_sem = profile.get("current_semester")
    courses = await db.courses.find({"deleted_at": None}).sort("code", 1).to_list(length=500)
    items = []
    departments: set[str] = set()
    for c in courses:
        sems = c.get("semester_offered") or []
        if current_sem is not None and sems and int(current_sem) not in [int(s) for s in sems]:
            continue
        dept = str(c.get("department") or "General")
        departments.add(dept)
        if department and dept.lower() != department.strip().lower():
            continue
        items.append(
            {
                "course_id": str(c["_id"]),
                "code": c.get("code", ""),
                "title": c.get("title", ""),
                "department": dept,
                "semester_offered": sems,
                "credit_hours": c.get("credit_hours", 3),
                "status": c.get("status", "offered"),
                "seats_total": c.get("seats_total", 40),
                "seats_taken": c.get("seats_taken", 0),
            }
        )
    return {
        "current_semester": current_sem,
        "departments": sorted(departments),
        "items": items,
    }


def _recommendation_item(
    item: dict[str, Any], course: dict[str, Any], covered: list[str], skill_names: dict[str, str]
):
    matched = [skill_names[skill_id] for skill_id in covered if skill_id in skill_names]
    name = course.get("title", "this elective")
    sim = float(item.get("similarity", 0))
    sim_pct = int(sim * 100) if sim > 0 else 0
    if sim_pct > 0 and matched:
        why = f"{name} is a {sim_pct}% semantic match via AI Vector RAG and develops {', '.join(matched[:4])}."
    elif sim_pct > 0:
        why = f"{name} matches your target skill vector ({sim_pct}% semantic similarity)."
    elif matched:
        why = f"{name} develops {', '.join(matched[:4])}."
    else:
        why = f"{name} is a relevant elective based on your current skill gaps."
    return {
        "course_id": str(course["_id"]),
        "code": course.get("code"),
        "title": name,
        "department": course.get("department", "General"),
        "semester_offered": course.get("semester_offered", []),
        "similarity": float(item.get("similarity", 0)),
        "skill_coverage": float(item.get("skill_coverage", 0)),
        "score": float(item.get("score", 0)),
        "skill_ids_covered": covered,
        "explanation": {
            "matched_keywords": matched,
            "matched_skills": covered,
            "market_trend_note": "Ranked against current market and curriculum data.",
            "why_text": why,
        },
        "availability_snapshot": {
            "status": course.get("status"),
            "seats_total": course.get("seats_total", 0),
            "seats_taken": course.get("seats_taken", 0),
        },
    }


def _object_id(value: str):
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid object identifier.") from exc
