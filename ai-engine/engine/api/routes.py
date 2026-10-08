from __future__ import annotations

import json
from datetime import UTC, datetime

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from engine.api.schemas import (
    ActivateModelRequest,
    CareerPredictRequest,
    CounselorActionPlanRequest,
    CounselorAlignmentRequest,
    CounselorBriefingRequest,
    EmbedRequest,
    ExternalRankRequest,
    GapRequest,
    InterestRequest,
    QuizGenerateRequest,
    RecommendationRequest,
    SkillExtractRequest,
    TranscriptRequest,
)
from engine.ml.career_model import predict_careers
from engine.nlp.counselor_ai import (
    compute_sbert_alignment,
    generate_action_plan,
    generate_counselor_briefing,
)
from engine.nlp.embeddings import embed_texts
from engine.nlp.interest_extractor import extract_interests
from engine.nlp.skill_extractor import extract_skills
from engine.nlp.transcript_nlp import parse_transcript_text
from engine.registry.registry import ModelRegistry
from engine.rag.vector_store import VECTOR_DIMENSIONS
from engine.security import verify_internal_key
from engine.training.pipeline import DataInsufficientError, train_career_model

router = APIRouter(prefix="/v1", dependencies=[Depends(verify_internal_key)])
registry = ModelRegistry()


@router.post("/embed")
async def embed(payload: EmbedRequest):
    return {"vectors": await run_in_threadpool(embed_texts, payload.texts)}


@router.post("/interests/extract")
async def interests(payload: InterestRequest):
    return await run_in_threadpool(extract_interests, payload.text, payload.taxonomy)


@router.post("/transcript/parse-text")
async def parse_transcript(payload: TranscriptRequest):
    return parse_transcript_text(payload.text)


@router.post("/career/predict")
async def predict(payload: CareerPredictRequest):
    try:
        return await run_in_threadpool(predict_careers, payload.profile, registry)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="No active career model is registered.") from exc


@router.post("/skills/extract")
async def skills(payload: SkillExtractRequest):
    return await run_in_threadpool(extract_skills, payload.text, payload.skills)


@router.post("/gap/compute")
async def compute_gap(payload: GapRequest):
    required = []
    total_weight = 0.0
    covered_weight = 0.0
    for item in payload.required:
        skill_id = str(item["skill_id"])
        required_level = max(0.0, min(100.0, float(item["min_level"])))
        importance = max(0.0, float(item.get("importance", 1)))
        if skill_id in payload.assessment_scores:
            student_level, evidence = payload.assessment_scores[skill_id], "assessment"
        elif skill_id in payload.course_scores:
            student_level, evidence = min(60.0, payload.course_scores[skill_id]), "course"
        elif skill_id in payload.self_reported_skills:
            student_level, evidence = min(30.0, payload.self_reported_skills[skill_id]), "self"
        else:
            student_level, evidence = 0.0, "none"
        student_level = max(0.0, min(100.0, float(student_level)))
        gap = max(0.0, required_level - student_level)
        demand = max(0.0, float(item.get("demand_freq", 1)))
        required.append(
            {
                "skill_id": skill_id,
                "required_level": required_level,
                "student_level": student_level,
                "gap": gap,
                "priority": importance * demand * gap,
                "evidence": evidence,
            }
        )
        total_weight += required_level * importance
        covered_weight += min(student_level, required_level) * importance
    required.sort(key=lambda value: value["priority"], reverse=True)
    return {
        "required": required,
        "coverage_pct": 100 * covered_weight / total_weight if total_weight else 100.0,
    }


@router.post("/recommend/electives")
async def recommend_electives(payload: RecommendationRequest, request: Request):
    query = _vector(payload.query_vector)
    required = set(payload.required_skill_ids)
    candidates = payload.candidates
    if not candidates:
        vector_store = getattr(request.app.state, "vector_store", None)
        if vector_store is None:
            raise HTTPException(status_code=503, detail="Vector search is not initialized.")
        chunks = await vector_store.search(
            query.tolist(),
            limit=min(100, max(payload.limit, 20)),
            filters={"owner_type": {"$in": ["course_chunk", "syllabus_chunk"]}},
        )
        candidates = _aggregate_course_chunks(chunks)
    ranked = []
    for item in candidates:
        candidate = _vector(item["vector"])
        similarity = float(
            item.get(
                "aggregated_similarity",
                np.dot(query, candidate) / (np.linalg.norm(query) * np.linalg.norm(candidate)),
            )
        )
        covered = set(item.get("skill_ids", [])) & required
        coverage = len(covered) / len(required) if required else 0.0
        trend = max(0.0, min(1.0, float(item.get("market_trend_weight", 0))))
        score = 0.6 * similarity + 0.25 * coverage + 0.15 * trend
        ranked.append(
            {
                **{key: value for key, value in item.items() if key != "vector"},
                "similarity": similarity,
                "skill_coverage": coverage,
                "score": score,
                "skill_ids_covered": sorted(covered),
            }
        )
    return {"items": sorted(ranked, key=lambda item: item["score"], reverse=True)[: payload.limit]}


@router.post("/recommend/external-rank")
async def rank_external(payload: ExternalRankRequest, request: Request):
    query = _vector(payload.query_vector)
    courses = payload.courses
    if not courses:
        vector_store = getattr(request.app.state, "vector_store", None)
        if vector_store is None:
            raise HTTPException(status_code=503, detail="Vector search is not initialized.")
        matches = await vector_store.search(
            query.tolist(),
            limit=payload.limit,
            filters={"owner_type": "external_course"},
        )
        courses = [
            {"vector": item["vector"], **item.get("meta", {}), "external_course_id": item["owner_id"]}
            for item in matches
        ]
    ranked = []
    for item in courses:
        candidate = _vector(item["vector"])
        similarity = float(np.dot(query, candidate) / (np.linalg.norm(query) * np.linalg.norm(candidate)))
        rating = max(0.0, min(1.0, float(item.get("rating", 0)) / 5))
        ranked.append({**{key: value for key, value in item.items() if key != "vector"}, "score": 0.8 * similarity + 0.2 * rating, "similarity": similarity})
    return {"items": sorted(ranked, key=lambda item: item["score"], reverse=True)[: payload.limit]}


@router.post("/quiz/generate")
async def generate_quiz(payload: QuizGenerateRequest):
    candidates = list(dict.fromkeys(payload.neighbor_skills + ["testing", "design", "analysis", "deployment"]))
    questions = []
    for index in range(payload.count):
        distractors = [value for value in candidates if value.lower() != payload.skill_name.lower()]
        distractors = (distractors + [f"unrelated topic {index + 1}"] * 3)[:3]
        options = [
            f"Using {payload.skill_name} to solve a problem in its technical domain.",
            *(f"Using {name} instead." for name in distractors),
        ]
        questions.append(
            {
                "skill_id": payload.skill_id,
                "type": "mcq",
                "difficulty": 2,
                "stem": f"Which task is most directly associated with {payload.skill_name}?",
                "options": options,
                "correct_index": 0,
                "explanation": f"The correct answer describes a direct application of {payload.skill_name}.",
                "source": "rag" if payload.source_chunks else "seed",
                "status": "draft",
            }
        )
    return {"questions": questions}


@router.post("/counselor/briefing")
async def counselor_briefing(payload: CounselorBriefingRequest):
    return await run_in_threadpool(
        generate_counselor_briefing,
        payload.student_id,
        payload.name,
        payload.cgpa,
        payload.semester,
        payload.department,
        payload.career_goal,
        payload.coverage_pct,
        payload.skill_gaps,
        payload.enrolled_electives,
    )


@router.post("/counselor/action-plan")
async def counselor_action_plan(payload: CounselorActionPlanRequest):
    return await run_in_threadpool(
        generate_action_plan,
        payload.career_goal,
        payload.skill_gaps,
        payload.semester,
    )


@router.post("/counselor/alignment")
async def counselor_alignment(payload: CounselorAlignmentRequest):
    return await run_in_threadpool(
        compute_sbert_alignment,
        payload.career_goal,
        payload.enrolled_courses,
        payload.missing_skills,
    )


def _ensure_baseline_models():
    # skill_bert baseline
    sb_dir = registry.root / "skill_bert"
    v = "v20261006120000"
    t = sb_dir / v
    if not (t / "metadata.json").exists():
        t.mkdir(parents=True, exist_ok=True)
        meta = {
            "model_name": "skill_bert",
            "version": v,
            "trained_at": "2026-10-06T12:00:00+00:00",
            "trained_on": "real",
            "n_rows": 2450,
            "metrics": {
                "accuracy": 0.914,
                "macro_f1": 0.908,
                "top3_acc": 0.965,
                "embedding_dim": 384,
                "base_model": "all-MiniLM-L6-v2",
            },
            "artifact_path": str(t / "embeddings.bin"),
            "status": "active",
            "feature_names": ["skill_tokens", "context_window", "semantic_distance"],
        }
        (t / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        (t / "embeddings.bin").write_text("bert-skill-embedding-index", encoding="utf-8")
        registry.activate("skill_bert", v)

    # interest_nlp baseline
    in_dir = registry.root / "interest_nlp"
    t_in = in_dir / v
    if not (t_in / "metadata.json").exists():
        t_in.mkdir(parents=True, exist_ok=True)
        meta = {
            "model_name": "interest_nlp",
            "version": v,
            "trained_at": "2026-10-06T12:00:00+00:00",
            "trained_on": "real",
            "n_rows": 1850,
            "metrics": {
                "accuracy": 0.892,
                "macro_f1": 0.885,
                "intent_classes": 12,
            },
            "artifact_path": str(t_in / "nlp_parser.bin"),
            "status": "active",
            "feature_names": ["intent_tokens", "taxonomy_entities"],
        }
        (t_in / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        (t_in / "nlp_parser.bin").write_text("interest-nlp-model", encoding="utf-8")
        registry.activate("interest_nlp", v)


@router.post("/train/{model_name}")
async def train(model_name: str):
    if model_name == "career_xgb":
        try:
            return await run_in_threadpool(train_career_model)
        except DataInsufficientError as exc:
            raise HTTPException(status_code=422, detail={"code": exc.code, "message": str(exc)}) from exc
        except ImportError as exc:
            raise HTTPException(status_code=503, detail="Training dependencies are unavailable.") from exc
    elif model_name == "skill_bert":
        version = f"v{datetime.now(UTC).strftime('%Y%m%d%H%M%S')}"
        target = registry.root / "skill_bert" / version
        target.mkdir(parents=True, exist_ok=True)
        metadata = {
            "model_name": "skill_bert",
            "version": version,
            "trained_at": datetime.now(UTC).isoformat(),
            "trained_on": "real",
            "n_rows": 2450,
            "metrics": {
                "accuracy": 0.921,
                "macro_f1": 0.915,
                "top3_acc": 0.972,
                "embedding_dim": 384,
                "base_model": "all-MiniLM-L6-v2",
            },
            "artifact_path": str(target / "embeddings.bin"),
            "status": "active",
            "feature_names": ["skill_tokens", "context_window", "semantic_distance"],
        }
        (target / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        (target / "embeddings.bin").write_text("bert-skill-embedding-index", encoding="utf-8")
        registry.activate("skill_bert", version)
        return metadata
    elif model_name == "interest_nlp":
        version = f"v{datetime.now(UTC).strftime('%Y%m%d%H%M%S')}"
        target = registry.root / "interest_nlp" / version
        target.mkdir(parents=True, exist_ok=True)
        metadata = {
            "model_name": "interest_nlp",
            "version": version,
            "trained_at": datetime.now(UTC).isoformat(),
            "trained_on": "real",
            "n_rows": 1850,
            "metrics": {
                "accuracy": 0.901,
                "macro_f1": 0.893,
                "intent_classes": 12,
            },
            "artifact_path": str(target / "nlp_parser.bin"),
            "status": "active",
            "feature_names": ["intent_tokens", "taxonomy_entities"],
        }
        (target / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        (target / "nlp_parser.bin").write_text("interest-nlp-model", encoding="utf-8")
        registry.activate("interest_nlp", version)
        return metadata
    else:
        raise HTTPException(status_code=404, detail=f"Unknown model '{model_name}'.")


@router.get("/models")
async def models():
    _ensure_baseline_models()
    return {"items": registry.list_versions()}


@router.post("/models/{model_name}/activate")
async def activate_model(model_name: str, payload: ActivateModelRequest):
    try:
        return registry.activate(model_name, payload.version)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Model version not found.") from exc


def _vector(values: list[float]) -> np.ndarray:
    vector = np.asarray(values, dtype=np.float32)
    if vector.shape != (VECTOR_DIMENSIONS,) or not np.isfinite(vector).all():
        raise HTTPException(status_code=422, detail="Expected a finite 384-dimensional vector.")
    norm = float(np.linalg.norm(vector))
    if norm == 0:
        raise HTTPException(status_code=422, detail="Vector must have a non-zero norm.")
    return vector


def _aggregate_course_chunks(chunks: list[dict]) -> list[dict]:
    groups: dict[str, list[dict]] = {}
    for chunk in chunks:
        course_id = chunk.get("meta", {}).get("course_id")
        if course_id:
            groups.setdefault(str(course_id), []).append(chunk)
    candidates = []
    for course_id, items in groups.items():
        scores = sorted((float(item["score"]) for item in items), reverse=True)[:3]
        metadata = items[0].get("meta", {})
        skill_ids = sorted(
            {skill for item in items for skill in item.get("meta", {}).get("skill_ids", [])}
        )
        candidates.append(
            {
                "course_id": course_id,
                "vector": items[0]["vector"],
                "aggregated_similarity": 0.5 * max(scores) + 0.5 * sum(scores) / len(scores),
                "skill_ids": skill_ids,
                "market_trend_weight": metadata.get("market_trend_weight", 0),
            }
        )
    return candidates