# NexCareer Model Cards

---

## 1. Career Path Classifier (XGBoost)

### Model Details
- **Architecture**: `xgboost.XGBClassifier`
- **Objective**: `multi:softprob`
- **Classes**: Software Engineering, Cloud Architecture, Data Science & Analytics, Cybersecurity, AI & Machine Learning, DevOps, Full-Stack Web Development, UI/UX Design, Mobile App Development, Systems & Networking.
- **Input Features**:
  - Academic metrics: CGPA, semester, course grade-point vector for prerequisite courses.
  - Skill representations: One-hot vector of verified and self-reported skills aligned to canonical taxonomy.
  - Interest embeddings: 384-dimensional dense vector derived from SBERT interest extraction.
- **Explainability**: SHAP (SHapley Additive exPlanations) `TreeExplainer`. Generates top-5 positive and negative contributing features for each student prediction.
- **Data Quality Flagging**: Indicates whether predictions are evaluated against real, synthetic, or mixed training distributions.

### Performance Metrics & Acceptance Thresholds
- **Accuracy**: $\ge 0.78$
- **Macro-F1**: $\ge 0.72$
- **Top-3 Accuracy**: $\ge 0.90$

---

## 2. Skill Extractor (SBERT + Rule-based NER)

### Model Details
- **Primary Pipeline**: SentenceTransformers `all-MiniLM-L6-v2` generating 384-d semantic embeddings.
- **Matching Mechanism**: Cosine similarity against indexed canonical taxonomy skills (threshold $\ge 0.75$).
- **Secondary Pipeline**: Regex phrase pattern matcher and tokenization for deterministic catalog terms.
- **Fallback**: Dictionary-based substring scan with alias expansion.
- **Inputs**: Raw unstructured text from course syllabi, job postings, and student resumes.
- **Outputs**: Deduplicated list of canonical skill IDs with associated confidence scores $[0.0, 1.0]$.

---

## 3. Interest Extractor (SentenceTransformers)

### Model Details
- **Base Architecture**: `all-MiniLM-L6-v2` fine-tuned for semantic textual similarity.
- **Mechanism**: Extracts n-grams and domain tags from student free-text responses and computes cosine distance against university domain profiles.
- **Outputs**: Ranked interest tags mapped directly to registered domain categories.

---

## 4. Assessment Difficulty & Adaptive Scorer

### Model Details
- **Model**: Item Response Theory (IRT) calibrated 3-tier difficulty model (`beginner`, `intermediate`, `advanced`).
- **Dynamic Selection**: Selects next question based on current trajectory score and prior answers.
- **Outcome**: Calibrated skill proficiency rating stored in `student_profiles.verified_skills`.
