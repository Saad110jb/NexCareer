# NexCareer API Reference Manual

Interactive OpenAPI Documentation:
- **Swagger UI**: `/docs`
- **ReDoc**: `/redoc`

All endpoints are prefixed with `/api/v1`.

---

## 1. Authentication & Session (`/auth`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Register student (must exist in whitelist). | Public |
| `POST` | `/auth/login` | Authenticate with email/password; returns access token & sets refresh cookie. | Public |
| `POST` | `/auth/refresh` | Rotate refresh token and issue new access token. | Cookie / Bearer |
| `POST` | `/auth/logout` | Revoke current refresh token family. | Authenticated |
| `GET` | `/auth/me` | Fetch active user credentials and assigned role. | Authenticated |

---

## 2. Student Profile & Privacy (`/profile`, `/interests`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/profile/me` | Retrieve student profile and completeness score. | Student |
| `PUT` | `/profile/me` | Update student academic attributes and skills. | Student |
| `POST` | `/profile/me/transcript` | Upload PDF transcript for OCR parsing. | Student |
| `POST` | `/profile/me/transcript/confirm` | Confirm parsed courses and commit to profile. | Student |
| `POST` | `/interests/extract` | Extract interest domains from text via AI NLP. | Student |
| `PUT` | `/interests/me` | Save confirmed interest tags. | Student |
| `GET` | `/profile/me/export` | **Privacy**: Export full student profile, history, and audit log. | Student |
| `DELETE` | `/profile/me` | **Privacy**: Anonymize student account and purge profiles. | Student |

---

## 3. Career Predictions & Learning Paths (`/predictions`, `/learning-paths`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/predictions/run` | Execute career prediction pipeline (guarded by 60% completeness). | Student |
| `GET` | `/predictions/current` | Retrieve current prediction with SHAP explanations. | Student |
| `GET` | `/predictions/history` | List historical prediction snapshots. | Student |
| `POST` | `/learning-paths/gap-analysis` | Generate skill gap report for target role. | Student |
| `GET` | `/learning-paths/gap-analysis/current`| Get active skill gap report. | Student |
| `POST` | `/learning-paths/recommendations/generate` | Generate elective course recommendations. | Student |
| `GET` | `/learning-paths/recommendations/current` | Get active elective recommendations with counselor overrides. | Student |
| `GET` | `/learning-paths/external-courses` | Query external courses (Coursera, edX, YouTube). | Student |

---

## 4. Skill Assessments (`/assessments`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/assessments/start` | Initialize assessment for target skill. | Student |
| `POST` | `/assessments/{id}/submit` | Submit answers for grading; updates verified skills. | Student |
| `GET` | `/assessments/{id}` | Retrieve completed assessment results. | Student |

---

## 5. Counselor Management (`/counselor`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/counselor/students` | List assigned caseload students with filters. | Counselor |
| `GET` | `/counselor/students/{id}/overview` | Comprehensive 360-degree student overview. | Counselor |
| `GET` | `/counselor/students/{id}/alignment` | Curriculum-to-career alignment analysis. | Counselor |
| `GET` | `/counselor/risk-flags` | List open academic and engagement risk flags. | Counselor |
| `POST` | `/counselor/students/{id}/flags` | Create manual risk flag on student. | Counselor |
| `POST` | `/counselor/risk-scan/{id}` | Trigger automated risk flag scan. | Counselor |
| `POST` | `/counselor/students/{id}/overrides` | Apply counselor override on AI recommendation. | Counselor |
| `GET` | `/counselor/students/{id}/notes` | List student notes (decrypted for counselor). | Counselor |
| `POST` | `/counselor/students/{id}/notes` | Add note (encrypted at rest if `counselor_only`). | Counselor |
| `POST` | `/counselor/reports` | Queue bulk student progress PDF/CSV report. | Counselor |
| `GET` | `/counselor/reports/{id}/download` | Download completed report artifact. | Counselor |

---

## 6. Real-time Communication & Meetings (`/realtime`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/realtime/ws-ticket` | Mint single-use WebSocket authentication ticket. | Authenticated |
| `GET` | `/realtime/notifications` | List user notifications with read status. | Authenticated |
| `PATCH` | `/realtime/notifications/{id}/read` | Mark notification as read. | Authenticated |
| `GET` | `/realtime/messages/{student_id}` | Fetch sanitized chat history between student and counselor. | Authenticated |
| `POST` | `/realtime/messages` | Send message (HTML sanitized and relationship validated). | Authenticated |
| `GET` | `/realtime/meetings/slots` | Fetch counselor availability slots without conflicts. | Authenticated |
| `POST` | `/realtime/meetings/book` | Schedule meeting and generate ICS calendar invitation. | Authenticated |

---

## 7. Admin & Catalog Management (`/catalog`, `/syllabus`, `/access`, `/market`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/catalog/courses` | List university course catalog with prerequisites. | Admin / Counselor |
| `POST` | `/catalog/courses` | Create new course entry. | Admin |
| `POST` | `/catalog/courses/bulk` | Bulk import courses via CSV with dry-run support. | Admin |
| `POST` | `/syllabus/upload` | Upload course syllabus PDF for OCR skill extraction. | Admin |
| `POST` | `/access/whitelist` | Add student/faculty identifier to registration whitelist. | Admin |
| `GET` | `/market/trends` | Aggregated market skill trends and demand index. | Authenticated |

---

## 8. Super Admin AI Ops & System Governance (`/superadmin`)

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/superadmin/models` | List registered AI models and active versions. | Super Admin |
| `POST` | `/superadmin/models/{name}/retrain` | Trigger retraining pipeline run. | Super Admin |
| `POST` | `/superadmin/models/{name}/rollback` | Rollback active model to previous version. | Super Admin |
| `GET` | `/superadmin/scrapers/runs` | Inspect market scraper runs and extraction metrics. | Super Admin |
| `POST` | `/superadmin/scrapers/run-now` | Trigger on-demand scraper run. | Super Admin |
| `GET` | `/superadmin/system/health` | Comprehensive multi-service health status. | Super Admin |
| `GET` | `/superadmin/system/audit-logs` | Paginated immutable audit trail. | Super Admin |
| `GET` | `/superadmin/system/feature-flags` | List system feature flags. | Super Admin |
| `PUT` | `/superadmin/system/feature-flags/{key}` | Toggle feature flag status. | Super Admin |
