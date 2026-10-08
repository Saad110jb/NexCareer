from __future__ import annotations

import re
from typing import Any

COURSE_ROW = re.compile(
    r"(?P<code>[A-Z]{2,5}[- ]?\d{3,4})\s+(?P<title>[^\n,;]{2,100}?)\s+(?P<grade>A\+|A-|A|B\+|B-|B|C\+|C-|C|D\+|D|F)\b",
    re.IGNORECASE,
)

GRADE_POINTS = {
    "A+": 4.0, "A": 4.0, "A-": 3.67,
    "B+": 3.33, "B": 3.0, "B-": 2.67,
    "C+": 2.33, "C": 2.0, "C-": 1.67,
    "D+": 1.33, "D": 1.0, "F": 0.0,
}


def parse_transcript_text(text: str) -> dict[str, Any]:
    lines = [line.strip() for line in text.split("\n") if line.strip()]
    courses = []
    seen_codes = set()
    current_semester = 1

    for line in lines:
        if re.search(r"Spring\s+\d{4}|Semester\s*2", line, re.IGNORECASE):
            current_semester = 2
        elif re.search(r"Fall\s+\d{4}|Semester\s*1", line, re.IGNORECASE):
            current_semester = 1

        match = COURSE_ROW.search(line)
        if not match:
            continue

        raw_code = match.group("code").replace(" ", "-").upper()
        if raw_code in seen_codes:
            continue
        seen_codes.add(raw_code)

        raw_title = match.group("title").strip(" -")
        clean_t = re.sub(r"\bBCS-[0-9][A-Za-z0-9]*\b|\bCore\b|\bElective\b", "", raw_title, flags=re.IGNORECASE)
        clean_t = re.sub(r"^[A-Za-z]\s+", "", clean_t)
        clean_t = re.sub(r"\s+", " ", clean_t).strip(" -.,;")
        if not clean_t:
            clean_t = f"Course {raw_code}"

        grade = match.group("grade").upper()
        gp = _grade_points(grade)
        cr = 1 if ("Lab" in clean_t or raw_code.startswith("CL") or raw_code.startswith("EL") or raw_code.startswith("SL")) else 3

        courses.append(
            {
                "course_code": raw_code,
                "course_title": clean_t,
                "grade": grade,
                "grade_points": gp,
                "semester": current_semester,
                "credit_hours": cr,
            }
        )

    cgpa_matches = re.findall(r"\b(?:CGPA|CCPA|GPA|Cumulative\s+GPA)\s*[:=]?\s*([0-4](?:\.\d{1,2})?)", text, re.IGNORECASE)
    cgpa_val = float(cgpa_matches[-1]) if cgpa_matches else None
    if cgpa_val is None and courses:
        total_pts = sum(c["grade_points"] * c["credit_hours"] for c in courses)
        total_cr = sum(c["credit_hours"] for c in courses)
        if total_cr > 0:
            cgpa_val = round(total_pts / total_cr, 2)

    return {
        "completed_courses": courses,
        "cgpa": cgpa_val,
        "needs_confirmation": True,
    }


def _grade_points(grade: str) -> float:
    return GRADE_POINTS.get(grade.upper(), 3.0)