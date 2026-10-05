# NexCareer Operational Runbook

This guide covers common operations, deployment checks, troubleshooting, and maintenance tasks for NexCareer.

---

## 1. Local Development & Verification

### Prerequisites
- Python 3.11+
- Node.js 18+ & npm
- MongoDB 7 & Redis 7 (or run in `LOCAL_DEV=true` mode)

### Running Services Locally
```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows (or source .venv/bin/activate on Linux/Mac)
pip install -e .
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# AI Engine
cd ../ai-engine
uvicorn engine.main:app --host 0.0.0.0 --port 8001 --reload

# Frontend
cd ../frontend
npm install
npm run dev
```

### Running Test Suites
```bash
# Backend pytest suite (94 tests)
backend\.venv\Scripts\python.exe -m pytest backend/app/tests/ -v --tb=short

# AI Engine pytest suite (23 tests)
backend\.venv\Scripts\python.exe -m pytest ai-engine/engine/tests/ -v --tb=short

# Frontend Vitest suite (18 tests)
npm test

# Type-checking & Linting
backend\.venv\Scripts\python.exe -m mypy backend/app/core backend/app/services
backend\.venv\Scripts\python.exe -m ruff check backend/app
npm run lint
npm run build
```

---

## 2. Health & Readiness Monitoring

| Component | Target URL | Expected Status | Description |
| :--- | :--- | :--- | :--- |
| **API Liveness** | `GET /api/v1/health/live` | `200 OK` | Process running and responsive. |
| **API Readiness** | `GET /api/v1/health/ready` | `200 OK` | Connected to MongoDB and Redis. |
| **AI Engine** | `GET /healthz` | `200 OK` | Internal inference microservice up. |
| **System Health** | `GET /api/v1/superadmin/system/health` | `200 OK` | Multi-service grid health. |

---

## 3. Observability & Alerting

### Prometheus Metrics
- Endpoint: `GET /metrics` (protected by internal network verification in production).
- Configuration: `infra/prometheus/prometheus.yml`.
- Alert Rules: `infra/prometheus/alert_rules.yml`.
  - `BackendDown`: Triggered if backend is unreachable for > 1 min.
  - `AIEngineDown`: Triggered if AI engine is unreachable for > 1 min.
  - `HighHttpErrorRate`: Triggered if 5xx errors exceed 5% over 3 min.
  - `HighP95Latency`: Triggered if p95 response time exceeds 800ms over 5 min.
  - `HighCeleryTaskFailures`: Triggered if background task failure rate exceeds 5%.

### Grafana Dashboards (`infra/grafana/dashboards/`)
- `api_overview.json`: API request rate, p95 latency, 5xx rate, active WebSockets.
- `ai_engine.json`: Inference throughput, p95/p99 latency, model execution rate.
- `workers.json`: Celery task throughput, failure rates, queue backlog.
- `scraper.json`: Scraper runs, skills extracted, deduplication ratios.

---

## 4. Load Testing (k6)

Run the automated load test script with 200 concurrent virtual users:
```bash
k6 run infra/k6/load_test.js
```
**SLA Thresholds**:
- `http_req_duration`: p95 < 800ms.
- `http_req_failed`: error rate < 1%.

---

## 5. Security & Incident Response

### Counselor Notes Encryption Key Rotation
Fernet symmetric keys are derived deterministically from `JWT_SECRET`. To rotate encryption keys:
1. Schedule maintenance window.
2. Run database migration script to read and re-encrypt all `student_notes` where `visibility == "counselor_only"`.
3. Update `JWT_SECRET` in environment variables and restart backend workers.

### Handling Security Incidents
- **Brute force logins**: Rate-limited at 5 attempts per minute per IP. Account is locked with HTTP 423 upon exceeding limit.
- **Operator injection attempts**: Automatically rejected by `NoSQLSanitizerMiddleware` with HTTP 422.
- **GDPR / Privacy requests**:
  - Export: `GET /api/v1/profile/me/export` (logged under `data.exported`).
  - Account deletion: `DELETE /api/v1/profile/me` (anonymized, profile deleted, logged under `profile.deleted_and_anonymized`).
