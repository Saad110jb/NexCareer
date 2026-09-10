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
BASE_DIR = os.path.dirname(__file__)

# Helper path selector: check models/ first, then fallback to venv/
def get_artifact_path(*subpaths):
    models_path = os.path.join(BASE_DIR, "models", *subpaths)
    if os.path.exists(models_path):
        return models_path
    return os.path.join(BASE_DIR, "venv", *subpaths)

MODEL_FILE = get_artifact_path("nexcareer_cs_xgb_pipeline.joblib")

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
        print(f" Successfully loaded XGBoost pipeline from {MODEL_FILE} with {len(feature_columns)} features and classes: {list(getattr(label_encoder, 'classes_', []))}")
    except Exception as e:
        print(f" Error loading XGBoost model pipeline: {e}")
else:
    print(f" Warning: Model file not found at {MODEL_FILE}")

# Initialize Custom Fine-Tuned SBERT Model
CUSTOM_SBERT_PATH = get_artifact_path()

if os.path.exists(os.path.join(CUSTOM_SBERT_PATH, "model.safetensors")):
    print(f"Loading custom fine-tuned SBERT model weights from {CUSTOM_SBERT_PATH}...")
    sbert_model = SentenceTransformer(CUSTOM_SBERT_PATH)
    print(" Custom fine-tuned SBERT model loaded successfully!")
else:
    print("Loading fallback pre-trained SBERT model (all-MiniLM-L6-v2)...")
    sbert_model = SentenceTransformer('all-MiniLM-L6-v2')
    print(" Fallback SBERT model loaded successfully.")

# Initialize LoRA Fine-Tuned Chat Model (Qwen2.5 + LoRA)
LORA_PATH = get_artifact_path("Lora")
lora_model = None
lora_tokenizer = None

if os.path.exists(LORA_PATH):
    try:
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer
        import torch
        torch.set_num_threads(os.cpu_count() or 4)

        print(f"Loading Qwen2.5-1.5B base model & LoRA adapter weights from {LORA_PATH}...")
        base_model_name = "Qwen/Qwen2.5-1.5B-Instruct"
        lora_tokenizer = AutoTokenizer.from_pretrained(LORA_PATH)
        
        base_model = AutoModelForCausalLM.from_pretrained(
            base_model_name,
            torch_dtype=torch.float16,
            low_cpu_mem_usage=True
        )
        lora_model = PeftModel.from_pretrained(base_model, LORA_PATH)
        if torch.cuda.is_available():
            lora_model = lora_model.cuda()
        print(" Custom LoRA Chat Model loaded successfully!")
    except Exception as e:
        print(f" Warning: Could not load LoRA model (using rule-based response): {e}")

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

class ChatRequest(BaseModel):
    message: str
    careerGoal: Optional[str] = "AI & ML Engineer"
    skillGaps: Optional[List[str]] = []

@app.post("/api/chat")
def chat_guide(req: ChatRequest):
    """
    Inference endpoint for NexAI Guide Career Mentor Chat using LoRA fine-tuned model
    """
    if lora_model is not None and lora_tokenizer is not None:
        try:
            import torch
            system_prompt = f"You are NexAI, an expert AI Career Mentor for computer science students pursuing {req.careerGoal}. Provide actionable, clear guidance in 2-3 sentences."
            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": req.message}
            ]
            prompt_text = lora_tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
            inputs = lora_tokenizer(prompt_text, return_tensors="pt")
            if torch.cuda.is_available():
                inputs = {k: v.cuda() for k, v in inputs.items()}

            print(f"[LoRA Chat] Generating reply for prompt: '{req.message}'...")
            with torch.no_grad():
                outputs = lora_model.generate(
                    **inputs,
                    max_new_tokens=45,
                    do_sample=False
                )

            response_text = lora_tokenizer.decode(outputs[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True)
            print(f"[LoRA Chat] Generated reply successfully: '{response_text.strip()}'")
            if response_text.strip():
                return {"status": "success", "reply": response_text.strip(), "source": "LoRA-Model"}
        except Exception as e:
            print(f"LoRA generation error: {e}")

    # Comprehensive intent matching fallback
    goal = req.careerGoal or "Data Scientist"
    msg = req.message.lower()

    if any(k in msg for k in ["hi", "hello", "hey", "greetings"]):
        reply = f"Hello! I am NexAI, your career guide. How can I help you on your path to becoming a {goal} today?"
    elif any(k in msg for k in ["subject", "study", "course", "elective", "curriculum"]):
        reply = f"To excel as a {goal}, you should focus on studying these essential subjects:\n1. **Applied Machine Learning & Data Mining**\n2. **Database Management & Distributed Systems (SQL & NoSQL)**\n3. **Probability, Statistics & Linear Algebra**\n4. **Deep Learning & Natural Language Processing**\n5. **Cloud Computing & MLOps**"
    elif any(k in msg for k in ["project", "portfolio", "idea"]):
        reply = f"Here are 3 high-impact project ideas for {goal}:\n1. **Customer Churn Predictor**: Train XGBoost on telecom data, evaluate with ROC-AUC, and build a Streamlit dashboard.\n2. **Sentiment Analysis Pipeline**: Scrape reviews, fine-tune BERT on HuggingFace, and serve REST endpoints with FastAPI.\n3. **Automated EDA Tool**: Build a Python app generating dataset summaries, outlier reports, and correlation heatmaps."
    elif any(k in msg for k in ["learn", "skill", "path", "roadmap", "start", "guide"]):
        reply = f"Here is the learning roadmap to become a {goal}:\n1. **Programming**: Master Python, Pandas, NumPy.\n2. **Databases**: Practice writing complex SQL queries and JOINs.\n3. **Machine Learning**: Study Scikit-Learn models, model evaluation metrics, and feature engineering.\n4. **MLOps**: Learn Docker containerization and model deployment with FastAPI."
    else:
        reply = f"As an aspiring {goal}, focusing on hands-on project implementations and mastering core technical competencies will give you the highest career impact! Ask me about specific project ideas, subjects to study, or learning roadmaps."

    return {"status": "success", "reply": reply, "source": "Fallback"}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
