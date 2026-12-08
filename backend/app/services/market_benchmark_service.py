"""Market job-match checker and anonymized alumni outcomes benchmarking."""
from __future__ import annotations

import csv
import io
import json
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from bson import ObjectId

from app.services import live_scraper_service


def _career_title(slug_or_label: str) -> str:
    return slug_or_label.replace("_", " ").replace("-", " ").title()


async def list_job_postings(
    db: Any,
    q: str = "",
    limit: int = 25,
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {}
    if q.strip():
        regex = {"$regex": q.strip(), "$options": "i"}
        query["$or"] = [{"title": regex}, {"company": regex}, {"location": regex}]
    rows = await db.job_postings.find(query).sort("scraped_at", -1).limit(limit * 3).to_list(limit * 3)
    out = []
    seen_tc: set[tuple[str, str]] = set()
    for row in rows:
        title = str(row.get("title", "")).strip()
        company = str(row.get("company", "")).strip()
        key = (title.lower(), company.lower())
        if key in seen_tc:
            continue
        seen_tc.add(key)
        out.append(
            {
                "id": str(row["_id"]),
                "title": title,
                "company": company,
                "location": row.get("location", ""),
                "source": row.get("source", ""),
                "salary_min_pkr": row.get("salary_min_pkr"),
                "salary_max_pkr": row.get("salary_max_pkr"),
                "description": row.get("description", ""),
                "extracted_skills": row.get("extracted_skills", []),
                "url": row.get("url", ""),
                "posted_at": row.get("posted_at"),
            }
        )
        if len(out) >= limit:
            break
    return out


async def check_job_match(
    db: Any,
    student_id: str,
    posting_id: str | None = None,
    description: str = "",
    title: str = "",
) -> dict[str, Any]:
    skills_docs = await db.skills.find({"is_active": True}).to_list(500)
    skill_by_id = {str(s["_id"]): s for s in skills_docs}
    skill_by_name = {str(s.get("name", "")).lower(): s for s in skills_docs}
    skill_by_slug = {str(s.get("slug", "")).lower(): s for s in skills_docs}

    target_title = title.strip() or "Custom Job Posting"
    target_company = ""
    extracted_raw: list[dict[str, Any]] = []

    if posting_id:
        oid: Any = posting_id
        try:
            oid = ObjectId(posting_id)
        except Exception:
            oid = posting_id
        posting = await db.job_postings.find_one({"_id": oid})
        if posting:
            target_title = posting.get("title", target_title)
            target_company = posting.get("company", "")
            description = posting.get("description", "") or description
            extracted_raw = posting.get("extracted_skills", []) or []

    text_to_scan = f"{target_title}\n{description}".strip()
    if not extracted_raw and text_to_scan:
        extracted_raw = live_scraper_service.extract_skills_from_text(text_to_scan, skills_docs)

    # Fallback: if no explicit skills were mentioned (e.g., user typed "AI Engineer"), infer career required_skills
    if not extracted_raw and text_to_scan:
        inferred_slug = live_scraper_service.infer_career_slug(target_title, description)
        career_doc = await db.careers.find_one({"slug": inferred_slug, "is_active": True})
        if career_doc:
            for req in career_doc.get("required_skills", []):
                sid = str(req.get("skill_id", ""))
                if sid in skill_by_id:
                    extracted_raw.append({"skill_id": sid, "name": skill_by_id[sid]["name"], "confidence": 0.8})
                elif sid.lower() in skill_by_slug:
                    s = skill_by_slug[sid.lower()]
                    extracted_raw.append({"skill_id": str(s["_id"]), "name": s["name"], "confidence": 0.8})

    required_skills: dict[str, str] = {}
    for item in extracted_raw:
        sid = str(item.get("skill_id", ""))
        name = str(item.get("name", ""))
        if sid in skill_by_id:
            required_skills[sid] = skill_by_id[sid]["name"]
        elif name.lower() in skill_by_name:
            s = skill_by_name[name.lower()]
            required_skills[str(s["_id"])] = s["name"]
        elif sid.lower() in skill_by_slug:
            s = skill_by_slug[sid.lower()]
            required_skills[str(s["_id"])] = s["name"]
        elif name:
            required_skills[sid or name.lower()] = name

    profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
    student_skill_ids: set[str] = set()
    for vs in profile.get("verified_skills", []):
        if float(vs.get("score", 0)) >= 40:
            student_skill_ids.add(str(vs.get("skill_id", "")))
    for sr in profile.get("self_reported_skills", []):
        sid = str(sr.get("skill_id", sr)) if isinstance(sr, dict) else str(sr)
        if sid:
            student_skill_ids.add(sid)
    for course in profile.get("completed_courses", []):
        for sid in course.get("skill_ids", []):
            student_skill_ids.add(str(sid))

    # Also resolve slug/name matches in case student_skill_ids stores slugs
    student_skill_names: set[str] = set()
    for sid in student_skill_ids:
        if sid in skill_by_id:
            student_skill_names.add(skill_by_id[sid]["name"].lower())
        elif sid.lower() in skill_by_slug:
            student_skill_names.add(skill_by_slug[sid.lower()]["name"].lower())
        else:
            student_skill_names.add(sid.lower())

    matched_skills: list[dict[str, str]] = []
    missing_skills: list[dict[str, str]] = []
    for sid, sname in required_skills.items():
        if sid in student_skill_ids or sname.lower() in student_skill_names:
            matched_skills.append({"skill_id": sid, "name": sname})
        else:
            missing_skills.append({"skill_id": sid, "name": sname})

    total_req = len(required_skills)
    match_pct = round((len(matched_skills) / total_req) * 100) if total_req > 0 else 0

    missing_ids = {m["skill_id"] for m in missing_skills}
    missing_names_lower = {m["name"].lower() for m in missing_skills}
    completed_codes = {str(c.get("course_code", "")).upper() for c in profile.get("completed_courses", [])}

    courses = await db.courses.find({"deleted_at": None}).to_list(300)
    elective_candidates: list[tuple[int, dict[str, Any]]] = []
    for c in courses:
        code = str(c.get("code", "")).upper()
        if not code or code in completed_codes:
            continue
        c_skill_ids = [str(x) for x in (c.get("skill_ids") or [])]
        covers: list[str] = []
        for sid in c_skill_ids:
            sname = skill_by_id[sid]["name"] if sid in skill_by_id else sid
            if sid in missing_ids or sname.lower() in missing_names_lower:
                covers.append(sname)
        if not covers:
            c_text = f"{c.get('title', '')} {c.get('description', '')}".lower()
            for m in missing_skills:
                if m["name"].lower() in c_text:
                    covers.append(m["name"])
        if covers:
            elective_candidates.append(
                (
                    len(covers),
                    {
                        "course_id": str(c["_id"]),
                        "code": code,
                        "title": c.get("title", ""),
                        "credit_hours": c.get("credit_hours", 3),
                        "seats_taken": c.get("seats_taken", 0),
                        "seats_total": c.get("seats_total", 0),
                        "covers_skills": covers,
                    },
                )
            )
    elective_candidates.sort(key=lambda item: item[0], reverse=True)
    recommended_electives = [item[1] for item in elective_candidates[:2]]

    return {
        "title": target_title,
        "company": target_company,
        "match_pct": match_pct,
        "required_count": total_req,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "recommended_electives": recommended_electives,
    }


async def ensure_alumni_seeded(db: Any) -> int:
    count = await db.alumni_outcomes.count_documents({})
    if count > 0:
        return count

    seed_path = Path(__file__).resolve().parents[3] / "ai-engine" / "engine" / "ml" / "data" / "seed_alumni.csv"
    if not seed_path.exists():
        return 0

    docs: list[dict[str, Any]] = []
    now = datetime.now(UTC)
    with seed_path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        for idx, row in enumerate(reader):
            if idx >= 1000:
                break
            profile = json.loads(row.get("profile_json") or "{}")
            docs.append(
                {
                    "alumni_id": row.get("alumni_id") or f"SYN-{idx+1}",
                    "career_label": row.get("career_label", "software_engineer"),
                    "cgpa": profile.get("cgpa"),
                    "course_counts": profile.get("course_counts", {}),
                    "verified_skills": profile.get("verified_skills", {}),
                    "source": "seed",
                    "created_at": now,
                }
            )
    if docs:
        await db.alumni_outcomes.insert_many(docs)
    return len(docs)


async def import_alumni_csv(db: Any, csv_text: str) -> int:
    reader = csv.DictReader(io.StringIO(csv_text))
    if not reader.fieldnames:
        raise ValueError("Alumni CSV must include a header row.")
    now = datetime.now(UTC)
    inserted = 0
    for idx, row in enumerate(reader, start=1):
        label = (row.get("career_label") or row.get("career") or "").strip().lower().replace(" ", "_")
        if not label:
            continue
        profile = json.loads(row["profile_json"]) if row.get("profile_json") else {}
        cgpa_raw = profile.get("cgpa") if profile else row.get("cgpa")
        cgpa_val = float(cgpa_raw) if cgpa_raw not in (None, "") else None
        alumni_id = row.get("alumni_id") or row.get("roll_no") or f"REAL-{idx}"
        await db.alumni_outcomes.update_one(
            {"alumni_id": alumni_id},
            {
                "$set": {
                    "alumni_id": alumni_id,
                    "career_label": label,
                    "cgpa": cgpa_val,
                    "course_counts": profile.get("course_counts", {}),
                    "verified_skills": profile.get("verified_skills", {}),
                    "source": "real",
                    "updated_at": now,
                }
            },
            upsert=True,
        )
        inserted += 1
    return inserted


async def get_alumni_benchmarks(db: Any, student_id: str) -> dict[str, Any]:
    total_seeded = await ensure_alumni_seeded(db)
    if total_seeded == 0:
        return {"cohort_size": 0, "cgpa_band": "All", "outcomes": [], "top_skills": [], "top_companies": []}

    profile = await db.student_profiles.find_one({"user_id": student_id}) or {}
    cgpa = profile.get("cgpa")

    # Collect student's normalized skill/interest slugs for peer similarity matching
    skills_docs = await db.skills.find({"is_active": True}).to_list(500)
    id_to_slug = {str(s["_id"]): str(s.get("slug", "")).replace("-", "_").lower() for s in skills_docs}
    name_to_slug = {str(s.get("name", "")).lower(): str(s.get("slug", "")).replace("-", "_").lower() for s in skills_docs}

    student_terms: set[str] = set()
    for vs in profile.get("verified_skills", []):
        sid = str(vs.get("skill_id", ""))
        student_terms.add(id_to_slug.get(sid, sid.replace("-", "_").lower()))
    for sr in profile.get("self_reported_skills", []):
        sid = str(sr.get("skill_id", sr)) if isinstance(sr, dict) else str(sr)
        student_terms.add(id_to_slug.get(sid, sid.replace("-", "_").lower()))
    for c in profile.get("completed_courses", []):
        for sid in c.get("skill_ids", []):
            student_terms.add(id_to_slug.get(str(sid), str(sid).replace("-", "_").lower()))
    for tag in profile.get("interest_tags", []):
        t = str(tag.get("tag", "")).strip().lower()
        if t in name_to_slug:
            student_terms.add(name_to_slug[t])
        elif t:
            student_terms.add(t.replace(" ", "_").replace("-", "_"))
    student_terms.discard("")

    query: dict[str, Any] = {}
    band_label = "All Graduates"
    if cgpa is not None:
        low = round(max(0.0, float(cgpa) - 0.55), 2)
        high = round(min(4.0, float(cgpa) + 0.55), 2)
        query["cgpa"] = {"$gte": low, "$lte": high}
        band_label = f"CGPA {low:.2f}–{high:.2f}"

    candidates = await db.alumni_outcomes.find(query).limit(1000).to_list(1000)
    if len(candidates) < 30:
        candidates = await db.alumni_outcomes.find({}).limit(1000).to_list(1000)
        band_label = "All Graduates"

    # Rank candidates by skill/interest overlap + CGPA proximity, then take top 50 closest peers
    if student_terms:
        scored: list[tuple[float, dict[str, Any]]] = []
        for p in candidates:
            p_skills = {
                str(k).lower(): float(v or 0)
                for k, v in (p.get("verified_skills") or {}).items()
                if float(v or 0) >= 55
            }
            overlap = sum((p_skills[t] / 100.0) for t in student_terms if t in p_skills)
            if p.get("source") == "real":
                overlap += 0.5
            cgpa_bonus = 0.0
            if cgpa is not None and p.get("cgpa") is not None:
                cgpa_bonus = max(0.0, 0.5 - abs(float(cgpa) - float(p["cgpa"])) * 0.4)
            scored.append((overlap + cgpa_bonus, p))
        scored.sort(key=lambda item: item[0], reverse=True)
        peers = [item[1] for item in scored[:50]]
    else:
        peers = candidates[:80]

    role_counts: Counter[str] = Counter()
    skill_counts: Counter[str] = Counter()
    for p in peers:
        role = str(p.get("career_label", ""))
        if role:
            role_counts[role] += 1
        for sk, val in (p.get("verified_skills") or {}).items():
            if float(val or 0) >= 60:
                skill_counts[sk] += 1

    total_peers = max(1, len(peers))
    outcomes = [
        {
            "career_label": role,
            "title": _career_title(role),
            "count": count,
            "percentage": round((count / total_peers) * 100),
        }
        for role, count in role_counts.most_common(5)
        if count >= 2 or len(peers) < 15
    ]
    top_skills = [
        {"name": _career_title(sk), "count": cnt, "percentage": round((cnt / total_peers) * 100)}
        for sk, cnt in skill_counts.most_common(6)
    ]

    # Also aggregate real hiring companies from live scraped job postings
    company_counts: Counter[str] = Counter()
    async for jp in db.job_postings.find({}, {"company": 1}).limit(500):
        comp = str(jp.get("company", "")).strip()
        if comp:
            company_counts[comp] += 1
    top_companies = [{"name": name, "openings": cnt} for name, cnt in company_counts.most_common(6)]

    return {
        "cohort_size": len(peers),
        "cgpa_band": band_label,
        "outcomes": outcomes,
        "top_skills": top_skills,
        "top_companies": top_companies,
    }
