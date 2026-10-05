from __future__ import annotations

import io
import re
from typing import Any

import httpx
import pdfplumber
import pytesseract  # type: ignore[import-untyped]

from app.core.config import settings


def extract_pdf_text(content: bytes) -> str:
    pages = []
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page in pdf.pages:
            text = page.extract_text() or ""
            if not text.strip():
                try:
                    text = pytesseract.image_to_string(page.to_image(resolution=160).original)
                except Exception:
                    text = ""
            if text.strip():
                pages.append(text.strip())
    return "\n\n".join(pages)


async def parse_transcript(db: Any, user_id: str, file_id: str) -> dict[str, Any]:
    from bson import ObjectId
    from motor.motor_asyncio import AsyncIOMotorGridFSBucket

    file_record = await db["fs.files"].find_one({"_id": ObjectId(file_id), "metadata.owner_id": user_id})
    if file_record is None:
        raise ValueError("Transcript file does not exist for this user.")
    stream = await AsyncIOMotorGridFSBucket(db).open_download_stream(ObjectId(file_id))
    content: bytes = await stream.read()
    text = await __import__("asyncio").to_thread(extract_pdf_text, content)
    if not text.strip():
        raise ValueError("No readable transcript text found.")
    try:
        async with httpx.AsyncClient(
            base_url=settings.AI_ENGINE_URL,
            timeout=httpx.Timeout(settings.AI_TIMEOUT_S),
            headers={"X-Internal-Key": settings.AI_INTERNAL_KEY},
        ) as client:
            response = await client.post("/v1/transcript/parse-text", json={"text": text})
            response.raise_for_status()
            result = response.json()
    except httpx.HTTPError:
        result = _fallback_parse(text)
    return result


def _fallback_parse(text: str) -> dict[str, Any]:
    pattern = re.compile(
        r"(?P<code>[A-Z]{2,5}[- ]?\d{3,4})\s+(?P<title>[^\n,;]{3,100}?)\s+(?P<grade>A|A-|B\+|B|B-|C\+|C|C-|D|F)\b",
        re.IGNORECASE,
    )
    grade_points = {"A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7, "C+": 2.3, "C": 2.0, "C-": 1.7, "D": 1.0, "F": 0.0}
    courses: list[dict[str, Any]] = []
    for match in pattern.finditer(text):
        grade = match.group("grade").upper()
        courses.append(
            {
                "course_code": match.group("code").replace(" ", "-").upper(),
                "course_title": match.group("title").strip(),
                "grade": grade,
                "grade_points": grade_points[grade],
                "semester": 1,
                "credit_hours": 3,
                "skill_ids": [],
            }
        )
    cgpa = re.search(r"\bCGPA\s*[:=]?\s*([0-4](?:\.\d{1,2})?)", text, re.IGNORECASE)
    return {
        "completed_courses": courses,
        "cgpa": float(cgpa.group(1)) if cgpa else None,
        "needs_confirmation": True,
        "fallback": "local_transcript_parser",
    }
