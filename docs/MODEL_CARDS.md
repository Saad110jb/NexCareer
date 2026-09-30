# NexCareer Model Cards

## Career Path Classifier (XGBoost)
- **Model**: XGBClassifier (multi:softprob)
- **Version**: Not yet trained
- **Trained on**: synthetic | real | mixed
- **Features**: See `ai-engine/engine/ml/features.py`
- **Metrics**: accuracy, macro-F1, top-3 accuracy
- **Data quality flag**: Shows "based on limited data" when synthetic
- **Explainability**: SHAP top-5 feature contributions

## Skill Extractor (BERT + PhraseMatcher)
- **Pipeline**: spaCy PhraseMatcher → BERT token-classification
- **Fallback**: Dictionary + SBERT similarity matching
- **Taxonomy**: Canonical `skills` collection

## Interest Extractor (SBERT)
- **Model**: all-MiniLM-L6-v2
- **Method**: Cosine similarity against domain/tag embeddings

*Cards updated when models are trained in Phase 4.*
