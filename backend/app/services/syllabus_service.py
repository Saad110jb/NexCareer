from __future__ import annotations

import asyncio
import io
import re
from datetime import UTC, datetime
from typing import Any

import httpx
import pdfplumber

try:
    import pytesseract  # type: ignore[import-untyped]
except ImportError:
    pytesseract = None
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorGridFSBucket

from app.core.config import settings
from app.core.errors import NotFound, ValidationFailed
from app.core.events import event_bus


def split_text(text: str, words_per_chunk: int = 350, overlap: int = 50) -> list[str]:
    words = text.split()
    if not words:
        return []
    chunks = []
    start = 0
    while start < len(words):
        end = min(start + words_per_chunk, len(words))
        chunks.append(" ".join(words[start:end]))
        if end == len(words):
            break
        start = end - overlap
    return chunks


def extract_pdf_text(content: bytes) -> str:
    pages = []
    with pdfplumber.open(io.BytesIO(content)) as document:
        for page in document.pages:
            text = page.extract_text() or ""
            if not text.strip() and pytesseract is not None:
                try:
                    text = pytesseract.image_to_string(page.to_image(resolution=160).original)
                except Exception:
                    text = ""
            if text.strip():
                pages.append(text.strip())
    result = "\n\n".join(pages)
    if not result:
        raise ValidationFailed("No readable text found; provide a machine-readable PDF.")
    return result


def _topics(text: str) -> list[str]:
    seen = set()
    topics = []
    for line in text.splitlines():
        value = " ".join(line.split()).strip("-:#* ")
        # Clean common bullet point symbols
        value = re.sub(r"^[\u25cf\uf0b7\u2022\u2023\u25b6\u25aa\?\-]\s*", "", value).strip()
        if 3 <= len(value) <= 100 and value.lower() not in seen:
            topics.append(value)
            seen.add(value.lower())
        if len(topics) >= 100:
            break
    return topics


def extract_course_description(text: str, title: str = "") -> str:
    """Extract or synthesize an informative course description from syllabus text."""
    pattern = r"(?:^|\n)\s*(?:Course\s+Description|Course\s+Overview|About\s+the\s+Course|Description)[\s\:\-\–\—\n]+(.*?)(?=\n\s*(?:Learning\s+Objectives|Course\s+Outcomes|Objectives|Prerequisites|Skills\s+you|Grading|Week\s+\d|\Z))"
    match = re.search(pattern, text, re.IGNORECASE | re.DOTALL)
    if match:
        desc = " ".join(match.group(1).split()).strip()
        desc = re.sub(r"[\u25cf\uf0b7\u2022\u2023\u25b6\u25aa]", "", desc).strip()
        if len(desc) >= 50:
            return desc[:1500]

    intro_match = re.search(
        r"(?:^|\n)\s*(?:Introduction|Overview)[\s\:\-\–\—\n]+(.*?)(?=\n\s*(?:Week\s+\d|Lesson\s+\d|\Z))",
        text,
        re.IGNORECASE | re.DOTALL,
    )
    if intro_match:
        desc = " ".join(intro_match.group(1).split()).strip()
        desc = re.sub(r"[\u25cf\uf0b7\u2022\u2023\u25b6\u25aa]", "", desc).strip()
        if len(desc) >= 50:
            return desc[:1500]

    if title:
        return f"Comprehensive study in {title}, covering fundamental principles, practical development, and modern industry applications."
    return ""


def extract_skills_from_text(text: str, active_skills: list[dict[str, Any]]) -> tuple[list[str], list[str]]:
    """Match skills and aliases against syllabus text."""
    text_lower = text.lower()
    matched_ids: list[str] = []
    matched_names: list[str] = []
    for skill in active_skills:
        name = str(skill.get("name", "")).strip()
        if not name:
            continue
        aliases = [str(a).strip() for a in skill.get("aliases", []) if str(a).strip()]
        terms = [name, *aliases]
        for term in terms:
            if len(term) < 2:
                continue
            pattern = rf"(?<!\w){re.escape(term.lower())}(?!\w)"
            if re.search(pattern, text_lower):
                skill_id = str(skill["_id"])
                if skill_id not in matched_ids:
                    matched_ids.append(skill_id)
                    matched_names.append(name)
                break
    return matched_ids, matched_names


async def parse_and_index(db: Any, syllabus_id: str, file_id: str) -> dict[str, Any]:
    try:
        syllabus_oid = ObjectId(syllabus_id)
    except Exception as exc:
        raise NotFound("Syllabus not found.") from exc
    syllabus = await db["syllabi"].find_one({"_id": syllabus_oid})
    if syllabus is None:
        raise NotFound("Syllabus not found.")
    await db["syllabi"].update_one(
        {"_id": syllabus_oid}, {"$set": {"parse_status": "parsing", "error": None}}
    )
    try:
        file_oid = ObjectId(file_id)
        stream = await AsyncIOMotorGridFSBucket(db).open_download_stream(file_oid)
        pdf_bytes: bytes = await stream.read()
        text = await asyncio.to_thread(extract_pdf_text, pdf_bytes)
        chunks = split_text(text)
        topics = _topics(text)

        course_oid = syllabus.get("course_id")
        course = await db["courses"].find_one({"_id": course_oid}) if course_oid else None

        active_skills = await db["skills"].find({"is_active": True}).to_list(length=300)
        extracted_skill_ids, extracted_skill_names = extract_skills_from_text(text, active_skills)

        existing_desc = (course.get("description") or "").strip() if course else ""
        desc = existing_desc
        if not existing_desc or len(existing_desc) < 30:
            extracted_desc = extract_course_description(text, course.get("title", "") if course else "")
            if extracted_desc:
                desc = extracted_desc

        existing_skill_ids = [str(s) for s in (course.get("skill_ids") or []) if s] if course else []
        merged_skill_ids_str = list(dict.fromkeys(existing_skill_ids + extracted_skill_ids))
        merged_skill_oids = [ObjectId(s) for s in merged_skill_ids_str if ObjectId.is_valid(s)]

        ai_base_url = settings.AI_ENGINE_URL
        if "ai-engine" in ai_base_url:
            ai_base_url = "http://127.0.0.1:8001"

        async with httpx.AsyncClient(
            base_url=ai_base_url,
            timeout=httpx.Timeout(settings.AI_TIMEOUT_S),
            headers={"X-Internal-Key": settings.AI_INTERNAL_KEY},
        ) as client:
            response = await client.post("/v1/embed", json={"texts": chunks})
            response.raise_for_status()
            vectors = response.json().get("vectors", [])
            if len(vectors) != len(chunks):
                raise ValueError("AI embedding response did not match syllabus chunk count.")

            for index, (chunk, vector) in enumerate(zip(chunks, vectors, strict=True)):
                if len(vector) != 384:
                    raise ValueError("AI engine returned an embedding with an invalid dimension.")
                await db["embeddings"].update_one(
                    {"owner_type": "syllabus_chunk", "owner_id": syllabus_id, "chunk_index": index},
                    {
                        "$set": {
                            "owner_type": "syllabus_chunk",
                            "owner_id": syllabus_id,
                            "chunk_index": index,
                            "text": chunk,
                            "vector": vector,
                            "meta": {
                                "course_id": str(course_oid) if course_oid else "",
                                "skill_ids": merged_skill_ids_str,
                            },
                        }
                    },
                    upsert=True,
                )

            # Generate course-level vector embedding
            course_vector = None
            embedding_id = None
            if course:
                course_text = f"{course.get('code', '')} - {course.get('title', '')} ({course.get('department', 'Computer Science')}). {desc}. Topics: {', '.join(topics[:8])}. Skills: {', '.join(extracted_skill_names[:8])}".strip()
                c_resp = await client.post("/v1/embed", json={"texts": [course_text]})
                c_vectors = c_resp.json().get("vectors", [])
                if c_vectors and len(c_vectors[0]) == 384:
                    course_vector = c_vectors[0]
                    course_cid_str = str(course_oid)
                    now = datetime.now(UTC)
                    emb_doc = {
                        "owner_type": "course_chunk",
                        "owner_id": course_cid_str,
                        "chunk_index": 0,
                        "text": course_text,
                        "vector": course_vector,
                        "meta": {
                            "course_id": course_cid_str,
                            "code": course.get("code", ""),
                            "title": course.get("title", ""),
                            "skill_ids": merged_skill_ids_str,
                        },
                        "updated_at": now,
                    }
                    await db["embeddings"].update_one(
                        {"owner_type": "course_chunk", "owner_id": course_cid_str},
                        {"$set": emb_doc},
                        upsert=True,
                    )
                    emb_rec = await db["embeddings"].find_one(
                        {"owner_type": "course_chunk", "owner_id": course_cid_str}
                    )
                    embedding_id = str(emb_rec["_id"]) if emb_rec else course_cid_str

        await db["syllabi"].update_one(
            {"_id": syllabus_oid},
            {
                "$set": {
                    "raw_text": text,
                    "topics": topics,
                    "extracted_skill_ids": [ObjectId(s) for s in extracted_skill_ids if ObjectId.is_valid(s)],
                    "parse_status": "searchable",
                    "error": None,
                    "chunk_count": len(chunks),
                    "updated_at": datetime.now(UTC),
                }
            },
        )

        if course:
            course_update: dict[str, Any] = {
                "skill_ids": merged_skill_oids,
                "updated_at": datetime.now(UTC),
            }
            if desc and (not existing_desc or len(existing_desc) < 30):
                course_update["description"] = desc
            if course_vector:
                course_update["has_embedding"] = True
                course_update["embedding"] = course_vector
                course_update["embedding_id"] = embedding_id

            if not course.get("domain_ids") and not course.get("domain_id"):
                se_domain = await db["domains"].find_one(
                    {"name": {"$regex": "Computer Science|Software Engineering", "$options": "i"}}
                )
                if se_domain:
                    course_update["domain_id"] = str(se_domain["_id"])
                    course_update["domain_ids"] = [str(se_domain["_id"])]

            await db["courses"].update_one({"_id": course_oid}, {"$set": course_update})

        await event_bus.emit(
            "syllabus.indexed",
            {"syllabus_id": syllabus_id, "course_id": str(course_oid) if course_oid else ""},
        )
        return {
            "syllabus_id": syllabus_id,
            "status": "searchable",
            "chunk_count": len(chunks),
            "extracted_skills": extracted_skill_names,
            "has_embedding": bool(course_vector),
        }
    except Exception as exc:
        await db["syllabi"].update_one(
            {"_id": syllabus_oid},
            {"$set": {"parse_status": "failed", "error": str(exc)[:500]}},
        )
        raise
