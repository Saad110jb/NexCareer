import os
import joblib
import pandas as pd
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Optional, Any
from sentence_transformers import SentenceTransformer, util
import uvicorn

app = FastAPI(
    title="NexCareer AI Service Engine",
    description="FastAPI service serving trained XGBoost Career Path Prediction & SBERT Elective Recommendations",
    version="1.0.0"
)

# ── 1. Load Trained Artifacts ──────────────────────────────────────────────────
MODEL_FILE = os.path.join(os.path.dirname(__file__), "venv", "nexcareer_cs_xgb_pipeline.joblib")

xgb_model = None
scaler = None
tfidf = None
label_encoder = None
feature_columns = []

if os.path.exists(MODEL_FILE):
    try:
        pipeline_dict = joblib.load(MODEL_FILE)
        xgb_model = pipeline_dict.get("model")
        scaler = pipeline_dict.get("scaler")
        tfidf = pipeline_dict.get("tfidf")
        label_encoder = pipeline_dict.get("label_encoder")
        feature_columns = pipeline_dict.get("feature_columns", [])
        print(f" Successfully loaded XGBoost pipeline with {len(feature_columns)} features and classes: {list(getattr(label_encoder, 'classes_', []))}")
    except Exception as e:
        print(f" Error loading XGBoost model pipeline: {e}")
else:
    print(f" Warning: Model file not found at {MODEL_FILE}")

# Initialize SBERT model (cached locally)
print("Loading SBERT model (all-MiniLM-L6-v2)...")
sbert_model = SentenceTransformer('all-MiniLM-L6-v2')
print(" SBERT model loaded successfully.")

# ── 2. Pydantic Request Models ─────────────────────────────────────────────────
class StudentProfileRequest(BaseModel):
    cgpa: float = 3.5
    semester: int = 6
    major: str = "Computer Science"
    interests: List[str] = []
    careerGoals: List[str] = []
    verifiedSkills: List[Dict[str, Any]] = []

class CourseItem(BaseModel):
    courseId: Optional[str] = None
    courseCode: str
    title: str
    description: str = ""
    tags: List[str] = []

class RecommendationRequest(BaseModel):
    skillGaps: List[str]
    courses: List[CourseItem]

# ── 3. API Endpoints ──────────────────────────────────────────────────────────

@app.get("/")
def health_check():
    return {
        "status": "online",
        "xgb_model_loaded": xgb_model is not None,
        "classes": list(getattr(label_encoder, 'classes_', [])) if label_encoder else [],
        "feature_count": len(feature_columns),
        "sbert_model": "all-MiniLM-L6-v2"
    }

@app.post("/api/predict-career")
def predict_career(req: StudentProfileRequest):
    """
    XGBoost Inference Endpoint for UC-03: Predict Top Career Paths
    """
    if not xgb_model or not label_encoder or not feature_columns:
        raise HTTPException(status_code=500, detail="XGBoost model pipeline is not properly initialized.")

    try:
        # Build single row dataframe initialized to 0
        df_row = pd.DataFrame(0.0, index=[0], columns=feature_columns)

        # Set scalar numerical features
        if 'cgpa' in df_row.columns:
            df_row.loc[0, 'cgpa'] = req.cgpa
        if 'semester' in df_row.columns:
            df_row.loc[0, 'semester'] = float(req.semester)

        # Set Major dummy feature
        major_col = f"major_{req.major.strip()}"
        if major_col in df_row.columns:
            df_row.loc[0, major_col] = 1.0

        # Extract tokens from interests, goals, and verified skills
        tokens = set()
        for item in req.interests + req.careerGoals:
            for word in item.lower().replace('-', ' ').replace('/', ' ').split():
                clean = ''.join(e for e in word if e.isalnum())
                if clean:
                    tokens.add(clean)

        for vs in req.verifiedSkills:
            skill_name = vs.get("skillName", "").lower()
            for word in skill_name.split():
                clean = ''.join(e for e in word if e.isalnum())
                if clean:
                    tokens.add(clean)

        # Set tag features
        for token in tokens:
            tag_col = f"tag_{token}"
            if tag_col in df_row.columns:
                df_row.loc[0, tag_col] = 1.0

        # Scale numerical features if scaler is available
        if scaler and hasattr(scaler, 'transform'):
            try:
                scaled_vals = scaler.transform(df_row[['cgpa', 'semester']])
                df_row.loc[0, 'cgpa'] = scaled_vals[0][0]
                df_row.loc[0, 'semester'] = scaled_vals[0][1]
            except Exception:
                pass

        # Predict probabilities
        probabilities = xgb_model.predict_proba(df_row)[0]
        classes = label_encoder.classes_

        # Rank predictions
        ranked_indices = np.argsort(probabilities)[::-1]
        top_predictions = []

        for rank_idx, idx in enumerate(ranked_indices[:3], start=1):
            top_predictions.append({
                "rank": rank_idx,
                "path": str(classes[idx]),
                "confidenceScore": round(float(probabilities[idx]), 3),
                "modelUsed": "XGBoost Classifier v1.0"
            })

        return {
            "status": "success",
            "predictions": top_predictions
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction error: {str(e)}")

@app.post("/api/recommend-electives")
def recommend_electives(req: RecommendationRequest):
    """
    SBERT Cosine Similarity Recommendation Endpoint for UC-05: Recommend University Electives
    """
    if not req.skillGaps or not req.courses:
        return {"status": "success", "recommendations": []}

    try:
        # Query vector from skill gaps
        query_str = " ".join(req.skillGaps)
        query_emb = sbert_model.encode(query_str, convert_to_tensor=True)

        recommendations = []

        for course in req.courses:
            course_text = f"{course.title}. {course.description} {' '.join(course.tags)}"
            course_emb = sbert_model.encode(course_text, convert_to_tensor=True)

            similarity = util.cos_sim(query_emb, course_emb).item()

            matched_gaps = [gap for gap in req.skillGaps if gap.lower() in course_text.lower()]
            reason_gap = matched_gaps[0] if matched_gaps else req.skillGaps[0]

            recommendations.append({
                "courseId": course.courseId,
                "courseCode": course.courseCode,
                "title": course.title,
                "relevanceScore": round(float(similarity), 3),
                "reason": f"High semantic similarity matching your missing competency in {reason_gap}."
            })

        # Sort by relevance score descending
        recommendations.sort(key=lambda x: x["relevanceScore"], reverse=True)

        return {
            "status": "success",
            "recommendations": recommendations
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Recommendation error: {str(e)}")

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
