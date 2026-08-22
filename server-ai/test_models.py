import os
import joblib
import pandas as pd
import requests
try:
    import pytest
except ImportError:
    pytest = None

# ── 1. Configuration & Paths ──────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "venv", "nexcareer_cs_xgb_pipeline.joblib")
SERVER_URL = "http://127.0.0.1:8000"

# ── 2. Direct Model Unit Tests ────────────────────────────────────────────────

def test_joblib_file_exists():
    """Verify that the trained XGBoost model pipeline file exists."""
    assert os.path.exists(MODEL_PATH), f"Model file not found at {MODEL_PATH}"

def test_load_xgboost_pipeline():
    """Verify that joblib can load the pipeline dictionary and extract required keys."""
    pipeline = joblib.load(MODEL_PATH)
    assert isinstance(pipeline, dict), "Loaded object should be a dictionary"
    assert "model" in pipeline, "Pipeline missing 'model' key"
    assert "scaler" in pipeline, "Pipeline missing 'scaler' key"
    assert "label_encoder" in pipeline, "Pipeline missing 'label_encoder' key"
    assert "feature_columns" in pipeline, "Pipeline missing 'feature_columns' key"
    
    label_encoder = pipeline["label_encoder"]
    classes = getattr(label_encoder, "classes_", [])
    assert len(classes) == 11, f"Expected 11 career classes, found {len(classes)}"
    assert len(pipeline["feature_columns"]) == 87, f"Expected 87 feature columns, found {len(pipeline['feature_columns'])}"

def test_xgboost_direct_inference():
    """Directly perform inference on the loaded XGBoost model using pandas dummy input."""
    pipeline = joblib.load(MODEL_PATH)
    model = pipeline["model"]
    label_encoder = pipeline["label_encoder"]
    feature_cols = pipeline["feature_columns"]

    # Construct single sample input dataframe
    sample_df = pd.DataFrame(0.0, index=[0], columns=feature_cols)
    sample_df.loc[0, 'cgpa'] = 3.8
    sample_df.loc[0, 'semester'] = 7.0
    sample_df.loc[0, 'major_Software Engineering'] = 1.0
    sample_df.loc[0, 'tag_python'] = 1.0
    sample_df.loc[0, 'tag_react'] = 1.0

    # Predict probabilities
    probs = model.predict_proba(sample_df)[0]
    classes = label_encoder.classes_

    assert len(probs) == len(classes), "Probabilities length must match class count"
    assert abs(sum(probs) - 1.0) < 1e-3, "Probabilities must sum to ~1.0"
    
    top_class_idx = probs.argmax()
    predicted_role = classes[top_class_idx]
    assert isinstance(predicted_role, str) and len(predicted_role) > 0

# ── 3. FastAPI Service Integration Tests ──────────────────────────────────────

def test_fastapi_health_check():
    """Test health check endpoint of the running FastAPI server."""
    try:
        response = requests.get(f"{SERVER_URL}/", timeout=3)
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "online"
        assert data.get("xgb_model_loaded") is True
        assert len(data.get("classes", [])) == 11
    except requests.exceptions.ConnectionError:
        pytest.skip("FastAPI server is not running on 127.0.0.1:8000. Start it via `python main.py` to run API tests.")

def test_fastapi_predict_career():
    """Test API endpoint POST /api/predict-career for XGBoost inference and display results."""
    payload = {
        "cgpa": 3.75,
        "semester": 6,
        "major": "Computer Science",
        "interests": ["machine learning", "deep learning", "python", "pytorch"],
        "careerGoals": ["AI & ML Engineer"],
        "verifiedSkills": [{"skillName": "Python", "proficiencyScore": 90}]
    }
    
    try:
        response = requests.post(f"{SERVER_URL}/api/predict-career", json=payload, timeout=5)
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "success"
        predictions = data.get("predictions", [])
        assert len(predictions) == 3, f"Expected 3 top career predictions, got {len(predictions)}"
        
        # Display predictions nicely
        print("\n   --- XGBoost Career Path Predictions ---")
        for pred in predictions:
            print(f"   Rank {pred['rank']}: {pred['path']} | Confidence: {pred['confidenceScore']*100:.1f}% ({pred.get('modelUsed', 'XGBoost')})")
            
        # Check prediction structure
        top_pred = predictions[0]
        assert "rank" in top_pred and top_pred["rank"] == 1
        assert "path" in top_pred
        assert "confidenceScore" in top_pred
        assert top_pred["confidenceScore"] >= 0.0
    except requests.exceptions.ConnectionError:
        if pytest:
            pytest.skip("FastAPI server is not running. Skipping API test.")

def test_fastapi_recommend_electives():
    """Test API endpoint POST /api/recommend-electives for SBERT cosine similarity and display results."""
    payload = {
        "skillGaps": ["Docker", "Kubernetes", "CI/CD"],
        "courses": [
            {
                "courseId": "c-101",
                "courseCode": "CS-412",
                "title": "Cloud Computing & MLOps",
                "description": "Covers containerization with Docker, Kubernetes orchestration, and setting up CI/CD automation pipelines on AWS.",
                "tags": ["cloud", "docker", "devops"]
            },
            {
                "courseId": "c-102",
                "courseCode": "CS-305",
                "title": "Database Systems",
                "description": "Relational algebra, SQL queries, normalization, indexing and transaction management.",
                "tags": ["sql", "database"]
            }
        ]
    }
    
    try:
        response = requests.post(f"{SERVER_URL}/api/recommend-electives", json=payload, timeout=5)
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "success"
        recs = data.get("recommendations", [])
        assert len(recs) == 2, f"Expected 2 course recommendations, got {len(recs)}"
        
        print("\n   --- SBERT Elective Recommendations ---")
        for idx, rec in enumerate(recs, start=1):
            print(f"   Option {idx}: [{rec['courseCode']}] {rec['title']}")
            print(f"            Relevance Score: {rec['relevanceScore']:.4f}")
            print(f"            Reason: {rec['reason']}")
        
        # Verify that Cloud Computing (CS-412) is ranked higher than Database Systems (CS-305) for Docker gaps
        top_course = recs[0]
        assert top_course["courseCode"] == "CS-412"
        assert top_course["relevanceScore"] > recs[1]["relevanceScore"]
        assert "relevanceScore" in top_course
        assert "reason" in top_course
    except requests.exceptions.ConnectionError:
        if pytest:
            pytest.skip("FastAPI server is not running. Skipping API test.")

if __name__ == "__main__":
    print("=== Running Direct Model Tests ===")
    test_joblib_file_exists()
    print("[PASS] test_joblib_file_exists")
    
    test_load_xgboost_pipeline()
    print("[PASS] test_load_xgboost_pipeline")
    
    test_xgboost_direct_inference()
    print("[PASS] test_xgboost_direct_inference")
    
    print("\n=== Running FastAPI Endpoint Tests ===")
    test_fastapi_health_check()
    print("[PASS] test_fastapi_health_check")
    
    test_fastapi_predict_career()
    print("[PASS] test_fastapi_predict_career")
    
    test_fastapi_recommend_electives()
    print("[PASS] test_fastapi_recommend_electives")
    
    print("\n All tests executed successfully!")
