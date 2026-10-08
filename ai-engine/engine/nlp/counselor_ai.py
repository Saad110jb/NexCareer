from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any

import numpy as np

logger = logging.getLogger("nexcareer.ai.counselor")

_lora_model = None
_lora_tokenizer = None
_lora_attempted = False
_sbert_model = None
_sbert_attempted = False

# Path to local LoRA weights in server-ai
LORA_PATH = Path("d:/NexCareer/server-ai/venv/Lora")


def get_sbert():
    global _sbert_model, _sbert_attempted
    if _sbert_attempted:
        return _sbert_model
    _sbert_attempted = True
    try:
        from sentence_transformers import SentenceTransformer

        _sbert_model = SentenceTransformer("all-MiniLM-L6-v2")
        logger.info("sbert_model_loaded_for_counselor")
    except Exception as exc:
        logger.warning("sbert_load_failed_for_counselor: %s", exc)
    return _sbert_model


def get_qwen_lora():
    global _lora_model, _lora_tokenizer, _lora_attempted
    if _lora_attempted:
        return _lora_model, _lora_tokenizer
    _lora_attempted = True
    if not LORA_PATH.exists():
        logger.warning("lora_path_not_found: %s", LORA_PATH)
        return None, None
    try:
        import torch
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer

        torch.set_num_threads(max(1, (os.cpu_count() or 4) // 2))
        logger.info("loading_qwen_lora_tokenizer_from %s", LORA_PATH)
        tokenizer = AutoTokenizer.from_pretrained(str(LORA_PATH))
        base_model_name = "Qwen/Qwen2.5-1.5B-Instruct"
        logger.info("loading_qwen_base_model: %s", base_model_name)
        base = AutoModelForCausalLM.from_pretrained(
            base_model_name,
            torch_dtype=torch.float32,
            low_cpu_mem_usage=True,
        )
        model = PeftModel.from_pretrained(base, str(LORA_PATH))
        model.eval()
        _lora_model = model
        _lora_tokenizer = tokenizer
        logger.info("qwen_lora_model_loaded_successfully")
        return _lora_model, _lora_tokenizer
    except Exception as exc:
        logger.warning("qwen_lora_load_failed: %s", exc)
        return None, None


def generate_counselor_briefing(
    student_id: str,
    name: str,
    cgpa: float,
    semester: int,
    department: str,
    career_goal: str,
    coverage_pct: float,
    skill_gaps: list[str],
    enrolled_electives: list[str],
) -> dict[str, Any]:
    """Generates a 3-bullet pre-meeting counselor briefing using Qwen LoRA or fast deterministic synthesis."""
    model, tokenizer = get_qwen_lora()
    ai_generated = False
    notes_text = ""

    if model is not None and tokenizer is not None:
        try:
            import torch

            prompt = (
                f"Student: {name} (Semester {semester}, CGPA {cgpa:.2f}, {department}). "
                f"Target Career: {career_goal}. "
                f"Market Skill Gap Coverage: {coverage_pct:.0f}%. "
                f"Critical missing skills: {', '.join(skill_gaps[:5]) if skill_gaps else 'None flagged'}. "
                f"Enrolled electives: {', '.join(enrolled_electives) if enrolled_electives else 'None'}. "
                f"Provide 3 concise, high-impact bullet points for an academic counselor before meeting this student: "
                f"1. Academic & graduation risk assessment. "
                f"2. Core skill bottlenecks for {career_goal}. "
                f"3. Strategic elective and remediation recommendation."
            )
            messages = [
                {"role": "system", "content": "You are NexCareer AI Counselor Copilot, providing concise, actionable pre-meeting briefings for academic advisors."},
                {"role": "user", "content": prompt},
            ]
            text = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
            inputs = tokenizer(text, return_tensors="pt")
            with torch.no_grad():
                outputs = model.generate(**inputs, max_new_tokens=140, do_sample=False)
            reply = tokenizer.decode(outputs[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True).strip()
            if reply and len(reply) > 20:
                notes_text = reply
                ai_generated = True
        except Exception as exc:
            logger.warning("qwen_lora_inference_error: %s", exc)

    if not ai_generated:
        # High-precision deterministic briefing
        risk_level = "CRITICAL" if cgpa < 2.2 and semester >= 7 else "MODERATE" if cgpa < 2.8 or coverage_pct < 30 else "LOW"
        clean_gaps = [g for g in skill_gaps if not (len(g) == 24 and all(c in '0123456789abcdefABCDEF' for c in g))]
        gap_summary = ", ".join(clean_gaps[:4]) if clean_gaps else ", ".join(skill_gaps[:4]) if skill_gaps else "fundamental domain skills"
        elective_summary = enrolled_electives[0] if enrolled_electives else "unselected electives"

        point_1 = (
            f"**Academic & Graduation State [{risk_level} RISK]**: "
            f"Student is in Semester {semester} with CGPA {cgpa:.2f}. "
            f"Skill coverage for '{career_goal}' is currently {coverage_pct:.0f}%, indicating a substantial readiness gap before graduation."
        )
        point_2 = (
            f"**Core Skill Bottlenecks**: "
            f"Primary missing competencies are {gap_summary}. "
            f"Student requires verifiable portfolio projects or standardized skill assessments in these areas."
        )
        point_3 = (
            f"**Strategic Recommendation**: "
            f"Prioritize alignment with {elective_summary}. Recommend enrolling in targeted CS electives and scheduling a follow-up check after midterms."
        )
        bullets = [point_1, point_2, point_3]
    else:
        bullets = [line.strip() for line in notes_text.split("\n") if line.strip() and not line.strip().startswith("```")]
        if len(bullets) > 3:
            bullets = bullets[:3]

    return {
        "status": "success",
        "source": "Qwen2.5-1.5B-LoRA" if ai_generated else "NexCareer-Heuristics",
        "model": "Qwen/Qwen2.5-1.5B-Instruct + LoRA" if ai_generated else "Deterministic-Advisor-v2",
        "student_id": student_id,
        "briefing_bullets": bullets,
        "generated_at": str(np.datetime64("now")),
    }


def generate_action_plan(
    career_goal: str,
    skill_gaps: list[str],
    semester: int,
) -> dict[str, Any]:
    """Generates structured, high-priority action items for a student."""
    action_items = []
    top_gaps = skill_gaps[:3] if skill_gaps else ["Technical Fundamentals", "Database Design", "Git Version Control"]

    for idx, gap in enumerate(top_gaps, 1):
        action_items.append({
            "id": f"act-{idx}",
            "task": f"Complete hands-on assessment & review material for {gap.replace('_', ' ').title()}",
            "priority": "high" if idx == 1 else "medium",
            "due_days": 7 * idx,
        })

    action_items.append({
        "id": f"act-{len(action_items)+1}",
        "task": f"Align next semester elective choices with {career_goal} learning path",
        "priority": "high" if semester >= 6 else "medium",
        "due_days": 14,
    })

    return {
        "status": "success",
        "career_goal": career_goal,
        "action_items": action_items,
    }


def compute_sbert_alignment(
    career_goal: str,
    enrolled_courses: list[dict[str, Any]],
    missing_skills: list[str],
) -> list[dict[str, Any]]:
    """Calculates cosine similarity between enrolled course syllabi and missing skills using SBERT."""
    sbert = get_sbert()
    results = []
    query_text = f"{career_goal} {' '.join(missing_skills)}"

    query_emb = None
    if sbert is not None:
        try:
            query_emb = sbert.encode(query_text, normalize_embeddings=True)
        except Exception as exc:
            logger.warning("sbert_query_encode_failed: %s", exc)

    for course in enrolled_courses:
        title = course.get("title", "")
        code = course.get("code", "")
        desc = course.get("description", "")
        course_text = f"{code} {title}. {desc}"

        if sbert is not None and query_emb is not None:
            try:
                c_emb = sbert.encode(course_text, normalize_embeddings=True)
                sim = float(np.dot(query_emb, c_emb))
                score = round(max(0.0, min(1.0, sim)), 2)
            except Exception:
                score = 0.5
        else:
            # Token match fallback
            tokens = set(query_text.lower().split())
            c_tokens = set(course_text.lower().split())
            intersection = tokens.intersection(c_tokens)
            score = round(len(intersection) / max(1, len(tokens)), 2)

        results.append({
            "course_id": course.get("course_id", ""),
            "course_code": code,
            "title": title,
            "alignment_score": score,
            "is_aligned": score >= 0.35,
        })

    return results
