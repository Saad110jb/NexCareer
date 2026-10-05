# NexCareer — Requirements Traceability Matrix (RTM)

This document maps all Functional Use Cases (UC-01 through UC-17 from the System Requirements Specification) to their corresponding backend routes, frontend views, and automated test suites.

| Use Case | Description | Primary Role | Backend Route(s) | Frontend View(s) / Component(s) | Automated Test Suites |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Student Self-Registration & Whitelist Verification | Student | `POST /api/v1/auth/register` | `Register.tsx`, `AuthModal.tsx` | `test_phase1.py`, `test_auth_service.py` |
| **UC-02** | Secure Authentication & Refresh Token Rotation | All Roles | `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout` | `Login.tsx`, `useAuth.ts` | `test_phase1.py`, `test_phase2.py` |
| **UC-03** | Student Academic Profile Management & Verification | Student | `GET /api/v1/profile/me`, `PUT /api/v1/profile/me` | `ProfilePage.tsx`, `StudentDashboard.tsx` | `test_student_api.py`, `test_profile_service.py` |
| **UC-04** | Transcript Upload, OCR & Course Parsing | Student | `POST /api/v1/profile/me/transcript`, `POST /api/v1/profile/me/transcript/confirm` | `TranscriptUpload.tsx` | `test_transcript_parser.py`, `test_student_api.py` |
| **UC-05** | Student Interest Extraction via AI NLP | Student | `POST /api/v1/interests/extract`, `PUT /api/v1/interests/me` | `InterestSelector.tsx` | `test_student_api.py`, `test_ai_client.py` |
| **UC-06** | AI Career Domain Prediction & SHAP Explainability | Student | `POST /api/v1/predictions/run`, `GET /api/v1/predictions/current`, `GET /api/v1/predictions/history` | `CareerPredictionPage.tsx`, `SHAPExplanation.tsx` | `test_student_api.py`, `ai-engine/engine/tests/test_predict.py` |
| **UC-07** | Automated Skill Gap Analysis & Priority Scoring | Student | `POST /api/v1/learning-paths/gap-analysis`, `GET /api/v1/learning-paths/gap-analysis/current` | `SkillGapPage.tsx`, `GapRadarChart.tsx` | `test_learning_path_service.py` |
| **UC-08** | Elective Recommendations & Learning Roadmap | Student | `POST /api/v1/learning-paths/recommendations/generate`, `GET /api/v1/learning-paths/recommendations/current` | `ElectiveRecommendations.tsx`, `RoadmapView.tsx` | `test_learning_path_service.py`, `StudentPages.test.tsx` |
| **UC-09** | External Learning Course Sourcing & Search | Student | `GET /api/v1/learning-paths/external-courses` | `ExternalCoursesModal.tsx` | `test_learning_path_service.py` |
| **UC-10** | Adaptive Skill Assessments & Question Engine | Student | `POST /api/v1/assessments/start`, `POST /api/v1/assessments/{id}/submit` | `AssessmentTakePage.tsx`, `AssessmentResults.tsx` | `test_assessment_api.py`, `AssessmentPages.test.tsx` |
| **UC-11** | Real-time Job Market Intelligence & Skill Scraper | All / Admin | `GET /api/v1/market/trends`, `GET /api/v1/market/skills/{id}` | `MarketTrendsPage.tsx`, `MarketHeatmap.tsx` | `test_market_api.py`, `AdminPages.test.tsx` |
| **UC-12** | Counselor Student Monitoring & Academic Risk Flags | Counselor | `GET /api/v1/counselor/students`, `POST /api/v1/counselor/students/{id}/flags` | `CounselorDashboard.tsx`, `RiskFlagsList.tsx` | `test_counselor_api.py`, `test_counselor_service.py` |
| **UC-13** | Counselor Recommendation Overrides & ICS Scheduling | Counselor | `POST /api/v1/counselor/students/{id}/overrides`, `POST /api/v1/realtime/meetings/book` | `RecommendationOverrideModal.tsx`, `MeetingScheduler.tsx` | `test_counselor_api.py`, `test_realtime_api.py` |
| **UC-14** | Confidential Counselor Notes (Fernet Encrypted at Rest)| Counselor | `GET /api/v1/counselor/students/{id}/notes`, `POST /api/v1/counselor/students/{id}/notes` | `CounselorNotesView.tsx` | `test_phase12_hardening.py`, `test_counselor_api.py` |
| **UC-15** | Admin University Catalog & Syllabus PDF Parsing | Admin | `POST /api/v1/catalog/courses/bulk`, `POST /api/v1/syllabus/upload` | `AdminCatalogPage.tsx`, `SyllabusManager.tsx` | `test_catalog_api.py`, `test_syllabus_api.py` |
| **UC-16** | Super Admin ML Governance, Retraining & Rollback | Super Admin | `POST /api/v1/superadmin/models/{name}/retrain`, `POST /api/v1/superadmin/models/{name}/rollback` | `SuperAdminModelGov.tsx`, `TrainingRunsTable.tsx` | `test_superadmin.py`, `SuperAdminPages.test.tsx` |
| **UC-17** | Student Data Privacy Export & Account Deletion | Student | `GET /api/v1/profile/me/export`, `DELETE /api/v1/profile/me` | `PrivacySettingsModal.tsx` | `test_phase12_hardening.py` |

---

### Non-Functional Requirements & Security Verifications

- **Security Response Headers (OWASP Top 10)**: CSP, HSTS, X-Content-Type-Options: nosniff, X-Frame-Options: DENY, Referrer-Policy, X-XSS-Protection. Verified in `test_phase12_hardening.py`.
- **NoSQL Operator Injection Mitigation**: Reject query params containing `$` or `.$`. Verified in `test_phase12_hardening.py`.
- **At-Rest Confidentiality**: Symmetric Fernet encryption for confidential counselor notes. Verified in `test_phase12_hardening.py`.
- **Scalability & Load**: k6 script in `infra/k6/load_test.js` validating 200 concurrent VUs with p95 < 800ms.
- **Observability**: Prometheus scraping (`backend`, `ai-engine`), alert rules (`infra/prometheus/alert_rules.yml`), and Grafana dashboards (`api_overview.json`, `ai_engine.json`, `workers.json`, `scraper.json`).
