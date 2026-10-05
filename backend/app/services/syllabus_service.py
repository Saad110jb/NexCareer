from __future__ import annotations

import asyncio
import io
from datetime import UTC, datetime
from typing import Any

import httpx
import pdfplumber
import pytesseract  # type: ignore[import-untyped]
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
            if not text.strip():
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
        if 3 <= len(value) <= 100 and value.lower() not in seen:
            topics.append(value)
            seen.add(value.lower())
        if len(topics) >= 100:
            break
    return topics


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
        async with httpx.AsyncClient(
            base_url=settings.AI_ENGINE_URL,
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
                        "meta": {"course_id": str(syllabus["course_id"])},
                    }
                },
                upsert=True,
            )
        await db["syllabi"].update_one(
            {"_id": syllabus_oid},
            {
                "$set": {
                    "raw_text": text,
                    "topics": _topics(text),
                    "parse_status": "searchable",
                    "error": None,
                    "chunk_count": len(chunks),
                    "updated_at": datetime.now(UTC),
                }
            },
        )
        await event_bus.emit(
            "syllabus.indexed",
            {"syllabus_id": syllabus_id, "course_id": str(syllabus["course_id"])},
        )
        return {"syllabus_id": syllabus_id, "status": "searchable", "chunk_count": len(chunks)}
    except Exception as exc:
        await db["syllabi"].update_one(
            {"_id": syllabus_oid},
            {"$set": {"parse_status": "failed", "error": str(exc)[:500]}},
        )
        raise
