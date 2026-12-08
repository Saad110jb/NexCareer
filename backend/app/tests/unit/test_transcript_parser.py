from __future__ import annotations

import pytest
from bson import ObjectId

from app.services import transcript_parser


@pytest.mark.asyncio
async def test_transcript_parser_returns_confirmable_rows_without_raw_text(monkeypatch):
    file_id = ObjectId()

    class Files:
        async def find_one(self, query):
            assert query["_id"] == file_id
            assert query["metadata.owner_id"] == "student-1"
            return {"_id": file_id, "filename": "transcript.pdf"}

    class Skills:
        def find(self, _query):
            return self

        async def to_list(self, _length):
            return []

    class Database:
        def __getitem__(self, name):
            if name == "fs.files":
                return Files()
            if name == "skills":
                return Skills()
            raise KeyError(name)

    class Stream:
        async def read(self):
            return b"pdf data"

    class Bucket:
        def __init__(self, _database):
            pass

        async def open_download_stream(self, requested_id):
            assert requested_id == file_id
            return Stream()

    class Response:
        def raise_for_status(self):
            raise transcript_parser.httpx.ConnectError("AI service unavailable")

    class Client:
        def __init__(self, **_kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return None

        async def post(self, *_args, **_kwargs):
            return Response()

    monkeypatch.setattr("motor.motor_asyncio.AsyncIOMotorGridFSBucket", Bucket)
    monkeypatch.setattr(transcript_parser, "extract_pdf_text", lambda _content: "CS-101 Intro to Programming A\nCGPA: 3.4")
    monkeypatch.setattr(transcript_parser.httpx, "AsyncClient", Client)

    result = await transcript_parser.parse_transcript(Database(), "student-1", str(file_id))

    assert result["completed_courses"][0]["course_code"] == "CS-101"
    assert result["cgpa"] == 3.4
    assert result["fallback"] == "local_transcript_parser"
    assert "raw_text" not in result


def test_fallback_parse_maps_six_semesters_chronologically():
    transcript_text = "\n".join(
        [
            "Fall 2022",
            "CS-1002 Programming Fundamentals B 3.00",
            "Spring 2023",
            "CS-1004 Object Oriented Programming B+ 3.33",
            "Fall 2023",
            "CS-2001 Data Structures A- 3.67",
            "Spring 2024",
            "CS-2005 Database Systems B 3.00",
            "Fall 2024",
            "CS-3001 Computer Networks A 4.00",
            "Spring 2025",
            "AI-3002 Machine Learning A- 3.67",
            "CGPA: 3.45",
        ]
    )
    result = transcript_parser._fallback_parse(transcript_text)
    semesters = {c["course_code"]: c["semester"] for c in result["completed_courses"]}
    assert semesters == {
        "CS-1002": 1,
        "CS-1004": 2,
        "CS-2001": 3,
        "CS-2005": 4,
        "CS-3001": 5,
        "AI-3002": 6,
    }
    assert result["cgpa"] == 3.45
