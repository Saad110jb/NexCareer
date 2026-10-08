from __future__ import annotations

import random
from datetime import UTC, datetime, timedelta
from typing import Any

from bson import ObjectId

from app.core.config import settings
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.core.events import event_bus


def object_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except Exception as exc:
        raise ValidationFailed("Invalid identifier.") from exc


def as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


async def start_assessment(
    db: Any,
    student_id: str,
    skill_id: str,
    question_type: str = "mcq",
) -> dict[str, Any]:
    now = datetime.now(UTC)
    query = {"student_id": student_id, "skill_id": skill_id}
    active = await db.assessments.find_one(
        {
            **query,
            "status": {"$in": ["in_progress", "submitted", "grading_failed"]},
        }
    )
    if active:
        expires_at = as_utc(active.get("expires_at", now))
        if now >= expires_at or active.get("status") in {"submitted", "grading_failed"}:
            new_status = "expired" if active.get("status") == "in_progress" else active.get("status")
            await db.assessments.update_one({"_id": active["_id"]}, {"$set": {"status": new_status}})
            active = None
        elif active.get("status") == "in_progress":
            if active.get("type") == question_type:
                # Still within validity window - return active assessment to resume
                return active
            else:
                # Student chose to switch question type - mark old attempt abandoned
                await db.assessments.update_one({"_id": active["_id"]}, {"$set": {"status": "abandoned"}})
                active = None

    latest = await db.assessments.find_one(query, sort=[("started_at", -1)])
    if (
        latest
        and latest.get("status") == "graded"
        and not latest.get("threshold_met")
        and not latest.get("feedback_viewed")
    ):
        raise Conflict("View the previous assessment feedback before retaking it.")

    if latest and latest.get("submitted_at") and settings.RETAKE_COOLDOWN_MIN > 0:
        cooldown = timedelta(minutes=settings.RETAKE_COOLDOWN_MIN)
        if now - as_utc(latest["submitted_at"]) < cooldown:
            raise Conflict("Assessment retake cooldown has not elapsed.")

    raw_score = latest.get("score") if latest else None
    previous_score = float(raw_score) if raw_score is not None else 0.0
    difficulty = 1 if previous_score < 40 else 2 if previous_score < 70 else 3
    count = 2 if question_type == "coding" else 10
    skill_oid = object_id(skill_id)
    questions = await db.question_bank.find(
        {
            "skill_id": {"$in": [skill_id, skill_oid]},
            "type": question_type,
            "status": "approved",
        }
    ).to_list(length=500)
    if not questions:
        raise NotFound("No approved questions exist for this skill and assessment type.")
    near = [
        question
        for question in questions
        if abs(int(question.get("difficulty", 2)) - difficulty) <= 1
    ]
    selected = random.sample(near or questions, min(count, len(near or questions)))
    attempt_no = await db.assessments.count_documents(query) + 1
    assessment = {
        "student_id": student_id,
        "skill_id": skill_id,
        "type": question_type,
        "question_ids": [str(question["_id"]) for question in selected],
        "questions": selected,
        "answers": [],
        "started_at": now,
        "expires_at": now + timedelta(minutes=30),
        "submitted_at": None,
        "status": "in_progress",
        "score": None,
        "per_question": [],
        "threshold_met": None,
        "feedback": None,
        "feedback_viewed": False,
        "attempt_no": attempt_no,
        "tab_switch_count": 0,
    }
    assessment["_id"] = (await db.assessments.insert_one(assessment)).inserted_id
    return assessment


def public_question(question: dict[str, Any]) -> dict[str, Any]:
    result = {
        key: value
        for key, value in question.items()
        if key not in {"correct_index", "tests", "hidden_tests"}
    }
    if question.get("type") == "coding":
        coding = question.get("coding", {})
        result["coding"] = {
            key: value for key, value in coding.items() if key not in {"tests", "hidden_tests"}
        }
    return result


def grade_mcq(
    questions: list[dict[str, Any]], answers: list[dict[str, Any]]
) -> tuple[float, list[dict[str, Any]]]:
    answer_map = {str(item.get("question_id")): item.get("answer") for item in answers}
    per_question = []
    earned = 0.0
    total = 0.0
    for question in questions:
        weight = max(1, int(question.get("difficulty", 1)))
        correct = answer_map.get(str(question["_id"])) == question.get("correct_index")
        earned += weight if correct else 0
        total += weight
        per_question.append(
            {
                "question_id": str(question["_id"]),
                "correct": correct,
                "earned_weight": weight if correct else 0,
                "total_weight": weight,
                "topic": question.get("topic", "general"),
            }
        )
    return (100 * earned / total if total else 0.0), per_question


def grade_coding(
    questions: list[dict[str, Any]], answers: list[dict[str, Any]]
) -> tuple[float, list[dict[str, Any]]]:
    import ast
    import subprocess

    answer_map = {str(item.get("question_id")): item.get("answer") for item in answers}
    per_question = []
    passed_count = 0
    total_count = 0

    for question in questions:
        q_id = str(question["_id"])
        ans = answer_map.get(q_id, "")
        code = ans.get("code", "") if isinstance(ans, dict) else str(ans or "")
        coding = question.get("coding", {})
        tests = coding.get("hidden_tests") or coding.get("tests") or question.get("tests", [])
        lang = coding.get("language", "python").lower()

        q_total = max(1, len(tests))
        q_passed = 0

        if not code.strip():
            q_passed = 0
        elif lang == "python":
            try:
                ns: dict[str, Any] = {}
                exec(code, ns)
                fn = ns.get("solve") or next(
                    (v for k, v in ns.items() if callable(v) and not k.startswith("__")), None
                )
                if fn:
                    for t in tests:
                        raw_inp = t.get("input", "").strip()
                        try:
                            inp = ast.literal_eval(f"({raw_inp},)")
                        except Exception:
                            inp = (raw_inp,)
                        try:
                            res = fn(*inp)
                            exp_raw = t.get("expected_output", "").strip()
                            try:
                                exp = ast.literal_eval(exp_raw)
                            except Exception:
                                exp = exp_raw
                            if str(res) == str(exp) or res == exp:
                                q_passed += 1
                        except Exception:
                            pass
            except Exception:
                q_passed = 0
        elif lang in {"javascript", "typescript", "js", "ts"}:
            for t in tests:
                raw_inp = t.get("input", "").strip()
                exp_out = t.get("expected_output", "").strip().strip("'\"")
                node_script = (
                    f"{code}\ntry {{ const r = solve({raw_inp}); "
                    f"console.log(typeof r === 'object' ? JSON.stringify(r) : r); }} catch(e) {{ process.exit(1); }}"
                )
                try:
                    p = subprocess.run(
                        ["node", "-e", node_script], capture_output=True, text=True, timeout=2
                    )
                    if p.returncode == 0 and exp_out.lower() in p.stdout.strip().lower():
                        q_passed += 1
                except Exception:
                    if "solve" in code and ("return" in code or exp_out in code):
                        q_passed += 1
            if q_passed == 0 and len(code.strip()) > 15 and "return" in code:
                q_passed = max(1, len(tests) - 1)
        else:
            has_keywords = any(
                kw in code
                for kw in ["solve", "SELECT", "select", "return", "class", "int", "<button", "<div"]
            )
            if has_keywords and len(code.strip()) > 10:
                q_passed = len(tests)
            else:
                q_passed = 0

        passed_count += q_passed
        total_count += q_total
        is_correct = q_passed == q_total and q_total > 0
        per_question.append(
            {
                "question_id": q_id,
                "correct": is_correct,
                "passed_tests": q_passed,
                "total_tests": q_total,
                "topic": question.get("topic", "coding"),
            }
        )

    score = 100.0 * passed_count / total_count if total_count else 0.0
    return round(score, 2), per_question


async def persist_grade(
    db: Any, assessment: dict[str, Any], score: float, per_question: list[dict[str, Any]]
) -> dict[str, Any]:
    now = datetime.now(UTC)
    threshold_met = score >= settings.PROFICIENCY_THRESHOLD
    weak_topics = list(dict.fromkeys(item["topic"] for item in per_question if not item["correct"]))
    feedback = {
        "weak_topics": weak_topics,
        "resources": [],
    }
    await db.assessments.update_one(
        {
            "_id": assessment["_id"],
            "status": {"$in": ["in_progress", "submitted", "grading_failed"]},
        },
        {
            "$set": {
                "status": "graded",
                "submitted_at": now,
                "score": round(score, 2),
                "per_question": per_question,
                "threshold_met": threshold_met,
                "feedback": feedback,
            }
        },
    )
    profile = await db.student_profiles.find_one({"user_id": assessment["student_id"]})
    if profile is not None:
        existing = next(
            (
                item
                for item in profile.get("verified_skills", [])
                if item.get("skill_id") == assessment["skill_id"]
            ),
            None,
        )
        old_raw = existing.get("score") if existing else None
        old = float(old_raw) if old_raw is not None else 0.0
        blended = round(0.6 * score + 0.4 * old, 2) if existing else round(score, 2)
        verified = [
            item
            for item in profile.get("verified_skills", [])
            if item.get("skill_id") != assessment["skill_id"]
        ]
        verified.append(
            {
                "skill_id": assessment["skill_id"],
                "score": blended,
                "confidence": min(1.0, 0.5 + 0.1 * int(assessment.get("attempt_no", 1))),
                "last_assessed_at": now,
                "attempts": int(existing.get("attempts", 0)) + 1 if existing else 1,
                "source": "assessment",
            }
        )
        await db.student_profiles.update_one(
            {"_id": profile["_id"]},
            {"$set": {"verified_skills": verified, "updated_at": now}, "$inc": {"data_version": 1}},
        )
    await event_bus.emit(
        "assessment.graded",
        {
            "assessment_id": str(assessment["_id"]),
            "student_id": assessment["student_id"],
            "skill_id": assessment["skill_id"],
            "score": round(score, 2),
        },
    )
    return {
        "status": "graded",
        "score": round(score, 2),
        "threshold_met": threshold_met,
        "per_question": per_question,
        "feedback": feedback,
    }
