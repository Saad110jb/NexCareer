from __future__ import annotations

import asyncio
from typing import Any

import httpx
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.services.assessment_service import persist_grade
from app.workers.celery_app import celery_app


async def _grade_coding(db: Any, assessment_id: str) -> dict[str, Any]:
    assessment = await db.assessments.find_one({"_id": ObjectId(assessment_id)})
    if assessment is None:
        raise ValueError("Assessment not found")
    if assessment.get("status") == "graded":
        return {"status": "graded", "score": assessment.get("score")}
    if assessment.get("status") not in {"submitted", "grading_failed"}:
        raise ValueError("Assessment is not awaiting coding grade")

    answers = {row.get("question_id"): row.get("answer") for row in assessment.get("answers", [])}
    per_question = []
    passed_count = 0
    total_count = 0
    async with httpx.AsyncClient(
        base_url=settings.SANDBOX_URL, timeout=settings.SANDBOX_TIMEOUT_S + 2
    ) as client:
        for question in assessment.get("questions", []):
            answer = answers.get(str(question["_id"]), {})
            code = answer.get("code", "") if isinstance(answer, dict) else str(answer)
            coding = question.get("coding", {})
            tests = coding.get("hidden_tests") or coding.get("tests") or question.get("tests", [])
            if not tests:
                raise ValueError("Coding question has no grading tests")
            response = await client.post(
                "/run",
                json={
                    "language": coding.get("language", "python"),
                    "code": code,
                    "tests": [
                        {
                            "input": item.get("input", ""),
                            "expected_output": item.get("expected_output", ""),
                        }
                        for item in tests
                    ],
                },
            )
            response.raise_for_status()
            result = response.json()
            count = int(result.get("total", 0))
            passed = int(result.get("passed", 0))
            total_count += count
            passed_count += passed
            per_question.append(
                {
                    "question_id": str(question["_id"]),
                    "correct": count > 0 and passed == count,
                    "passed_tests": passed,
                    "total_tests": count,
                    "topic": question.get("topic", "coding"),
                }
            )
    score = 100 * passed_count / total_count if total_count else 0.0
    return await persist_grade(db, assessment, score, per_question)


@celery_app.task(bind=True, max_retries=3, acks_late=True)
def grade_coding_assessment(self, assessment_id: str):
    client: Any = AsyncIOMotorClient(settings.MONGO_URI)
    database = client[settings.MONGO_DB]
    try:
        return asyncio.run(_grade_coding(database, assessment_id))
    except Exception as exc:
        try:
            asyncio.run(
                database.assessments.update_one(
                    {"_id": ObjectId(assessment_id)},
                    {"$set": {"status": "grading_failed"}},
                )
            )
        finally:
            raise self.retry(exc=exc, countdown=5 * (2**self.request.retries)) from exc
    finally:
        client.close()
