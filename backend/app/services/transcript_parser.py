from __future__ import annotations

import io
import re
from typing import Any

import httpx
import pdfplumber

try:
    import pytesseract  # type: ignore[import-untyped]
except ImportError:
    pytesseract = None

from app.core.config import settings

KNOWN_DEPTS = {"CL", "CS", "EE", "EL", "MT", "SL", "SS", "NS", "SE", "AI", "DS", "CY", "MG", "HU", "BA", "AF", "CV", "ME"}

TERM_RE = re.compile(r"\b(Fall|Spring|Summer)\s*[-/]?\s*(20\d{2})\b", re.IGNORECASE)
EXPLICIT_SEM_RE = re.compile(r"\b(?:Semester|Sem)\s*[-:#]?\s*([1-8])\b", re.IGNORECASE)


def _build_term_semester_map(texts: list[str]) -> dict[tuple[str, int], int]:
    """Map chronological (season, year) headers to semester numbers 1..8."""
    season_order = {"spring": 0, "summer": 1, "fall": 2}
    found: set[tuple[int, int, str]] = set()
    for text in texts:
        for m in TERM_RE.finditer(text):
            season = m.group(1).lower()
            year = int(m.group(2))
            found.add((year, season_order[season], season))
    term_map: dict[tuple[str, int], int] = {}
    sem_idx = 0
    for year, _order, season in sorted(found):
        if season in {"fall", "spring"}:
            sem_idx = min(8, sem_idx + 1)
        elif sem_idx == 0:
            sem_idx = 1
        term_map[(season, year)] = sem_idx
    return term_map


def _parse_semester_from_text(
    text: str,
    term_map: dict[tuple[str, int], int],
    current_semester: int,
) -> int:
    m_sem = EXPLICIT_SEM_RE.search(text)
    if m_sem:
        return max(1, min(8, int(m_sem.group(1))))
    m_term = TERM_RE.search(text)
    if m_term:
        key = (m_term.group(1).lower(), int(m_term.group(2)))
        if key in term_map:
            return term_map[key]
    return current_semester

EXACT_POINTS_GRADE = {
    4.0: "A",
    3.67: "A-",
    3.33: "B+",
    3.0: "B",
    2.67: "B-",
    2.33: "C+",
    2.0: "C",
    1.67: "C-",
    1.33: "D+",
    1.0: "D",
    0.0: "F",
}

GRADE_POINTS = {
    "A+": 4.0, "A": 4.0, "A-": 3.67,
    "B+": 3.33, "B": 3.0, "B-": 2.67,
    "C+": 2.33, "C": 2.0, "C-": 1.67,
    "D+": 1.33, "D": 1.0, "F": 0.0,
}


def clean_code(raw: str) -> str:
    raw_clean = raw.strip()
    m_dept = re.match(r"^([A-Za-z]{2,3})", raw_clean)
    if not m_dept:
        return ""
    cand_dept = m_dept.group(1).upper()
    if cand_dept not in KNOWN_DEPTS and len(cand_dept) == 3 and cand_dept[:2] in KNOWN_DEPTS:
        dept = cand_dept[:2]
        rest = raw_clean[2:]
    elif cand_dept in KNOWN_DEPTS:
        dept = cand_dept
        rest = raw_clean[len(dept):]
    elif len(cand_dept) == 2 and cand_dept.isupper():
        dept = cand_dept
        rest = raw_clean[2:]
    else:
        return ""

    rest_norm = (
        rest.replace("i", "1")
        .replace("l", "1")
        .replace("I", "1")
        .replace("o", "0")
        .replace("O", "0")
        .replace("q", "0")
        .replace("Q", "0")
    )
    m_num = re.search(r"(\d{3,4})", rest_norm)
    if not m_num:
        return ""
    num = m_num.group(1)
    return f"{dept}-{num}"


def clean_title(title: str, code: str = "") -> str:
    t = re.sub(r"\bBCS-[0-9][A-Za-z0-9]*\b", "", title, flags=re.IGNORECASE)
    t = re.sub(r"\b(Core|Elective)\b", "", t, flags=re.IGNORECASE)
    t = re.sub(r"^[A-Za-z]\s+", "", t)
    t = re.sub(r"\s+", " ", t).strip(" -.,;")
    t = re.sub(r"ObjectOriented", "Object Oriented", t)
    t = re.sub(r"Informationand", "Information and", t)
    if "Physics" in t and "Applied" not in t and "NS" in code:
        t = "Applied Physics"
    elif "English" in t and "Composition" not in t and code == "SS-1004":
        t = "English Composition"
    return t


def parse_image_boxes(content: bytes, skill_lookup: dict[str, str] | None = None) -> dict[str, Any] | None:
    try:
        from rapidocr_onnxruntime import RapidOCR

        engine = RapidOCR(text_score=0.2)
        result, _ = engine(content)
        if not result:
            return None
        boxes = []
        for b, text, score in result:
            t = str(text).strip()
            if not t:
                continue
            boxes.append({
                "text": t,
                "x": min(pt[0] for pt in b),
                "x_max": max(pt[0] for pt in b),
                "y": min(pt[1] for pt in b),
                "y_max": max(pt[1] for pt in b),
            })
    except Exception:
        return None

    if len(boxes) < 10:
        return None

    mid_x = max(b["x_max"] for b in boxes) / 2.0
    left_boxes = [b for b in boxes if b["x"] < mid_x]
    right_boxes = [b for b in boxes if b["x"] >= mid_x]

    columns = (
        [(left_boxes, 1), (right_boxes, 2)]
        if len(left_boxes) > 10 and len(right_boxes) > 10
        else [(boxes, 1)]
    )

    all_courses: list[dict[str, Any]] = []
    all_cgpas: list[float] = []
    term_map = _build_term_semester_map([b["text"] for b in boxes])

    for col_boxes, sem_default in columns:
        col_boxes.sort(key=lambda b: (b["y"], b["x"]))
        sem_markers: list[tuple[float, int]] = []
        running_sem = sem_default
        for b in col_boxes:
            next_sem = _parse_semester_from_text(b["text"], term_map, -1)
            if next_sem != -1:
                running_sem = next_sem
                sem_markers.append((b["y"], running_sem))
            m_gpa = re.search(r"(?:CGPA|CCPA|GPA)\s*[:=]?\s*([0-4](?:\.\d{1,2})?)", b["text"], re.IGNORECASE)
            if m_gpa:
                all_cgpas.append(float(m_gpa.group(1)))

        min_x = min(b["x"] for b in col_boxes)

        crd_header_x = None
        for b in col_boxes:
            if re.search(r"CrdHrs|Cr\.?Hrs|Credit", b["text"], re.IGNORECASE):
                crd_header_x = b["x"]
                break

        split_x = crd_header_x if crd_header_x else (min_x + 200)

        code_candidates = []
        for b in col_boxes:
            if b["x"] <= min_x + 120:
                code = clean_code(b["text"])
                if code and len(code) >= 6:
                    code_candidates.append({"box": b, "code": code, "y": b["y"]})

        filtered_codes = []
        for c in code_candidates:
            if not filtered_codes or (c["y"] - filtered_codes[-1]["y"] > 18):
                filtered_codes.append(c)

        for i, c in enumerate(filtered_codes):
            y_start = c["y"] - 6
            y_end = filtered_codes[i + 1]["y"] - 6 if i + 1 < len(filtered_codes) else 9999.0
            row_boxes = [b for b in col_boxes if y_start <= b["y"] < y_end]
            sem_num = sem_default
            for marker_y, marker_sem in sem_markers:
                if marker_y <= c["y"]:
                    sem_num = marker_sem
                else:
                    break

            title_parts: list[dict[str, Any]] = []
            code_text = c["box"]["text"]
            clean_code_text = re.sub(r"\bBCS-[0-9][A-Za-z0-9]*\b", "", code_text).strip()
            m_after = re.match(r"^[A-Za-z]{2,4}[- ]?[0-9ilIoOqQA-Za-z]{3,4}\s*(.*)", clean_code_text)
            if m_after and m_after.group(1).strip():
                p = m_after.group(1).strip()
                if len(p) > 2:
                    title_parts.append({"x": c["box"]["x"], "y": c["box"]["y"], "text": p})

            for b in row_boxes:
                if b == c["box"]:
                    continue
                if b["x"] < split_x - 10:
                    clean_t = re.sub(r"\bBCS-[0-9][A-Za-z0-9]*\b|\b(Core|Elective|Remarks)\b", "", b["text"], flags=re.IGNORECASE).strip()
                    if clean_t and not re.fullmatch(r"[A-F][+-]?|[0-4]\.\d{1,2}|[0-4]", clean_t):
                        title_parts.append({"x": b["x"], "y": b["y"], "text": clean_t})

            title_parts.sort(key=lambda item: (item["y"], item["x"]))
            raw_title = " ".join(item["text"] for item in title_parts)
            title = clean_title(raw_title, c["code"])

            data_boxes = [b for b in row_boxes if b["x"] >= split_x - 10]
            data_boxes.sort(key=lambda item: item["x"])

            detected_grade = None
            detected_points = None
            detected_cr = None

            for b in data_boxes:
                t = b["text"].strip()
                if detected_cr is None and t in {"1", "2", "3", "4"}:
                    detected_cr = int(t)
                    continue

                m_gr = re.search(r"\b(A\+|A-|A|B\+|B-|B|C\+|C-|C|D\+|D|F)\b", t)
                if detected_grade is None and m_gr and t not in {"BCS", "Core", "Elective"}:
                    detected_grade = m_gr.group(1)
                    continue

                m_pt = re.search(r"\b([0-4](?:\.\d{1,2})?)\b", t)
                if m_pt:
                    detected_points = float(m_pt.group(1))

            if detected_points is not None:
                closest_pt = min(EXACT_POINTS_GRADE.keys(), key=lambda pt: abs(pt - detected_points))
                grade = EXACT_POINTS_GRADE[closest_pt]
                gp = detected_points
            elif detected_grade:
                grade = detected_grade
                gp = GRADE_POINTS.get(grade, 3.0)
            else:
                grade = "B"
                gp = 3.0

            if detected_cr is not None:
                cr = detected_cr
            else:
                cr = (
                    1
                    if ("Lab" in title or c["code"].startswith("CL") or c["code"].startswith("EL") or c["code"].startswith("SL"))
                    else 3
                )

            matched_skills: list[str] = []
            if skill_lookup:
                t_lower = title.lower()
                for kw, s_id in skill_lookup.items():
                    if kw in t_lower and s_id not in matched_skills:
                        matched_skills.append(s_id)

            all_courses.append({
                "course_code": c["code"],
                "course_title": title,
                "grade": grade,
                "grade_points": gp,
                "semester": sem_num,
                "credit_hours": cr,
                "skill_ids": matched_skills,
            })

    if not all_courses:
        return None

    final_cgpa = all_cgpas[-1] if all_cgpas else None
    if final_cgpa is None and all_courses:
        tot_pts = sum(c["grade_points"] * c["credit_hours"] for c in all_courses)
        tot_cr = sum(c["credit_hours"] for c in all_courses)
        if tot_cr > 0:
            final_cgpa = round(tot_pts / tot_cr, 2)

    return {
        "completed_courses": all_courses,
        "cgpa": final_cgpa,
        "needs_confirmation": True,
        "extracted_source": "rapidocr_layout_columns",
    }


def extract_image_text(content: bytes) -> str:
    """Extract plain text from image bytes as a fallback for text-based pipelines."""
    try:
        from rapidocr_onnxruntime import RapidOCR

        engine = RapidOCR(text_score=0.2)
        result, _ = engine(content)
        if result:
            boxes = []
            for item in result:
                b, text, score = item
                if not text or not str(text).strip():
                    continue
                x_min = min(pt[0] for pt in b)
                x_max = max(pt[0] for pt in b)
                y_min = min(pt[1] for pt in b)
                boxes.append({"text": str(text).strip(), "x": x_min, "x_max": x_max, "y": y_min})

            if boxes:
                max_x = max(b["x_max"] for b in boxes)
                mid_x = max_x / 2.0
                left_boxes = [b for b in boxes if b["x"] < mid_x]
                right_boxes = [b for b in boxes if b["x"] >= mid_x]
                has_two_columns = len(left_boxes) > 10 and len(right_boxes) > 10

                columns = [left_boxes, right_boxes] if has_two_columns else [boxes]
                all_lines = []
                for col in columns:
                    col.sort(key=lambda b: (b["y"], b["x"]))
                    curr_row: list[dict[str, Any]] = []
                    curr_y = -999.0
                    for b in col:
                        if curr_row and abs(b["y"] - curr_y) > 18:
                            curr_row.sort(key=lambda item: item["x"])
                            all_lines.append(" ".join(item["text"] for item in curr_row))
                            curr_row = [b]
                            curr_y = b["y"]
                        else:
                            curr_row.append(b)
                            if len(curr_row) == 1:
                                curr_y = b["y"]
                    if curr_row:
                        curr_row.sort(key=lambda item: item["x"])
                        all_lines.append(" ".join(item["text"] for item in curr_row))

                return "\n".join(all_lines)
    except Exception:
        pass

    if pytesseract is not None:
        try:
            from PIL import Image

            img = Image.open(io.BytesIO(content))
            return pytesseract.image_to_string(img)
        except Exception:
            pass
    return ""


def extract_file_text(content: bytes, filename: str = "", mime: str = "") -> str:
    """Extract text from either a PDF document or an image file."""
    is_pdf = content.startswith(b"%PDF-") or filename.lower().endswith(".pdf") or "pdf" in mime.lower()
    if is_pdf:
        pdf_text = extract_pdf_text(content)
        if pdf_text.strip():
            return pdf_text

    return extract_image_text(content)


def extract_pdf_text(content: bytes) -> str:
    pages = []
    try:
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                text = page.extract_text() or ""
                if not text.strip():
                    try:
                        page_img = page.to_image(resolution=160).original
                        buf = io.BytesIO()
                        page_img.save(buf, format="PNG")
                        text = extract_image_text(buf.getvalue())
                    except Exception:
                        pass
                if text.strip():
                    pages.append(text.strip())
    except Exception:
        pass
    return "\n\n".join(pages)


async def parse_transcript(db: Any, user_id: str, file_id: str) -> dict[str, Any]:
    from bson import ObjectId
    from motor.motor_asyncio import AsyncIOMotorGridFSBucket

    file_record = await db["fs.files"].find_one({"_id": ObjectId(file_id), "metadata.owner_id": user_id})
    if file_record is None:
        raise ValueError("Transcript file does not exist for this user.")
    stream = await AsyncIOMotorGridFSBucket(db).open_download_stream(ObjectId(file_id))
    content: bytes = await stream.read()
    filename = file_record.get("filename", "")
    metadata = file_record.get("metadata") or {}
    mime = metadata.get("mime") or file_record.get("mime", "")

    # Build skill lookup
    skill_docs = await db["skills"].find({"is_active": True}).to_list(1000)
    skill_lookup: dict[str, str] = {}
    for s in skill_docs:
        s_id = str(s["_id"])
        name_k = s.get("name", "").lower()
        slug_k = s.get("slug", "").lower().replace("-", " ")
        if name_k:
            skill_lookup[name_k] = s_id
        if slug_k:
            skill_lookup[slug_k] = s_id
        if "python" in slug_k or "programming" in slug_k:
            skill_lookup["programming"] = s_id
        if "data-structures" in s.get("slug", "") or "oop" in s.get("slug", ""):
            skill_lookup["data structure"] = s_id
            skill_lookup["object oriented"] = s_id
        if "database" in s.get("slug", "") or "sql" in s.get("slug", ""):
            skill_lookup["database"] = s_id
        if "linear-algebra" in s.get("slug", "") or "statistics" in s.get("slug", ""):
            skill_lookup["linear algebra"] = s_id
            skill_lookup["calculus"] = s_id
        if "networking" in s.get("slug", ""):
            skill_lookup["network"] = s_id
        if "cybersecurity" in s.get("slug", ""):
            skill_lookup["security"] = s_id

    # If image, try high-precision column bounding box parsing first
    is_image = (
        not content.startswith(b"%PDF-")
        and not filename.lower().endswith(".pdf")
        and "pdf" not in mime.lower()
    )
    if is_image:
        layout_res = await __import__("asyncio").to_thread(parse_image_boxes, content, skill_lookup)
        if layout_res and layout_res.get("completed_courses"):
            return layout_res

    # PDF or text extraction
    text = await __import__("asyncio").to_thread(extract_file_text, content, filename, mime)
    if not text.strip():
        raise ValueError("No readable transcript text found in document or image.")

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
        result = _fallback_parse(text, skill_lookup)

    # Enrich courses with skill_ids if missing
    for c in result.get("completed_courses", []):
        if not c.get("skill_ids"):
            t_lower = c.get("course_title", "").lower()
            matched = []
            for kw, s_id in skill_lookup.items():
                if kw in t_lower and s_id not in matched:
                    matched.append(s_id)
            c["skill_ids"] = matched

    return result


def _fallback_parse(text: str, skill_lookup: dict[str, str] | None = None) -> dict[str, Any]:
    lines = [line.strip() for line in text.split("\n") if line.strip()]
    courses: list[dict[str, Any]] = []
    seen_codes = set()
    term_map = _build_term_semester_map(lines)
    semester = 1

    for i, line in enumerate(lines):
        semester = _parse_semester_from_text(line, term_map, semester)

        m_code = re.search(r"\b([A-Z]{2,4})[- ]?([0-9ilIoOqQ]{3,4})\b", line)
        if not m_code:
            continue

        code = clean_code(m_code.group(0))
        if not code or code in seen_codes:
            continue
        seen_codes.add(code)

        line_after = line[m_code.end():]
        m_grade = re.search(r"\b(A\+|A-|A|B\+|B-|B|C\+|C-|C|D\+|D|F)\b", line_after)
        m_pts = re.search(r"\b([0-4](?:\.\d{1,2})?)\b", line_after)

        grade = "B"
        gp = 3.0
        if m_pts and float(m_pts.group(1)) in EXACT_POINTS_GRADE:
            gp = float(m_pts.group(1))
            grade = EXACT_POINTS_GRADE[gp]
        elif m_grade:
            grade = m_grade.group(1)
            gp = GRADE_POINTS.get(grade, 3.0)

        extra_title = ""
        if i + 1 < len(lines):
            next_line = lines[i + 1]
            if not re.search(r"\b[A-Z]{2,4}[- ]?[0-9]{3,4}\b", next_line):
                clean_next = re.sub(
                    r"\bBCS-[0-9][A-Za-z0-9]*\b|\bCore\b|\bElective\b|\b[A-F][+-]?\b|\b[0-4]\.\d{1,2}\b",
                    "",
                    next_line,
                ).strip()
                if clean_next and len(clean_next) < 40 and not any(k in clean_next.lower() for k in ["semester", "credit", "gpa", "cgpa"]):
                    extra_title = " " + clean_next

        title = line_after
        title = (title + extra_title)
        title = clean_title(title, code)
        if not title:
            title = f"Course {code}"

        cr = 1 if ("Lab" in title or code.startswith("CL") or code.startswith("EL") or code.startswith("SL")) else 3

        matched_skills = []
        if skill_lookup:
            t_lower = title.lower()
            for kw, s_id in skill_lookup.items():
                if kw in t_lower and s_id not in matched_skills:
                    matched_skills.append(s_id)

        courses.append(
            {
                "course_code": code,
                "course_title": title,
                "grade": grade,
                "grade_points": gp,
                "semester": semester,
                "credit_hours": cr,
                "skill_ids": matched_skills,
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
        "fallback": "local_transcript_parser",
    }
