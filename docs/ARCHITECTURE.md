# NexCareer Architecture

## 1. System Overview

NexCareer is an enterprise AI-powered university career guidance and curriculum alignment platform. It ingests student transcripts, university syllabi, and job market intelligence to produce explainable career predictions, skill gap analyses, adaptive learning paths, and counselor intervention tools.

```
┌─────────────────┐       ┌──────────────────────┐
│  React 18 + TS  │──────▶│     Nginx Gateway    │
│  Vite Frontend  │       │ (Reverse Proxy, SSL) │
└─────────────────┘       └──────────┬───────────┘
                                     │
                             ┌───────▼────────┐
                             │  FastAPI Core  │
                             │ Backend (8000) │
                             └──┬────┬───┬───┬┘
                                │    │   │   │
        ┌───────────────────────┘    │   │   └───────────────────────┐
        ▼                            ▼   ▼                           ▼
┌──────────────┐             ┌──────────────┐                ┌──────────────┐
│  AI Engine   │             │   MongoDB 7  │                │   Redis 7    │
│  (Internal)  │             │ Document DB  │                │ Streams, Pub │
└──────┬───────┘             └──────────────┘                │ Sub, Tickets │
       │                                                     └──────┬───────┘
       ▼                                                            │
┌──────────────┐                                                    ▼
│ XGBoost ML   │                                            ┌──────────────┐
│ SBERT, SHAP  │                                            │Celery Workers│
└──────────────┘                                            │ Beat & Tasks │
                                                            └──────────────┘
```

---

## 2. Core Components

### 2.1 Backend Core (`backend/`)
- **Runtime**: Python 3.11+ / FastAPI asynchronous application.
- **Data Access**: Asynchronous Motor client for MongoDB, aioredis for Redis.
- **Security & RBAC**:
  - Argon2id password hashing.
  - JWT access tokens (15-min TTL) and rotating refresh tokens (7-day TTL) with reuse detection.
  - Permission-based and role-based access control (`student`, `counselor`, `admin`, `super_admin`).
  - Whitelist-first registration model.
  - Fernet symmetric encryption at rest for sensitive counselor notes (`counselor_only`).
  - Middleware stack: `RequestIDMiddleware` for structured logging correlation, `SecurityHeadersMiddleware` (CSP, HSTS, X-Content-Type-Options: nosniff, X-Frame-Options: DENY), and `NoSQLSanitizerMiddleware` (blocking MongoDB operator injection in query params).

### 2.2 AI Engine (`ai-engine/`)
- **Runtime**: FastAPI private microservice on internal Docker/LAN network (never publicly exposed).
- **Career Predictor**: XGBoost `multi:softprob` classification with SHAP TreeExplainer for feature attribution (top-5 positive and negative impacts).
- **Skill Extraction & Embedding**:
  - Primary: SBERT (`all-MiniLM-L6-v2`) embeddings + cosine similarity matching against canonical taxonomy.
  - Secondary / Rule-based: Regex and spacy tokenization with confidence scoring.
  - Deterministic fallback for disconnected / CPU environments.
- **ML Governance**: Model metadata persistence, retrain scheduling, metrics logging (accuracy, macro-F1, top-3 accuracy), and 1-click rollback.

### 2.3 Real-time & Event Bus (`backend/app/core/events.py`)
- Dual-tier event bus:
  - Redis Streams with automatic deduplication keys and consumer groups.
  - In-process fallback when running in local development mode.
- Single-use WebSocket ticket flow (`POST /api/v1/realtime/ws-ticket` -> `WS /api/v1/realtime/ws?ticket=...`).
- Counselor ↔ Student sanitized messaging (HTML escaped, assigned relationship enforced).
- Meeting availability scheduler with ICS calendar attachment generation.

### 2.4 Asynchronous Worker Fleet (`backend/app/workers/`)
- **Celery**: Dispatched via Redis broker.
- **Workers**:
  - `parse_pdf`: Transcript OCR and structured course grade extraction.
  - `parse_syllabus`: University course syllabus parsing and skill tagging.
  - `scrape`: Market scraper runs with automated deduplication and skill ingestion.
  - `counselor_reports`: Bulk PDF and CSV student analytics generation.
  - `meetings`: Automated meeting reminder event dispatchers.

### 2.5 Frontend Client (`frontend/`)
- **Tech Stack**: React 18, TypeScript, Vite, Tailwind CSS, Lucide icons.
- **State Management**: Lightweight React Context with custom hooks (`useAuth`, `useWebSocket`).
- **Pages**:
  - Student: Onboarding, Profile, Career Predictions, Skill Gap, Recommendations, Assessments.
  - Counselor: Caseload Overview, Risk Flag Scanner, Overrides, Meeting Scheduler, Notes.
  - Admin: University Course Catalog, Syllabus Ingestion, User Whitelisting.
  - Super Admin: Model Governance, Scraper Management, System Health, Audit Trail.

---

## 3. Data Tier & Collections

All document data resides in MongoDB 7:
- `users`: Credentials, role, department, batch, status, anonymization flags.
- `student_profiles`: Academic history, CGPA, verified/self-reported skills, data version.
- `career_predictions`: Predicted career paths, probability distributions, SHAP explainability.
- `skill_gap_reports`: Target role requirements, matched courses, missing skills, coverage percentage.
- `recommendations` & `recommendation_overrides`: System-recommended electives and counselor overrides.
- `student_notes`: Counselor session notes with Fernet encryption for `counselor_only` visibility.
- `risk_flags`: Academic, skill gap, and engagement risk flags with workflow statuses.
- `market_snapshots`: Aggregated industry skill demand, salary benchmarks, and growth trends.
- `audit_logs`: Immutable audit trails for all sensitive actions.
- `files` / GridFS: Storage buckets for transcripts and syllabus PDFs.
