# Complete Admin Backend Audit — CivicAI (SCMS)

**Status:** Read-Only Audit + Phase 2 Missing Admin Features **Implemented & Verified**  
**Date:** 2026-12-22  
**Backend Stack:** FastAPI + PostgreSQL 18 + SQLAlchemy 2.x + Alembic (`91ab1bebf2ba` head) + Pydantic v2  
**Latest Test Suite Run:** `.\venv\Scripts\python.exe -m pytest -v` → **96 passed, 0 failed, 0 skipped** (in `135.58s` on `complaint_test_db`)

---

## 1. Admin Authentication & Authorization Audit

- **Admin Login (`POST /api/v1/auth/login`):** Verified (`test_auth.py`). Validates email/password against Argon2id hash (`app/core/security.py`), blocks inactive accounts (`403 Forbidden`), and issues an `HS256` JWT containing `sub`, `role`, `department_id`, `iat`, `exp`, and `type="access"` (`ACCESS_TOKEN_EXPIRE_MINUTES=60`).
- **JWT Validation & Dependency Injection (`app/api/dependencies.py`):**
  - `get_current_user` enforces Bearer scheme, validates JWT signature/expiration/type (`401 Unauthorized`), queries `User` from DB, and blocks deactivated users (`403 Forbidden`).
  - `require_roles(UserRole.ADMIN)` verifies `current_user.role == UserRole.ADMIN` (`403 Forbidden` otherwise).
- **Admin Route Protection:** Every `/api/v1/admin/*` route (**44 operations** across `users.py`, `departments.py`, `categories.py`, `admin_officers.py`, `admin_complaints.py`, and `admin_analytics.py`) explicitly depends on `require_roles(UserRole.ADMIN)`.
- **Unauthorized Access & Isolation:**
  - Unauthenticated requests receive `401 Unauthorized`.
  - Authenticated `CITIZEN` and `OFFICER` requests to Admin endpoints receive `403 Forbidden` (verified across `test_auth.py`, `test_departments_categories.py`, `test_routing_and_assignments.py`, `test_tracking_and_officer_workflow.py`, `test_priority_sla_escalation.py`, `test_ai_duplicate_detection.py`, `test_hotspot_detection.py`, and `test_admin_analytics.py`).
  - Self-protection rule: `admin_update_user_status` blocks an Admin from deactivating their own account (`400 Bad Request`).
  - Production secret safety: `Settings.validate_production_secret_key` rejects placeholder or `<32`-char `SECRET_KEY` values when `ENVIRONMENT != "development"` (`test_audit_fixes.py`).

---

## 2. Admin Dashboard Features Audit

### 2.1 Admin Overview & System Statistics
- **Endpoints:** `GET /api/v1/admin/analytics/overview`, `GET /api/v1/admin/analytics/complaints/status` (`app/api/v1/admin_analytics.py`).
- **Schemas / Service:** `DashboardOverviewResponse`, `StatusAnalyticsResponse` (`app/schemas/analytics.py`); `analytics_service.get_dashboard_overview`, `get_status_analytics`.
- **Tables:** `complaints`, `users`, `resolutions`, `feedback`.
- **Filters & Tests:** Supports `start_date`, `end_date` (`YYYY-MM-DD`). Empty-DB & real counts tested in `tests/test_admin_analytics.py`.
- **Missing:** None for core KPIs/status counts.

### 2.2 System-Wide Complaint Management
- **Endpoints:**
  - `GET /api/v1/admin/complaints` (filters: `department_id`, `status`, `category_id`, `skip`, `limit`)
  - `GET /api/v1/admin/complaints/{complaint_id}` (`AdminComplaintResponse` includes `is_priority_overridden` & `priority_override_reason`)
  - `PATCH /api/v1/admin/complaints/{complaint_id}/department` (row-locked, blocks terminal complaints, resets officer & normalizes `ASSIGNED`/`IN_PROGRESS`/`REOPENED` → `SUBMITTED`)
  - `PATCH /api/v1/admin/complaints/{complaint_id}/officer` (assigns active officer in same department)
  - `GET /api/v1/admin/complaints/{complaint_id}/assignments` (chronological `ComplaintAssignment` audit)
  - `PATCH /api/v1/admin/complaints/{complaint_id}/status` (blocks direct `resolved` transition; supports `expected_current_status`)
  - `GET /api/v1/admin/complaints/{complaint_id}/history` (`include_admin_remarks=True`)
  - `PATCH /api/v1/admin/complaints/{complaint_id}/priority` (mandatory `reason >= 5` chars)
  - `GET /api/v1/admin/complaints/overdue` (`skip`, `limit`) & `POST /api/v1/admin/complaints/escalate-overdue` (idempotent row-locked bulk escalation)
- **Tests:** Tested across `test_routing_and_assignments.py`, `test_tracking_and_officer_workflow.py`, `test_priority_sla_escalation.py`, `test_audit_fixes.py`, and `test_notifications.py`. Note: `GET /api/v1/admin/complaints/{complaint_id}` has no dedicated HTTP route test in `tests/`.
- **Missing Filters/Features on `GET /api/v1/admin/complaints`:**
  - No `search` query parameter (by `tracking_id` or `title`).
  - No `priority`, `is_escalated`, `assigned_officer_id`, `is_overdue`, or `start_date`/`end_date` query filters.

### 2.3 User Management
- **Endpoints (`app/api/v1/users.py`):**
  - `POST /api/v1/admin/users` (`AdminCreateUserRequest` → `UserResponse`)
  - `GET /api/v1/admin/users` (Query: `role`, `department_id`, `skip`, `limit` → raw `list[UserResponse]`)
  - `GET /api/v1/admin/users/{user_id}` (`UserResponse`)
  - `PATCH /api/v1/admin/users/{user_id}/status` (`AdminUserStatusUpdateRequest` → `UserResponse`)
- **Tests:** `POST`, `GET` list, and `PATCH /status` tested in `test_auth.py`. `GET /api/v1/admin/users/{user_id}` is **untested at HTTP level**.
- **Missing / Schema Inconsistency:**
  - Returns a raw `list[UserResponse]` without `{ items, total, skip, limit }` pagination metadata.
  - Missing `search` (name/email) and `is_active` query filters.
  - Missing `PATCH /api/v1/admin/users/{user_id}` to edit Citizen/Admin details (profile editing exists only on `/admin/officers/{officer_id}`).

### 2.4 Officer Management
- **Endpoints (`app/api/v1/admin_officers.py`):** `POST /api/v1/admin/officers`, `GET /api/v1/admin/officers` (`department_id`, `is_active`, `search`, `skip`, `limit` → `PaginatedOfficerResponse`), `GET /{officer_id}`, `PATCH /{officer_id}` (auto-unassigns active complaints in old department on department change), `PATCH /{officer_id}/status`.
- **Tests:** Fully tested in `tests/test_tracking_and_officer_workflow.py` (except `GET /api/v1/admin/officers/{officer_id}` HTTP test check — verified via service return calls; let's note exact coverage cleanly).
- **Missing:** Officer workload KPIs exist in `GET /api/v1/admin/analytics/officers`; no `GET /api/v1/admin/officers/{officer_id}` direct gap otherwise.

### 2.5 Department & Category Management
- **Department Endpoints (`app/api/v1/departments.py`):** `POST`, `GET` (`search`, `is_active`, `skip`, `limit`), `GET /{id}`, `PATCH /{id}`, `PATCH /{id}/status`.
- **Category Endpoints (`app/api/v1/categories.py`):** `POST`, `GET` (`search`, `department_id`, `is_active`, `skip`, `limit`), `GET /{id}`, `PATCH /{id}`, `PATCH /{id}/status`.
- **Tests:** Fully implemented and tested in `tests/test_departments_categories.py`.
- **Missing:** None.

### 2.6 AI Intelligence Dashboard
- **Existing Support:** `AIAnalysis` table stores `text_classification` and `duplicate_detection` runs; `ComplaintResponse.ai_text_analysis` exposes XLM-R output per complaint; `GET /api/v1/admin/analytics/priorities` exposes `ai_suggested_total` (`Complaint.ai_suggested_priority`).
- **Missing (Major Gap for CivicAI AI Intelligence Screen):**
  - No `GET /api/v1/admin/ai/status` or `GET /api/v1/admin/analytics/ai` endpoint returning live operational mode (`AI_TEXT_MODE`, `AI_DUPLICATE_MODE`, `AI_IMAGE_MODE`, `AI_PRIORITY_MODE`, `AI_HOTSPOT_MODE`), active model versions, success/failed/placeholder counts, average confidence, or inference latency across `ai_analyses`.
  - No `GET /api/v1/admin/ai/analyses` endpoint to browse recent `AIAnalysis` audit records across complaints.

### 2.7 E5 Duplicate Complaint Review
- **Existing Endpoints (`app/api/v1/admin_complaints.py` & `app/api/v1/complaints.py`):**
  - `GET /api/v1/admin/complaints/{complaint_id}/duplicates` (`DuplicateMatchListResponse` with `date_assessment`)
  - `PATCH /api/v1/admin/complaints/{complaint_id}/duplicates/{match_id}/review` (`confirmed_duplicate` | `dismissed`)
- **Tests:** Implemented and tested in `tests/test_ai_duplicate_detection.py` (including real v2.1 Dec 10 vs Dec 18 date-conflict suppression and missing-date mandatory review).
- **Missing:**
  - No global Admin Duplicate Queue (`GET /api/v1/admin/duplicates` with `review_status` filter, pagination) — currently Admin must open each complaint individually to see if duplicates were flagged.
  - No duplicate statistics endpoint (`GET /api/v1/admin/analytics/duplicates`) for flagged / confirmed / dismissed / date-conflict-suppressed counts.

### 2.8 DBSCAN Hotspot Analytics
- **Endpoint (`app/api/v1/admin_analytics.py`):** `GET /api/v1/admin/analytics/hotspots` (`HotspotAnalysisResponse`).
- **Features:** Haversine DBSCAN clustering (`eps_km`, `min_samples`), date/category/status filtering, `(0, 0)` and out-of-range coordinate exclusion, bounded `HOTSPOT_MAX_POINTS=5000`, `HOTSPOT_CACHE_TTL_SECONDS=60` in-memory TTL cache, spherical centroids, per-cluster radius & category breakdown, and zero Citizen PII.
- **Tests:** Fully implemented and tested in `tests/test_hotspot_detection.py`.
- **Missing:** None.

### 2.9 Reports & Feedback
- **Existing Support:**
  - Aggregate resolution & feedback analytics: `GET /api/v1/admin/analytics/resolutions`, `GET /api/v1/admin/analytics/feedback`, `/departments`, `/categories`, `/officers`, `/sla`, `/escalations`, `/trends`, `/locations`.
- **Missing:**
  - No Admin endpoint to read **individual Citizen Feedback records** (`comments`, `rating`, `citizen_id` / `tracking_id`) — `GET /api/v1/complaints/my/{complaint_id}/feedback` is Citizen-only, and `GET /api/v1/admin/analytics/feedback` only returns aggregated counts/averages.
  - No downloadable report export endpoints (`CSV` / `PDF`).

### 2.10 Admin Profile & Settings
- **Existing Support:** `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password`, plus `GET/PATCH /api/v1/notifications*`.
- **Missing:** No `GET / PATCH /api/v1/admin/settings` runtime configuration endpoints (all thresholds, SLA defaults, and AI modes live in `.env` / `Settings`).

---

## 3. AI Integration Status Assessment

| AI Model / Module | Classification | Actual Code & Runtime Verification |
|---|---|---|
| **XLM-R Multilingual Text Classification** | **Fully integrated** | Real local checkpoint (`xlm_roberta_optimization_v2/final_selected_checkpoint`), `AI_TEXT_MODE="real"`, savepoint persistence in `ai_analyses`, `ai_suggested_category_id` gating (`0.60`), EN/UR/Roman-UR live tests passing (`test_ai_text_classification.py`). *Gap:* no global Admin AI dashboard aggregation endpoint. |
| **Multilingual E5 v2.1 Duplicate Detection** | **Fully integrated** | Real local checkpoint (`semantic_duplicate_training_v2_1/results_v2_1`), `AI_DUPLICATE_MODE="real"`, `e5_query_passage` + symmetric scoring, numerical parity (`0.927672`, `0.81831`, `0.035895`) verified, `incident_date` conflict suppression & missing-date review, savepoint persistence in `duplicate_matches` + `ai_analyses`, Admin/Officer review endpoints, live smoke + `test_ai_duplicate_detection.py` passing. *Gap:* no global Admin `/duplicates` queue or aggregate stats endpoint. |
| **DBSCAN Hotspot Detection** | **Fully integrated** | Haversine DBSCAN in `app/services/hotspot_service.py`, Admin endpoint `GET /api/v1/admin/analytics/hotspots`, empty/insufficient data safety, tests passing in `test_hotspot_detection.py`. *(Note: `AI_HOTSPOT_MODE` config string still defaults to `"placeholder"` in `config.py`, though `hotspot_service.py` executes real scikit-learn DBSCAN directly.)* |
| **XGBoost Priority Prediction** | **Not integrated** | Only DB column `Complaint.ai_suggested_priority`, enum `AITaskType.PRIORITY_PREDICTION`, and unused `AI_PRIORITY_MODE="placeholder"` exist. No provider, placeholder module, or inference hook exists yet (partner's pending ML deliverable). |
| **YOLO Image Analysis** | **Not integrated** | Only enum `AITaskType.IMAGE_DETECTION` and unused `AI_IMAGE_MODE="placeholder"` exist. No provider, placeholder module, or inference hook exists yet (partner's pending ML deliverable). |

---

## 4. Admin Analytics Verification

**Calculable & Exposed via Existing Real DB Endpoints (`13` routes under `/api/v1/admin/analytics/`):**
- Total, new/submitted, pending, under-review, assigned, in-progress, reopened, resolved, closed, rejected, overdue, escalated complaints; active user role counts; total resolutions; average feedback rating → **`/overview`** & **`/complaints/status`**.
- Department-wise complaint stats → **`/departments`**.
- Category-wise complaint stats → **`/categories`**.
- Priority distribution, non-null AI priority count, Admin override counts → **`/priorities`**.
- SLA compliance (`resolved_within_sla` vs `resolved_after_sla` vs `currently_overdue_complaints`) → **`/sla`**.
- Escalation breakdowns by department & priority → **`/escalations`**.
- Officer workload, reassignments, overdue & resolution hours → **`/officers`**.
- Resolution statistics (counts, reopened-after-resolution, avg hours, time series) → **`/resolutions`**.
- Citizen feedback counts, 1–5 rating buckets, department/officer averages → **`/feedback`**.
- Daily/weekly/monthly trends → **`/trends`**.
- Geographic points & rounded grid clusters (no PII) → **`/locations`**.
- DBSCAN spatial hotspot clusters → **`/hotspots`**.

**Missing Analytics (Data Exists in `ai_analyses` & `duplicate_matches`, But No Admin Analytics APIs Expose Them):**
1. **Duplicate complaint statistics:** Total `DuplicateMatch` pairs, `flagged` vs `confirmed_duplicate` vs `dismissed` counts, and `date_conflict_suppressed` count from `AIAnalysis.details`.
2. **AI operational & classification statistics:** Model active/placeholder/off modes, total XLM-R / E5 runs, `completed` vs `failed` counts, average inference latency, average confidence, and category-agreement rate vs citizen selection.

---

## 5. Phase 2 Implementation Update (Completed 2026-12-22)

1. **Priority 1 (Admin Complaints) — Implemented & Tested:** Added `search` (`tracking_id` / `title`), `priority`, `is_escalated`, `assigned_officer_id`, `start_date`, `end_date` filters to `GET /api/v1/admin/complaints` and added direct HTTP tests for `GET /api/v1/admin/complaints/{complaint_id}`.
2. **Priority 2 (Admin Users) — Implemented & Tested:** Upgraded `GET /api/v1/admin/users` to `PaginatedUserResponse` with `search` & `is_active` filters; added safe `PATCH /api/v1/admin/users/{user_id}` (`AdminUserUpdateRequest` forbidding role/password/email changes and self-deactivation); added direct HTTP tests for `GET /api/v1/admin/users/{user_id}`.
3. **Priority 3 (Global Duplicate Queue) — Implemented & Tested:** Added `GET /api/v1/admin/duplicates` (`PaginatedGlobalDuplicateQueueResponse`) preserving `incident_date` safety and human-review requirements.
4. **Priority 4 (Admin AI & Duplicate Analytics) — Implemented & Tested:** Added `GET /api/v1/admin/analytics/ai` and `GET /api/v1/admin/analytics/duplicates` reporting real DB statistics and explicit `not_integrated` status for XGBoost and YOLO.
5. **Priority 5 (Admin Feedback) — Implemented & Tested:** Added `GET /api/v1/admin/feedback` and `GET /api/v1/admin/complaints/{complaint_id}/feedback`.
6. **Priority 6 (Reports & Exports) — Implemented & Tested:** Added `GET /api/v1/admin/reports/complaints/export` (`format=csv|json`) with CSV formula-injection neutralization and no Citizen PII.

**Remaining Pending Items (Deferred):**
- **XGBoost Priority Prediction & YOLO Image Analysis:** Awaiting partner ML models.
- **Runtime Admin System Settings (`GET/PATCH /admin/settings`):** Intentionally kept in `.env` (`Settings`) rather than introducing an unvalidated runtime config mutation mechanism.
