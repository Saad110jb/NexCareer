# MASTER PROMPT — BUILD NEXCAREER (PRODUCTION-GRADE, FULL STACK + AI)

You are a senior full-stack + ML engineer. Build the complete **NexCareer: AI-Powered University Career & Skill Development Platform** in a single monorepo. Implement everything below without skipping sections. Do not leave TODO stubs in core paths. Where an external dependency (LinkedIn, Coursera, Udemy) is unreliable, implement the adapter plus the specified fallback. Work in the BUILD ORDER of Section 20, run tests after each phase, and keep the app runnable via `docker compose up` at the end of every phase.

---

## 1. NON-NEGOTIABLE ARCHITECTURE DECISIONS (resolve SRS inconsistencies)

1. **Single backend: FastAPI (Python 3.11).** The SRS mentions Node.js for notifications; drop Node. Real-time notifications and messaging use **FastAPI WebSockets + Redis pub/sub**. No second backend service.
2. **Async everywhere:** Motor (async MongoDB), async httpx, Celery + Redis for long jobs (scraping, retraining, PDF parsing, embedding, quiz generation, report generation). Predictions must return <2 s via cached features; heavy work is queued.
3. **AI Engine is a separate internal service** (`ai-engine`, FastAPI, not publicly exposed) called by the backend over HTTP with timeout + retry + circuit breaker. Backend never imports ML libs.
4. **Roles (4):** `student`, `counselor`, `admin`, `super_admin`. (The integration doc omitted Super Admin; SRS UC-12/13/14 require it.)
5. **Access control is whitelist-first (UC-16/17):** registration succeeds only if the email is in `authorized_users` (or is a pending request approved by an admin). Student/counselor/admin emails must match `ALLOWED_EMAIL_DOMAINS` (default `nu.edu.pk`, `isb.nu.edu.pk`, `cfd.nu.edu.pk`, `chiniot.nu.edu.pk` — configurable). Super Admin is seeded from env and exempt from domain check.
6. **Counselor↔Student assignment is explicit** (`counselor_assignments`); counselors can only see assigned students (or a batch/department they're assigned to). This was missing from the spec.
7. **Single source of truth for skills:** a canonical `skills` taxonomy collection (id, name, aliases, domain, embedding). Every module (assessments, job extraction, course tags, gap analysis) references `skill_id`, never free text.
8. **Cold-start ML:** XGBoost needs labeled alumni data that won't exist. Implement `ml/data/seed_alumni.csv` generator (synthetic but realistic, ≥3,000 rows, 10 career classes) + an importer for real alumni CSVs. Model card must flag `trained_on: synthetic|real|mixed`, and the UI must show a "based on limited data" banner when `synthetic`.
9. **Human-in-the-loop precedence:** effective recommendation = counselor override > AI. Overrides are versioned, attributed, and shown to the student with "Approved/Modified by <counselor>".
10. **Legal/ethical guardrails:** scrapers obey per-source config (rate limits, robots policy flag, kill switch). LinkedIn is high-risk: implement the adapter behind `SCRAPER_LINKEDIN_ENABLED=false` by default; primary sources are Rozee.pk + a pluggable `CsvJobSource` and `ApiJobSource` (e.g., Adzuna/RemoteOK/any REST) so the system works without LinkedIn. System must state "does not guarantee placement" in UI footer and report PDFs.

---

## 2. TECH STACK (pin versions in lockfiles)

- **Frontend:** React 18 + Vite + TypeScript, Tailwind CSS, React Router v6, TanStack Query, Zustand (auth/session/ws), React Hook Form + Zod, Recharts, Axios (with refresh interceptor), date-fns, react-hot-toast, Vitest + React Testing Library + Playwright (smoke e2e).
- **Backend:** FastAPI, Pydantic v2, Motor, Beanie-free (plain Motor + repository layer), python-jose (JWT), passlib[argon2], slowapi (rate limit), structlog, prometheus-fastapi-instrumentator, Celery 5 + Redis, APScheduler-compatible via Celery Beat (dynamic schedules stored in DB), aiosmtplib, python-multipart, pdfplumber + pytesseract (OCR fallback), pytest + pytest-asyncio + httpx + mongomock-motor / testcontainers.
- **AI Engine:** Python, XGBoost, scikit-learn, sentence-transformers (`all-MiniLM-L6-v2` as SBERT), transformers (BERT NER/token-classification for skill extraction; base `dslim/bert-base-NER` fallback + custom skill dictionary matcher via spaCy PhraseMatcher), MLflow-lite (file-based model registry implemented in `registry/`), SHAP (explainability), joblib, pandas, numpy.
- **Data:** MongoDB 7 (Atlas Vector Search in prod; **local dev fallback:** store embeddings in collection + brute-force cosine via numpy behind a `VectorStore` interface with `AtlasVectorStore` and `LocalVectorStore` implementations selected by `VECTOR_BACKEND`). Redis 7.
- **Scraping:** Selenium (headless Chromium, in its own `scraper-worker` container) + BeautifulSoup4 + lxml.
- **Code assessment sandbox:** isolated `sandbox-runner` container (no network, CPU/mem/time limits, read-only FS, non-root), Python and JavaScript supported; invoked via internal HTTP from backend.
- **Infra:** Docker, docker-compose (services: `frontend`, `backend`, `ai-engine`, `worker`, `beat`, `scraper-worker`, `sandbox-runner`, `mongo`, `redis`, `mailhog`, `prometheus`, `grafana`), GitHub Actions CI, Nginx reverse proxy for prod profile.

---

## 3. MONOREPO STRUCTURE (create exactly)

```
nexcareer/
├── docker-compose.yml
├── docker-compose.prod.yml
├── .env.example
├── Makefile                      # make up, down, seed, test, lint, train
├── .github/workflows/ci.yml
├── docs/
│   ├── ARCHITECTURE.md  API.md  ERD.md  RUNBOOK.md  MODEL_CARDS.md
├── infra/
│   ├── nginx/nginx.conf
│   ├── prometheus/prometheus.yml
│   └── grafana/dashboards/*.json
├── backend/
│   ├── Dockerfile  pyproject.toml  pytest.ini
│   └── app/
│       ├── main.py                # app factory, middleware, routers, lifespan
│       ├── core/
│       │   ├── config.py          # pydantic-settings
│       │   ├── security.py        # hashing, JWT create/verify, refresh rotation
│       │   ├── rbac.py            # Role enum, Permission enum, require_roles(), require_perm()
│       │   ├── deps.py            # get_db, get_current_user, get_redis, get_ai_client
│       │   ├── errors.py          # AppError hierarchy + exception handlers
│       │   ├── logging.py         # structlog JSON, request-id, PII redaction
│       │   ├── rate_limit.py
│       │   └── events.py          # event bus (Redis streams) + handler registry
│       ├── db/
│       │   ├── mongo.py           # client, index creation on startup
│       │   └── repositories/      # one repo per collection (users, profiles, ...)
│       ├── models/                # Pydantic schemas (DB docs) per domain
│       ├── schemas/               # request/response DTOs per domain
│       ├── api/v1/
│       │   ├── router.py
│       │   ├── auth.py  access.py  students.py  profiles.py  interests.py
│       │   ├── predictions.py  skill_gap.py  recommendations.py  assessments.py
│       │   ├── external_courses.py  market.py
│       │   ├── counselor.py  messaging.py  meetings.py  notifications.py
│       │   ├── admin_catalog.py  admin_syllabus.py  admin_users.py
│       │   ├── superadmin_ai.py  superadmin_scraper.py  superadmin_system.py
│       │   ├── reports.py  analytics.py  ws.py  health.py
│       ├── services/
│       │   ├── auth_service.py  access_service.py  profile_service.py
│       │   ├── transcript_parser.py  interest_service.py
│       │   ├── prediction_service.py  skill_gap_service.py
│       │   ├── recommendation_service.py  override_service.py
│       │   ├── assessment_service.py  grading_service.py  skill_score_service.py
│       │   ├── external_course_service.py  market_service.py
│       │   ├── counselor_service.py  risk_service.py  alignment_service.py
│       │   ├── messaging_service.py  meeting_service.py  notification_service.py
│       │   ├── catalog_service.py  syllabus_service.py
│       │   ├── report_service.py  analytics_service.py  audit_service.py
│       │   └── ai_client.py       # httpx client + circuit breaker + fallbacks
│       ├── workers/
│       │   ├── celery_app.py
│       │   └── tasks/ (scrape.py, retrain.py, embed.py, parse_pdf.py, quiz_gen.py,
│       │               recompute.py, risk_scan.py, reports.py, notify.py, cleanup.py)
│       ├── integrations/
│       │   ├── coursera.py  udemy.py  base_provider.py  course_cache.py
│       │   └── email.py
│       └── tests/ (unit/, integration/, contract/)
├── ai-engine/
│   ├── Dockerfile  pyproject.toml
│   └── engine/
│       ├── main.py                # internal FastAPI
│       ├── api/ (predict.py, interests.py, skills.py, gap.py, recommend.py,
│       │         embed.py, quiz.py, train.py, models.py, health.py)
│       ├── nlp/ (interest_extractor.py, skill_extractor.py, transcript_nlp.py,
│       │         embeddings.py, taxonomy.py)
│       ├── ml/
│       │   ├── features.py        # single feature-engineering module used by train+serve
│       │   ├── career_model.py    # XGBoost train/predict/SHAP
│       │   ├── calibration.py     # CalibratedClassifierCV
│       │   ├── evaluate.py        # accuracy, macro-F1, top-3 acc, confusion matrix
│       │   ├── drift.py           # PSI + accuracy-drop detection
│       │   └── data/ (generate_seed_alumni.py, seed_alumni.csv, career_labels.json)
│       ├── rag/ (chunker.py, vector_store.py, retriever.py, question_generator.py)
│       ├── registry/ (registry.py, versions/, current -> symlink/pointer file)
│       ├── training/ (pipeline.py, rollback.py)
│       └── tests/
├── scraper/
│   ├── Dockerfile
│   └── sources/ (base.py, rozee.py, linkedin.py, csv_source.py, api_source.py)
│   └── pipeline/ (fetch.py, parse.py, clean.py, dedupe.py, normalize.py)
├── sandbox-runner/ (Dockerfile, runner.py, seccomp.json)
├── frontend/
│   ├── Dockerfile  package.json  vite.config.ts  tailwind.config.ts
│   └── src/
│       ├── main.tsx  App.tsx  routes.tsx
│       ├── api/ (client.ts, auth.ts, students.ts, ... one file per router)
│       ├── store/ (authStore.ts, wsStore.ts, notificationStore.ts)
│       ├── hooks/ (useAuth, useWebSocket, useRole, usePolling)
│       ├── components/ (ui/, charts/, layout/, guards/ (RoleGuard, AuthGuard), feedback/)
│       ├── features/
│       │   ├── auth/ student/ interests/ career/ skillgap/ recommendations/
│       │   ├── assessments/ market/ external-courses/ notifications/ messaging/
│       │   ├── counselor/ admin/ superadmin/ reports/
│       └── pages/ (per Section 17)
└── scripts/ (seed_db.py, create_super_admin.py, train_initial_models.py, import_alumni.py)
```

---

## 4. CONFIG (`.env.example` must contain all of these)

`MONGO_URI, MONGO_DB, REDIS_URL, JWT_SECRET, JWT_ALG=HS256, ACCESS_TTL_MIN=15, REFRESH_TTL_DAYS=7, ALLOWED_EMAIL_DOMAINS, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, AI_ENGINE_URL, AI_TIMEOUT_S=8, AI_RETRIES=2, VECTOR_BACKEND=local|atlas, ATLAS_VECTOR_INDEX, SMTP_HOST/PORT/USER/PASS/FROM, SCRAPER_LINKEDIN_ENABLED=false, SCRAPER_ROZEE_ENABLED=true, SCRAPER_MIN_INTERVAL_MIN=360, SCRAPER_PROXY_LIST, COURSERA_API_KEY, UDEMY_CLIENT_ID, UDEMY_CLIENT_SECRET, EXTERNAL_COURSE_CACHE_TTL_H=24, SANDBOX_URL, SANDBOX_TIMEOUT_S=5, SANDBOX_MEM_MB=128, MAX_UPLOAD_MB=10, LOG_LEVEL, CORS_ORIGINS, ACCOUNT_LOCK_THRESHOLD=5, ACCOUNT_LOCK_MIN=15, MODEL_MIN_TRAIN_ROWS=500, MODEL_MIN_ACCURACY_DELTA=-0.02, PROFICIENCY_THRESHOLD=60, RETAKE_COOLDOWN_MIN=30`.

---

## 5. DATA MODELS (MongoDB collections; create Pydantic models, repositories, and indexes)

Conventions: `_id` ObjectId, `created_at`, `updated_at`, soft delete via `deleted_at` where noted. All ids exposed as strings.

1. **users**: email (unique, lowercase), password_hash, role, full_name, roll_no (e.g. 22F-3411, unique sparse), department, batch, is_active, failed_attempts, locked_until, last_login_at, refresh_token_family (list of hashed active jti).
2. **authorized_users** (whitelist, UC-17): email (unique), role (student|counselor), batch, department, status (`authorized|pending|registered|revoked`), invited_by, registered_user_id, created_at.
3. **signup_requests**: email, full_name, roll_no, requested_role, status (`pending|approved|rejected`), reviewed_by, reason.
4. **student_profiles**: user_id (unique), cgpa (0–4), current_semester (1–8), completed_courses [{course_code, course_title, grade, grade_points, semester, credit_hours, skill_ids[]}], transcript_file_id, interests_text, interest_tags [{domain_id, tag, confidence, source: nlp|manual}], career_goals_text, verified_skills [{skill_id, score(0-100), confidence, last_assessed_at, attempts, source: assessment|course|self}], self_reported_skills [skill_id], profile_completeness (0–100 computed), data_version (int, bump on change).
5. **skills**: name, slug (unique), aliases[], domain_id, category (technical|soft|tool), embedding[384], is_active.
6. **domains**: name, slug, description, tags[], is_active.
7. **careers**: title, slug, description, required_skills [{skill_id, importance 0–1, min_level}], avg_salary_pkr {min,median,max}, market_demand_index, related_career_ids[].
8. **career_predictions**: student_id, model_version, feature_snapshot, top_paths [{career_id, probability, calibrated_confidence, shap_top_features[{name, contribution}]}], trigger (`profile_update|assessment|manual|retrain`), is_current (bool), created_at. Keep history; only one `is_current` per student.
9. **skill_gap_reports**: student_id, career_id, prediction_id, market_snapshot_id, required [{skill_id, required_level, student_level, gap, priority, evidence: assessment|course|none}], coverage_pct, confidence_note (`assessment_based|course_title_only`), generated_at, is_current.
10. **courses** (university catalog, UC-10): code (unique), title, credit_hours, department, description, status (`offered|seats_full|not_offered`), seats_total, seats_taken, semester_offered[], prerequisites[], domain_ids[], skill_ids[], syllabus_id, embedding_id, deleted_at.
11. **syllabi**: course_id, file_id, raw_text, topics[], learning_outcomes[], extracted_skill_ids[], manual_keywords[], parse_status (`queued|parsing|embedding|searchable|failed`), error, chunk_count.
12. **embeddings** (LocalVectorStore; same shape as Atlas): owner_type (`course_chunk|syllabus_chunk|job|external_course|skill|question_source`), owner_id, chunk_index, text, vector[384], meta{}.
13. **recommendations**: student_id, gap_report_id, kind (`elective|external`), items [{course_id|external_course_id, similarity, skill_ids_covered[], rank, explanation{matched_keywords[], matched_skills[], market_trend_note, why_text}, availability_snapshot}], generated_at, is_current.
14. **recommendation_overrides**: student_id, recommendation_id, counselor_id, action (`approve|modify|add|reject`), item_ref, payload, note, version, status (`active|superseded`), created_at.
15. **external_courses** (cache): provider, external_id, title, url, description, skills[], rating, duration, level, price, fetched_at, expires_at.
16. **question_bank**: skill_id, type (`mcq|coding`), difficulty (1–5), stem, options[], correct_index, explanation, coding {starter_code, language, tests[{input, expected_output, hidden}]}, source (`seed|rag|manual`), status (`draft|approved|retired`), usage_count, correct_rate.
17. **assessments**: student_id, skill_id, question_ids[], started_at, expires_at, submitted_at, status (`in_progress|submitted|graded|grading_failed|expired`), answers[], score, per_question[], threshold_met, feedback{weak_topics[], resources[]}, attempt_no.
18. **job_postings**: source, external_id, title, normalized_role (career_id), company, location, salary_min/max_pkr, currency, description, extracted_skills [{skill_id, confidence}], posted_at, scraped_at, scrape_run_id, hash (dedupe, unique).
19. **market_snapshots**: scrape_run_id, generated_at, per_career {career_id: [{skill_id, demand_freq, trend_delta_30d}]}, salary_stats_per_career, top_emerging_skills[], posting_count.
20. **scrape_runs**: source, triggered_by (`schedule|manual|targeted`), status, started_at, finished_at, pages_fetched, postings_new, postings_dupe, errors[], blocked (bool).
21. **scraper_schedules**: source, cron, enabled, next_run_at, last_run_id, min_interval_guard.
22. **model_versions**: model_name (`career_xgb|skill_bert|interest_nlp`), version, trained_at, trained_on, n_rows, metrics{accuracy, macro_f1, top3_acc}, artifact_path, status (`training|validating|active|rejected|rolled_back|archived`), promoted_by, parent_version.
23. **training_runs**: model_name, triggered_by, trigger_type (`manual|scheduled|drift`), status, progress_pct, logs[], started_at, finished_at, result_version.
24. **training_schedules**: model_name, cron, enabled.
25. **counselor_assignments**: counselor_id, scope (`student|batch|department`), student_id|batch|department, active.
26. **risk_flags**: student_id, counselor_ids[], types[] (`low_performance|high_skill_gap|misaligned_elective|no_assessment|stale_profile`), severity (`low|med|high`), score, details{}, status (`open|acknowledged|resolved`), created_at, resolved_by.
27. **student_notes**: student_id, counselor_id, body, visibility (`counselor_only|shared`), tags[].
28. **conversations**: participant_ids[2], last_message_at, unread_counts{user_id:int}.
29. **messages**: conversation_id, sender_id, body, attachments[], read_at, created_at.
30. **meetings**: student_id, counselor_id, title, agenda, start_at, end_at, mode (`in_person|online`), location_or_link, status (`requested|proposed|confirmed|declined|cancelled|completed`), proposed_by, reminders_sent[], notes_id.
31. **counselor_availability**: counselor_id, weekday, start_time, end_time, slot_minutes, exceptions[].
32. **notifications**: user_id, type, title, body, payload, channel (`in_app|email`), read_at, created_at, dedupe_key.
33. **audit_logs**: actor_id, role, action, resource_type, resource_id, before, after, ip, user_agent, created_at (TTL 400 days).
34. **system_logs / error_logs**: level, service, request_id, message, stack, context, created_at (TTL 90 days).
35. **files** (GridFS metadata): owner_id, purpose (`transcript|syllabus|bulk_csv`), filename, mime, size, sha256.

Required indexes: users.email unique; authorized_users.email unique; job_postings.hash unique; assessments (student_id, skill_id, created_at desc); career_predictions (student_id, is_current); notifications (user_id, read_at, created_at desc); messages (conversation_id, created_at desc); risk_flags (status, severity); text index on courses(title, description); TTL indexes on logs; vector index definition JSON for Atlas at `infra/atlas_vector_index.json`.

---

## 6. RBAC (implement as data-driven permission matrix in `core/rbac.py`)

Permissions: `profile:read_own, profile:write_own, predict:run, gap:run, rec:read_own, assess:take, market:read, counselor:view_assigned, counselor:flag, counselor:override, counselor:message, counselor:schedule, counselor:report, catalog:manage, syllabus:manage, access:manage, analytics:read, scraper:manage, model:manage, model:monitor, system:manage, audit:read`.

| Role | Permissions |
|---|---|
| student | profile:*_own, predict:run, gap:run, rec:read_own, assess:take, market:read, messaging with assigned counselor |
| counselor | counselor:*, market:read, analytics:read (assigned scope only), read-only view of assigned students' profile/predictions/gaps/recs/assessments |
| admin | catalog:manage, syllabus:manage, access:manage, analytics:read (global), assign counselors, tag/domain mgmt, view (not override) recommendations |
| super_admin | everything + scraper:manage, model:manage, model:monitor, system:manage, audit:read |

Enforce with `Depends(require_perm(...))` on every route **and** object-level checks in services (a student can only touch own `student_id`; counselor only assigned students — implement `assert_counselor_can_access(counselor_id, student_id)`). Write a test that iterates every registered route and asserts it has an auth dependency (except `/health`, `/auth/login`, `/auth/register`, `/auth/refresh`).

---

## 7. API SPECIFICATION (prefix `/api/v1`; all JSON; uniform error body `{error:{code, message, details?, request_id}}`; pagination `?page&page_size` → `{items, total, page, page_size}`)

### Auth & Access
- `POST /auth/register` {email, password, full_name, roll_no} → checks domain + whitelist (authorized|pending-approved); if not whitelisted create `signup_requests` pending and return 202.
- `POST /auth/login` → access (15m, in body) + refresh (httpOnly secure cookie, rotating, reuse-detection revokes family). Lockout after 5 fails.
- `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password`.
- `GET/POST/DELETE /access/authorized` (admin), `POST /access/authorized/bulk` (CSV), `GET /access/requests`, `POST /access/requests/{id}/approve|reject`.
- `POST/GET/DELETE /admin/counselor-assignments`.

### Student profile & interests (UC-01, UC-02)
- `GET/PUT /profile/me` (validate cgpa 0–4, semester 1–8, course rows); on save bump `data_version` and emit `profile.updated`.
- `POST /profile/me/transcript` (PDF, ≤10 MB, magic-byte check) → 202 + `task_id`; `GET /tasks/{task_id}` status; parsed rows returned for student confirmation via `POST /profile/me/transcript/confirm`.
- `POST /interests/extract` {text} → {suggested_tags[{domain, confidence, keywords}], needs_more_detail} (vague input → 422-style soft response `needs_more_detail=true`); `PUT /interests/me` confirm tags; `GET /domains` for manual picker.

### Prediction (UC-03)
- `POST /predictions/run` → requires completeness ≥ 60% else 409 `PROFILE_INCOMPLETE` with missing fields; returns current prediction (top 3, probability, calibrated confidence, SHAP explanations). Rate-limit 10/h/user; idempotent per `data_version`.
- `GET /predictions/current`, `GET /predictions/history`.

### Skill gap (UC-04)
- `POST /skill-gap/run` {career_id} → report; adds `confidence_note` (`course_title_only` if no assessments). If market data for career is older than 14 days, enqueue targeted scrape and return report flagged `market_data_stale=true` (do not block). If no data for career, fall back to nearest related career via `careers.related_career_ids` / embedding similarity and flag `fallback_career_id`.
- `GET /skill-gap/current?career_id=`.

### Recommendations (UC-05, UC-07, UC-15)
- `POST /recommendations/generate` {gap_report_id} → electives ranked by SBERT similarity between gap-skill vector and course (description + syllabus chunks) using RAG retrieval; includes explanation object. Filter by prerequisites met and semester eligibility.
- `GET /recommendations/current` → merged view: each item shows AI item + active counselor override state.
- `GET /recommendations/electives/{course_id}/availability`: if `seats_full|not_offered` → synchronously return cached external alternatives and enqueue refresh (Section 11).
- `GET /external-courses?skill_ids=&career_id=` (cached, ranked by semantic alignment, includes `fallback_search_url` when empty).

### Assessments (UC-06)
- `GET /assessments/available` (from gap list + foundational tests).
- `POST /assessments/start` {skill_id, type?} → picks 10 MCQ (difficulty adaptive to current score) or 2 coding problems; sets `expires_at`; enforces `RETAKE_COOLDOWN_MIN` and requires viewing feedback after a failed attempt. If no bank for niche skill → returns `suggested_foundational_skill_id`; if bank small, enqueue RAG question generation (status `draft`, admin-approved before use unless `AUTO_APPROVE_RAG=false`).
- `POST /assessments/{id}/answer` (autosave), `POST /assessments/{id}/submit` → MCQ graded inline; coding → sandbox. On grading timeout: status `grading_failed`, progress saved, Celery retry (3×, backoff), notify when done.
- `GET /assessments/{id}/result`, `GET /assessments/history`.
- Post-grade pipeline (event `assessment.graded`): update `verified_skills` via exponential moving blend (`new = 0.6*score + 0.4*old` if old exists; confidence grows with attempts) → recompute prediction (new version, `trigger=assessment`) → recompute gap → regenerate recs → notify student → re-evaluate risk flags.

### Market intelligence
- `GET /market/trends?career_id=&window=30d`, `GET /market/skills/top`, `GET /market/salaries?career_id=`, `GET /market/snapshots/latest`.

### Counselor module
- `GET /counselor/students` (filters: risk, batch, department, alignment<x, has_prediction; sort; paginated).
- `GET /counselor/students/{id}/overview` → profile, current prediction, current gap, recs (AI + overrides), enrollment alignment, assessments, risk flags, notes.
- `GET /counselor/students/{id}/alignment` → alignment score + per-enrolled-course mapping (see Section 9.4).
- `GET /counselor/risk-flags`, `POST /counselor/students/{id}/flags` (manual flag), `POST /counselor/risk-flags/{id}/acknowledge|resolve`.
- Overrides: `POST /counselor/students/{id}/overrides` {recommendation_id, action: approve|modify|add|reject, item_ref, payload, note}; `GET` history; `DELETE /counselor/overrides/{id}` (supersede). Emits `override.created` → notify student.
- Notes: `GET/POST/PUT/DELETE /counselor/students/{id}/notes`.
- Reports: `POST /counselor/reports` {type: student_progress|risk_analysis|batch_analytics, student_id|batch, format: pdf|csv} → 202 task; `GET /reports/{id}/download`.
- Availability: `GET/PUT /counselor/availability`.

### Messaging, meetings, notifications
- `GET /conversations`, `GET /conversations/{id}/messages?before=`, `POST /conversations/{id}/messages`, `POST /conversations/{id}/read`; conversation auto-created on assignment; only student↔assigned-counselor pairs allowed. Sanitize HTML; max 4,000 chars; attachment ≤5 MB allowlist.
- `GET /meetings`, `POST /meetings` (student request or counselor propose; validates against availability and conflicts), `POST /meetings/{id}/confirm|decline|cancel|complete`, `GET /counselor/availability/{counselor_id}/slots?date=`.
- `GET /notifications?unread=`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, `GET/PUT /notifications/preferences`.
- **WebSocket** `GET /ws?token=` (short-lived ws-ticket obtained via `POST /ws/ticket`): server pushes `{type: notification|message|meeting|risk_flag|task_update, data}`; heartbeat 25 s; auto-reconnect with backoff on client; Redis pub/sub fan-out across backend replicas.

### Admin
- Catalog: `GET/POST /admin/courses`, `GET/PUT/DELETE /admin/courses/{id}`, `POST /admin/courses/bulk` (CSV/XLSX with dry-run validation report), `PATCH /admin/courses/{id}/availability` (emit `course.availability_changed` → affected students with that course in current recs get notified and external alternatives prefetched).
- Domains/tags/skills: CRUD `/admin/domains`, `/admin/tags`, `/admin/skills` (on change enqueue re-embedding; block delete if referenced, offer merge).
- Syllabus: `POST /admin/courses/{id}/syllabus` (PDF) → 202; `GET /admin/syllabi/{id}/status`; `PUT /admin/syllabi/{id}/keywords` (manual); scanned-PDF → OCR attempt, else `failed` with "provide machine-readable version".
- Question bank: CRUD `/admin/questions`, `POST /admin/questions/{id}/approve`, `POST /admin/questions/generate` {skill_id, source_syllabus_id?, n}.
- Analytics: `GET /analytics/overview|elective-popularity|interest-distribution|skill-gap-heatmap|career-distribution|assessment-performance` (admin: global; counselor: scoped).

### Super Admin
- AI: `GET /superadmin/models`, `POST /superadmin/models/{name}/retrain` → 202 `training_run_id`; `GET /superadmin/training-runs/{id}` (progress + logs, SSE stream `/stream`); `POST /superadmin/models/{name}/rollback/{version}`; `GET/PUT /superadmin/training-schedules`; `GET /superadmin/models/{name}/metrics?range=` (accuracy, macro-F1, top-3, drift PSI per domain, prediction-confidence histogram, feedback agreement rate).
- Scraper: `GET/PUT /superadmin/scraper/schedules` (validate against `SCRAPER_MIN_INTERVAL_MIN`; warn on risky frequency), `POST /superadmin/scraper/run` {source, domain?} ("Run Now"), `GET /superadmin/scraper/runs`, `POST /superadmin/scraper/sources/{name}/toggle`.
- System: `GET /superadmin/system/health` (mongo, redis, ai-engine, workers, scraper, sandbox), `GET /superadmin/audit-logs`, `GET /superadmin/error-logs`, `GET/PUT /superadmin/settings` (feature flags).

### Ops
- `GET /health/live`, `GET /health/ready`, `GET /metrics` (Prometheus, internal only).

---

## 8. AI ENGINE (internal API + pipelines)

### 8.1 Endpoints (all require `X-Internal-Key`)
`POST /v1/interests/extract`, `POST /v1/transcript/parse-text`, `POST /v1/career/predict`, `POST /v1/skills/extract` (job text → skill_ids), `POST /v1/gap/compute`, `POST /v1/recommend/electives`, `POST /v1/recommend/external-rank`, `POST /v1/embed` (batch), `POST /v1/quiz/generate`, `POST /v1/train/{model}`, `GET /v1/models`, `POST /v1/models/{name}/activate`, `GET /healthz`.

### 8.2 Interest extraction (UC-02)
SBERT embed input → cosine vs domain/tag embeddings (top-k, threshold 0.35) + keyword/alias match boost (PhraseMatcher). Return tags with confidence and matched keywords. If `len(tokens)<6` or no tag ≥ threshold → `needs_more_detail=true`.

### 8.3 Career prediction (UC-03)
- Feature vector (single `features.py`, used by train and serve): cgpa, semester, per-domain GPA (mapped from completed courses via course→domain), count of courses per domain, interest-tag one-hot/weights (per domain), verified-skill scores (per top-N skills, NaN→handled by XGBoost missing), assessment count, avg assessment score, profile completeness.
- Model: `XGBClassifier(objective='multi:softprob')`, stratified K-fold, early stopping, `CalibratedClassifierCV(method='isotonic')` when n≥1000 else sigmoid. Output top-3 with calibrated confidence and top-5 SHAP feature contributions in human-readable strings.
- Alternative flow 5a is **mandatory**: if verified skills exist, they are features (no separate heuristic).
- Guard: if `n_rows_train<MODEL_MIN_TRAIN_ROWS` → refuse training; if served model `trained_on=synthetic` → response includes `data_quality_flag`.
- Model loading: lazy, cached in memory, hot-swap on `activate`; serve previous version on load error.

### 8.4 Skill extraction (BERT)
Pipeline: clean text → spaCy PhraseMatcher over skill taxonomy (+aliases) → BERT token-classification (fine-tuned optional; ship with dictionary+SBERT fallback so system works untrained) → map to `skill_id` via nearest taxonomy embedding (threshold 0.6) → unknown skills stored in `skill_candidates` for admin review. Retraining for BERT = fine-tune on accumulated (text, weak-labeled spans) with admin-approved candidates; evaluate F1 on held-out set; promote only if F1 not worse than `MODEL_MIN_ACCURACY_DELTA`.

### 8.5 Gap computation
`gap_i = max(0, required_level_i − student_level_i)`; `student_level` priority: verified assessment score > course-derived score (grade-weighted, capped at 60) > self-reported (capped at 30) > 0. `priority_i = importance_i * demand_freq_i(market snapshot) * gap_i`. Output sorted with coverage_pct = Σ(min(student,required)*importance)/Σ(required*importance).

### 8.6 Recommendation (SBERT + RAG)
Query vector = importance-weighted mean of gap-skill embeddings (top 8 by priority). Retrieve top-K chunks from `syllabus_chunk|course_chunk` via `VectorStore`; aggregate per course (max + mean of top-3 chunk sim); final score = `0.6*similarity + 0.25*skill_coverage + 0.15*market_trend_weight`; apply hard filters (prereqs, offered semester); return explanation: matched keywords (intersection of course topics and gap skills), matched skills, trend note, natural-language `why_text` templated (no LLM dependency).

### 8.7 RAG question generation
Retrieve syllabus/tech doc chunks for a skill → produce MCQs via template+distractor mining (distractors = near-neighbor skill terms from taxonomy) **and** optional LLM path behind `QUIZ_LLM_PROVIDER` (off by default). Every generated question must pass validators: one correct answer, no duplicate options, stem length bounds, dedupe vs bank (cosine>0.92 rejects) → status `draft`.

### 8.8 Model registry & retraining pipeline (UC-12, UC-14)
`training/pipeline.py` steps, each logged to `training_runs.logs` with progress %: 1) pull dataset (students with ≥1 confirmed outcome label + alumni CSV + seed) 2) row-count guard (abort with `DATA_INSUFFICIENT`) 3) feature build 4) train 5) evaluate vs current active on fixed holdout 6) if `new.macro_f1 ≥ active.macro_f1 + MODEL_MIN_ACCURACY_DELTA` mark `validating→active` (atomic pointer swap) else `rejected` and keep old 7) notify super admins 8) emit `model.activated` → backend invalidates caches and enqueues `recompute_all_predictions` (batched, rate-limited). Rollback endpoint re-points `current`. Drift job (daily Celery Beat): PSI on input features + accuracy on recently-labeled data; if PSI>0.2 for a domain or accuracy drop >5% → create drift alert and (if `AUTO_RETRAIN_ON_DRIFT`) enqueue retrain. Outcome labels: students (or counselors) can record "actual career chosen" (`POST /profile/me/outcome`, `/counselor/students/{id}/outcome`) to grow real training data.

---

## 9. CORE WORKFLOWS (implement via the event bus in `core/events.py`; handlers idempotent with `dedupe_key`)

Events: `user.registered, profile.updated, interests.updated, prediction.created, gap.created, recs.created, assessment.graded, market.snapshot_ready, model.activated, course.availability_changed, override.created, risk.flag_created, meeting.changed, message.sent, syllabus.indexed`.

### 9.1 Student Journey (Flow 1)
register (whitelist check) → profile → interests (NLP confirm) → `POST /predictions/run` → user picks/defaults to top career → gap → recommendations → assessments → `assessment.graded` → recompute chain (9.1 pipeline in Section 7) → dashboard auto-refresh via WebSocket `task_update`.
Dashboard polling fallback (30 s) if WebSocket down.

### 9.2 Continuous Learning Loop (Flow 2)
Celery Beat → `scrape.run` → clean/dedupe/extract skills → write `job_postings` → build `market_snapshots` → emit `market.snapshot_ready` → `recompute.gaps_for_affected_careers` (only students whose current career appears in snapshot delta > threshold) → regenerate recs → notify "Market update: N new skills affect your path". Students prompted to retake assessments when skill `last_assessed_at` > 90 days or market demand for that skill rose >25%.

### 9.3 Counselor Interaction (Flow 3)
`risk_scan` Celery task (nightly + on `assessment.graded`/`profile.updated`) → compute risk (9.5) → upsert `risk_flags` → notify assigned counselors (in-app + email digest) → counselor opens overview → sends message / proposes meeting / overrides recs → student notified in real time → flag auto-resolves when alignment ≥ target for 2 scans, or counselor resolves.

### 9.4 Alignment score (UC-09 step 4)
Enrollment data source: `enrollments` collection (student_id, course_code, semester, status) populated by admin CSV import or manual entry (`POST /admin/enrollments/bulk`); show `data_freshness` (last import date) and warn if >30 days. `alignment = Σ_enrolled( sim(course, current_gap_skills) ) / max(1, n_enrolled)` normalized 0–100; per-course label `supports|neutral|misaligned` via thresholds (≥0.45/0.25–0.45/<0.25); also list recommended-but-not-enrolled electives.

### 9.5 Risk scoring
`low_performance`: cgpa < 2.5 or drop ≥0.3 in last semester. `high_skill_gap`: coverage_pct < 40. `misaligned_elective`: alignment < 40. `no_assessment`: zero assessments after 30 days of profile. `stale_profile`: no update in 120 days. `score = weighted sum`; severity thresholds 30/60. Dedup open flags per student+type.

### 9.6 Override semantics
Active override per (student, item_ref). Student API returns `effective_items` = AI items with overrides applied (rejected items hidden but visible to counselor; added items tagged `source=counselor`). Regenerating AI recs never deletes overrides; when an overridden item disappears from AI output, mark override `orphaned` and surface it to the counselor.

---

## 10. MARKET INTELLIGENCE PIPELINE (scraper service + backend tasks)

- `sources/base.py`: `class JobSource: name; rate_limit; robots_policy; async fetch_listings(query, page) -> list[RawJob]; parse(raw) -> Job`.
- Rozee.pk: Selenium for dynamic pages, BeautifulSoup parse; selectors in `sources/rozee.selectors.yaml` (hot-fixable without code change); randomized delay 2–6 s, UA rotation, max pages per run, respect `SCRAPER_MIN_INTERVAL_MIN`.
- LinkedIn adapter: disabled by default; if enabled, only public job search pages, strict rate limit; blocked detection (captcha/HTTP 429/999) → `scrape_runs.blocked=true`, exponential backoff, rotate proxy from `SCRAPER_PROXY_LIST`, then abort gracefully.
- `CsvJobSource` (drop CSVs into `/data/jobs/`) and `ApiJobSource` (generic REST mapping config) guarantee data even if scraping is blocked. Seed 2,000 sample postings for dev.
- Pipeline: fetch → parse → clean (strip HTML, boilerplate) → normalize title→`career_id` (SBERT nearest careers, threshold 0.55 else `unmapped`) → salary parse to PKR (handle "PKR 80k–120k", per month) → dedupe via hash(title+company+location+date) → skill extraction via AI engine → upsert → snapshot builder.
- Parsing-failure alert: if ≥60% of parsed items on a source miss required fields → mark source `degraded`, notify super admin ("selectors likely changed").
- Targeted scrape (from skill-gap stale-data path): queue with priority, limited to one career's queries, dedup concurrent requests via Redis lock.

---

## 11. EXTERNAL COURSE INTEGRATION ("Remedial Safety Net")

- `integrations/base_provider.py`: `CourseProvider.search(skills, domain_tags, limit) -> list[ExternalCourse]` with timeout 6 s, 2 retries, circuit breaker (open after 5 failures/60 s for 120 s), per-provider rate limiter.
- `coursera.py`, `udemy.py`: real API clients using env credentials; **if credentials absent or provider error** → return results from `external_courses` cache; if cache empty → `fallback_search_url` (e.g., `https://www.coursera.org/search?query=<skills>` and Udemy equivalent) and emit `external.no_results` → notify admin+assigned counselor (UC-07 exception flow).
- Ranking: SBERT similarity between (university course learning outcomes | gap skills) and external `title+description`; blend with rating (`0.8*sim + 0.2*norm_rating`); diversify by provider; return top 10.
- Keyword fallback (UC-15 2a): if zero direct matches → query by student's `interest_tags` domains.
- Malformed payload → log to `error_logs`, notify super admin, show generic search link.
- Cache TTL `EXTERNAL_COURSE_CACHE_TTL_H`; nightly job refreshes cache for skills appearing in active gaps.

---

## 12. NOTIFICATIONS, MESSAGING, SCHEDULER

- `notification_service.notify(user_id|role_scope, type, title, body, payload, channels, dedupe_key)`: writes DB row, publishes to Redis channel `user:{id}`, sends email through Celery when preference enabled; quiet digest mode for counselors (daily email of new flags).
- Types: `prediction_ready, recs_ready, market_update, assessment_graded, assessment_failed_grading, override_created, risk_flag, message_received, meeting_requested|confirmed|declined|reminder, course_unavailable, model_activated, scrape_blocked, training_failed, access_approved`.
- Meeting scheduler: slot generation from `counselor_availability` minus confirmed meetings; conflict check with transactional upsert; reminders at 24 h and 1 h via Celery ETA tasks (idempotent via `reminders_sent`); generate `.ics` attachment in confirmation email; timezone stored UTC, displayed `Asia/Karachi`.
- Messaging: WebSocket delivery + unread counters + email fallback if recipient offline >15 min (debounced).

---

## 13. ASSESSMENT ENGINE DETAILS

- Seed bank: ≥20 approved MCQs for each of Python, SQL, JavaScript, Data Structures, Machine Learning basics, Docker/DevOps, Git, REST APIs, plus 6 coding problems (Python/JS) with hidden tests. Put in `scripts/seed/questions/*.json`.
- Adaptive selection: start at difficulty 2; correct → +1, wrong → −1 (bounded 1–5); final score weighted by difficulty.
- Timer enforced server-side (`expires_at`); late submissions rejected (status `expired`, partial grading allowed if answers autosaved).
- Anti-abuse: shuffled options, one active assessment per student per skill, rate limit, tab-switch count logged (informational).
- Coding grading: backend → sandbox-runner `POST /run` {language, code, tests}; runner limits: 5 s CPU, 128 MB, no network, no filesystem writes outside tmpfs, output truncated 64 KB; results per test; partial credit = passed/total. Sandbox failure → `grading_failed` + retry.
- Feedback on fail (<`PROFICIENCY_THRESHOLD`): weak_topics (from per-question tags), linked internal electives and external courses; retake locked until feedback viewed + cooldown.

---

## 14. SECURITY, PRIVACY, RELIABILITY

- Argon2id hashing; JWT access 15 min; refresh rotation with reuse detection; httpOnly+Secure+SameSite=Strict cookie; CSRF double-submit for cookie-auth endpoints; CORS allowlist; security headers (CSP, HSTS, X-Frame-Options); request size limits; file-type validation (magic bytes), AV-hook placeholder; NoSQL injection prevention (Pydantic typed inputs, reject `$`-prefixed keys); rate limiting (login 5/min/IP, predictions, uploads).
- Encrypt PII at rest: MongoDB encryption at rest in prod; app-level field encryption (Fernet) for transcript raw text and counselor notes.
- Audit log every: role change, override, catalog change, access grant, model promote/rollback, scraper schedule change, login failures, data export.
- Privacy: students can view all data held (`GET /profile/me/export` JSON) and request deletion (`DELETE /profile/me` → anonymize + delete embeddings); counselor notes marked `counselor_only` never returned to student endpoints (test this).
- Resilience: every AI call wrapped → on failure use **fallbacks**: prediction → last cached prediction with `stale=true`; interests → manual picker; gap → course-title-only mode; recs → last recs or popularity-by-domain; external → cache/search link. User-facing messages per SRS exception flows.
- Idempotency keys on POST /predictions/run, /assessments/submit; Celery tasks `acks_late`, retries with jitter, dead-letter list visible to super admin.

---

## 15. ERROR HANDLING CONTRACT

`AppError(code, http_status, message, details)` subclasses: `ValidationFailed(422), Unauthorized(401), Forbidden(403), NotFound(404), Conflict(409), ProfileIncomplete(409), RateLimited(429), AIUnavailable(503), ExternalProviderError(502), DataInsufficient(422), AccountLocked(423), UploadInvalid(400)`. Global handlers convert to the uniform body, attach `request_id`, never leak stack traces; unhandled → 500 + `error_logs` + alert if rate spikes. Frontend `ErrorBoundary` + toast mapping by `error.code`; retry UI for `AIUnavailable`.

---

## 16. LOGGING & MONITORING

structlog JSON with `request_id`, `user_id`, `role`, latency; redact emails/passwords/tokens. Prometheus metrics: request latency/error rate, AI call latency/failure, Celery queue depth/task failure, scrape success/blocked, prediction count, model version gauge, WS connections. Grafana dashboards JSON provided (API, AI engine, workers, scraper). Alert rules: API 5xx>2% 5 min, AI failures>10%, scrape blocked 3 runs in a row, training failed, queue depth>500.

---

## 17. FRONTEND PAGES (role-gated with `RoleGuard`; responsive; accessible; loading skeletons; empty and error states)

- Public: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/pending-approval`.
- **Student:** `/dashboard` (career cards with confidence + SHAP "why", skill radar, gap summary, next actions, market trend widget, upcoming meeting, unread messages), `/profile` (academic form + transcript upload w/ parsed-row review), `/interests` (free text → suggested chips → confirm; manual picker fallback), `/career` (top-3 details, history timeline), `/skill-gap/:careerId` (heatmap/table, priority, evidence, coverage), `/recommendations` (electives with explanation panel, availability badge, counselor "Approved/Modified/Added" badges, external alternatives drawer), `/assessments` (list, start, runner with timer, autosave, code editor (Monaco), result + feedback), `/market` (trends charts, salaries, emerging skills), `/messages`, `/meetings` (book from slots), `/notifications`, `/settings`.
- **Counselor:** `/counselor` (KPIs, risk queue), `/counselor/students` (filters, at-risk toggle), `/counselor/students/:id` (tabs: Overview, Prediction & Gap, Recommendations & Overrides (approve/modify/add/reject with note), Alignment, Assessments, Notes, Timeline), `/counselor/messages`, `/counselor/meetings` (calendar + availability editor), `/counselor/reports`, `/counselor/batch-analytics`.
- **Admin:** `/admin` (analytics), `/admin/courses` (table, add/edit, bulk import w/ validation preview, availability toggle), `/admin/syllabi` (upload + status pipeline UI), `/admin/domains-skills`, `/admin/questions` (review/approve drafts), `/admin/access` (whitelist, bulk CSV, pending requests), `/admin/assignments` (counselor↔student/batch), `/admin/enrollments` (import).
- **Super Admin:** `/super/models` (versions, metrics charts, retrain, rollback, schedules, live training log stream), `/super/scraper` (schedules, run now, run history, source toggles/health), `/super/system` (health grid, audit logs, error logs, feature flags).
- Global: notification bell (WS live), role-based nav, footer disclaimer "NexCareer provides guidance; it does not guarantee job placement or replace human counselors".
- Auth: access token in memory, refresh via cookie, Axios interceptor with single-flight refresh, redirect on 401, route guards by role, WS ticket flow.

---

## 18. DOCKER & CI

- `docker-compose.yml` with healthchecks and `depends_on: condition: service_healthy`; volumes for mongo, model registry, uploads; internal network for `ai-engine`, `sandbox-runner` (no published ports); `sandbox-runner` with `network_mode: none`-equivalent, `read_only: true`, `cap_drop: [ALL]`, `mem_limit`, `pids_limit`.
- Multi-stage Dockerfiles; non-root users; model weights pre-downloaded at build.
- `make seed` runs: create super admin, seed domains/skills/careers/courses (≥40 NUCES-style CS electives with syllabi text)/question bank/job postings/alumni CSV/demo counselors, students, assignments, sample predictions; `make train` trains initial XGBoost and registers v1.
- CI (GitHub Actions): lint (ruff, mypy, eslint, tsc), unit + integration tests (services via compose), build images, frontend tests, Playwright smoke (login → profile → predict → view recs), fail under 75% backend coverage.

---

## 19. TESTING REQUIREMENTS (must exist and pass)

1. RBAC route-scan test (Section 6) and object-level access tests (student A cannot read student B; counselor cannot read unassigned student; admin cannot create overrides).
2. Auth: domain rejection, whitelist gating, lockout, refresh reuse detection.
3. Prediction: feature parity test (train vs serve produce identical vectors), top-3 sums ≤1, fallback path when AI down.
4. Gap/rec: deterministic fixtures verify formulas in 8.5/8.6; override precedence (9.6).
5. Assessment: grading correctness, timer expiry, cooldown, sandbox escape attempts (network, file write, fork bomb, infinite loop) are contained.
6. Events: `assessment.graded` triggers full recompute chain exactly once (idempotency test).
7. Scraper: parser tests against saved HTML fixtures; blocked-detection; dedupe.
8. External courses: provider down → cache → search link ladder.
9. Retraining: insufficient data abort, worse-model rejection, rollback, atomic hot-swap.
10. Privacy: `counselor_only` notes never leak; export/delete flows.
11. WebSocket: auth ticket, multi-replica fan-out, reconnect.

---

## 20. BUILD ORDER (commit per phase; each phase ends with green tests + working compose)

1. **Scaffold & infra:** repo structure, compose, config, logging, errors, health, CI skeleton.
2. **Auth/RBAC/Access:** users, whitelist, signup requests, JWT+refresh, permission matrix, seed super admin, admin access UI.
3. **Taxonomy & catalog:** domains/skills/careers/courses CRUD, bulk import, syllabus upload → parse → embed (VectorStore both backends).
4. **AI engine core:** embeddings, interest extraction, seed alumni generator, XGBoost train/serve/SHAP, registry; backend `ai_client` with circuit breaker.
5. **Student flow:** profile + transcript parsing, interests, prediction, dashboard.
6. **Market pipeline:** scraper service, sources, snapshot builder, skill extraction, trends API/UI.
7. **Gap + recommendations + external courses:** with explanations, availability handling, fallbacks.
8. **Assessments:** bank, adaptive engine, sandbox, grading, recompute chain.
9. **Counselor module:** assignments, overview, alignment, risk scan, flags, overrides, notes, reports.
10. **Real-time layer:** event bus finalization, notifications, WebSocket, messaging, meeting scheduler + reminders + ICS.
11. **Super Admin AI ops:** retraining pipeline, drift, rollback, schedules, scraper governance UI, audit/error log views.
12. **Hardening:** security headers, rate limits, encryption, privacy export/delete, load test (k6 script: 200 concurrent users, p95 < 800 ms on read endpoints), Grafana dashboards, docs (ARCHITECTURE, API from OpenAPI, RUNBOOK, MODEL_CARDS).

## ACCEPTANCE CRITERIA (system is "done" only when ALL pass)

- `docker compose up` + `make seed` yields a working system with demo accounts for all four roles.
- End-to-end demo script passes: student registers (whitelisted) → uploads transcript → enters interests → gets top-3 career with explanations → gap report → elective recs (one seats-full course shows external alternatives) → takes MCQ + coding assessment → predictions and gaps auto-update → counselor sees a risk flag, messages the student in real time, schedules a meeting, overrides a recommendation → student sees "Modified by counselor" → super admin triggers a scrape and a retrain, new model activates (or is rejected and rolled back) with notifications sent.
- Every SRS use case UC-01…UC-17 maps to at least one route + UI page + test (produce `docs/TRACEABILITY.md` table: UC → routes → pages → tests).
- No endpoint lacks authorization; no secret in repo; all exception flows from the SRS have implemented behavior.
- OpenAPI docs generated and accurate; frontend builds with zero TypeScript errors; backend mypy clean on `core/` and `services/`.

Begin with Phase 1 now. After each phase, print: files created, tests run/passed, and any deviations from this spec with justification.