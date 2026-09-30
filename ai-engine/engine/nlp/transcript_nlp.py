from __future__ import annotations

import re


COURSE_ROW = re.compile(
    r"(?P<code>[A-Z]{2,5}[- ]?\d{3,4})\s+(?P<title>[^\n,;]{3,100}?)\s+(?P<grade>A|A-|B\+|B|B-|C\+|C|C-|D|F)\b",
    re.IGNORECASE,
)


def parse_transcript_text(text: str) -> dict:
    courses = []
    for match in COURSE_ROW.finditer(text):
        grade = match.group("grade").upper()
        courses.append(
            {
                "course_code": match.group("code").replace(" ", "-").upper(),
                "course_title": match.group("title").strip(" -"),
                "grade": grade,
                "grade_points": _grade_points(grade),
            }
        )
    cgpa_match = re.search(r"\bCGPA\s*[:=]?\s*([0-4](?:\.\d{1,2})?)", text, re.IGNORECASE)
    return {
        "completed_courses": courses,
        "cgpa": float(cgpa_match.group(1)) if cgpa_match else None,
        "needs_confirmation": True,
    }


def _grade_points(grade: str) -> float:
    return {
        "A": 4.0, "A-": 3.7, "B+": 3.3, "B": 3.0, "B-": 2.7,
        "C+": 2.3, "C": 2.0, "C-": 1.7, "D": 1.0, "F": 0.0,
    }[grade]