# SCMS Frontend Developer Technical Handoff Guide

**System:** AI-Powered Smart Citizen Complaint Management System (SCMS)  
**Backend Stack:** FastAPI + PostgreSQL 18 + SQLAlchemy 2.x + Alembic (`91ab1bebf2ba` head) + Pydantic v2  
**OpenAPI Specification:** [openapi.json](./openapi.json) (`73` unique paths, `83` HTTP operations)  
**Full Endpoint Table:** [API_ENDPOINT_REFERENCE.md](./API_ENDPOINT_REFERENCE.md)

> This document is written strictly from verified backend source code (`app/`). Every feature is explicitly labeled **IMPLEMENTED**, **PLACEHOLDER**, or **NOT IMPLEMENTED**.

---

## 1. Project Architecture

- **Framework & Server:** Python 3.12, FastAPI, Uvicorn (`uvicorn app.main:app --reload`).
- **Database:** PostgreSQL 18 with SQLAlchemy 2.x ORM (`12` domain tables) managed by Alembic migrations (`91ab1bebf2ba (head)`).
- **Authentication & RBAC:** Stateless HTTP Bearer JWT (`HS256`, default expiration `60` minutes) paired with server-side Argon2id (`pwdlib`) password hashing and dependency-injected role enforcement (`get_current_user` & `require_roles(...)`).
- **Directory Layout:**
  - `app/main.py` — App initialization, CORS middleware, lifespan upload directory creation, root `/` route.
  - `app/core/` — Settings (`config.py`), DB session (`database.py`), JSON exception handlers (`exceptions.py`), logging (`logging_config.py`), JWT/Argon2 (`security.py`).
  - `app/models/` — 12 SQLAlchemy ORM tables + enums (`enums.py`).
  - `app/schemas/` — Pydantic v2 request/response schemas (`extra="forbid"` on request inputs).
  - `app/services/` — Domain logic (`auth_service`, `complaint_service`, `routing_service`, `workflow_service`, `sla_service`, `resolution_service`, `feedback_service`, `image_service`, `storage_service`, `notification_service`, `analytics_service`, `hotspot_service`, `ai_text_service`, `ai_duplicate_service`).
  - `app/api/v1/` — Versioned FastAPI routers mounted at `/api/v1`.
  - `app/ai/` — Placeholder & real local-inference modules for XLM-RoBERTa text classification and Sentence Transformer v2.1 duplicate detection.

---

## 2. User Roles and Permissions

Role values returned in `user.role` (`UserRole` enum): `"citizen"`, `"officer"`, `"admin"`.

| Role | Account Creation | Permissions | Explicit Restrictions |
|---|---|---|---|
| **Citizen** (`citizen`) | Public `POST /api/v1/auth/register` or Admin `POST /api/v1/admin/users` | Submit complaints, upload complaint images (up to 5), view/track own complaints (`/my*`, `/track/{tracking_id}`), view resolutions & evidence for own complaints, submit 1–5 feedback per resolution, reopen own `resolved` complaints, read active departments/categories, manage own profile & notifications. | Cannot register as Officer/Admin; cannot view other citizens' complaints (`404`); cannot view/review AI duplicate matches (`403`); cannot view `priority_override_reason` or Admin override remarks; cannot access Officer or Admin endpoints. |
| **Officer** (`officer`) | Created by Admin (`POST /api/v1/admin/officers` or `/admin/users`, requires `department_id`) | View department complaints (`/department*`) & directly assigned complaints (`/assigned*`), update status (`under_review`, `in_progress`, `rejected_by_officer`) on assigned complaints, submit formal resolutions (`POST /complaints/assigned/{id}/resolve`) + evidence images, view/download images & view/review AI duplicate suggestions (`/department/{id}/duplicates*`) for own department, manage own profile & notifications. | Cannot view or modify complaints outside own `department_id` (`403`); cannot update status or resolve complaints not assigned to self (`403`); cannot view `priority_override_reason` or Admin override remarks; cannot self-assign complaints or view individual citizen feedback. |
| **Admin** (`admin`) | Seeded or created by another Admin (`POST /api/v1/admin/users`) | Full cross-department oversight (`/admin/complaints*`), assign/reassign departments & officers, override priority with mandatory reason, view overdue queue & trigger bulk escalation, CRUD + status toggles for Departments, Categories, Officers, and Users, close `resolved` complaints, view & review AI duplicate matches (`/admin/complaints/{id}/duplicates*`), access all 13 Admin Analytics + DBSCAN Hotspot endpoints, manage own notifications. | Cannot submit citizen complaints or citizen feedback (`403`); cannot bypass formal `Resolution` creation via generic `PATCH /status` (`status="resolved"` returns `400`). |

---

## 3. Authentication

- **Register (Citizen Only — IMPLEMENTED):** `POST /api/v1/auth/register` (`201 Created`). Public registration always assigns `role="citizen"`. Rejects unknown fields (`extra="forbid"`). Returns `409 Conflict` if email already exists.
- **Login (IMPLEMENTED):** `POST /api/v1/auth/login` (`200 OK`) with `{ "email", "password" }`.
  - Returns `{ "access_token", "token_type": "bearer", "expires_in_minutes": 60, "user": { ... } }`.
  - Returns `401` on wrong email/password; `403` if account is deactivated (`is_active=false`).
- **Session Hydration & Profile (IMPLEMENTED):**
  - `GET /api/v1/auth/me` — Validates Bearer JWT and returns current `UserResponse`.
  - `PATCH /api/v1/auth/me` — Updates `full_name`, `phone`, `address`.
  - `POST /api/v1/auth/change-password` — Requires `current_password` and `new_password` (min 8 chars).
- **Sending Credentials:** Attach `Authorization: Bearer <access_token>` to all protected requests.
- **Logout & Expired/Unauthorized Sessions:**
  - **NOT IMPLEMENTED:** No backend `/logout` token-revocation endpoint, no refresh tokens, and no forgot-password/email-reset endpoint exist.
  - On frontend Logout, delete the stored JWT cleanly from client state/storage. On any `401 Unauthorized` response, clear auth state and redirect to `/login`.

---

## 4. Complaint Management

### Complaint Categories (Seeded & Configurable — IMPLEMENTED)
Categories are stored in PostgreSQL (`categories` table) and fetched dynamically via `GET /api/v1/categories` (authenticated). The 8 seeded categories are:
`Roads`, `Garbage`, `Water`, `Sewerage`, `Streetlights`, `Electricity`, `Public Safety`, `Other`.  
*Never hardcode category IDs or department mappings in the frontend.*

### Complaint Creation (`POST /api/v1/complaints` — IMPLEMENTED)
- **Role:** `citizen` only.
- **Required fields:**
  - `title` (`string`, trimmed min `5`, max `200`)
  - `description` (`string`, trimmed min `10`, max `5000`)
  - `category_id` (`integer > 0`, must be active with an active `default_department`)
  - `latitude` (`float` in `[-90, 90]`, finite, non-boolean)
  - `longitude` (`float` in `[-180, 180]`, finite, non-boolean)
- **Optional fields:**
  - `address_text` (`string | null`, max `255`)
  - `incident_date` (`YYYY-MM-DD | null`, validated not in the future UTC; kept strictly separate from `created_at` submission timestamp; safe to omit for backward compatibility)
- **Do NOT send:** `status`, `citizen_id`, `department_id`, `tracking_id`, `final_priority` (`extra="forbid"` causes `422`).
- **Auto-calculated by backend:** `tracking_id` (`SCMS-YYYY-XXXXXXXX`), `department_id` (via category rule), `due_at` (`created_at + category.default_sla_hours`), `final_priority` (`"medium"`), `ai_text_analysis`, and duplicate detection.

**Example Request:**
```json
{
  "title": "Sewer blockage outside Madina Medical Store",
  "description": "Manhole overflowing on Link Road causing sewage accumulation.",
  "category_id": 4,
  "latitude": 33.6844,
  "longitude": 73.0479,
  "address_text": "Link Road, outside Madina Medical Store",
  "incident_date": "2026-12-10"
}
```
**Example Response (`201 Created`):**
```json
{
  "id": 42,
  "tracking_id": "SCMS-2026-8F4A21C9",
  "citizen_id": 7,
  "category_id": 4,
  "category": { "id": 4, "name": "Sewerage", "slug": "sewerage" },
  "department_id": 4,
  "department": { "id": 4, "name": "Sewerage & Sanitation Department", "code": "SAN", "is_active": true },
  "assigned_officer_id": null,
  "assigned_officer": null,
  "title": "Sewer blockage outside Madina Medical Store",
  "description": "Manhole overflowing on Link Road causing sewage accumulation.",
  "latitude": 33.6844,
  "longitude": 73.0479,
  "address_text": "Link Road, outside Madina Medical Store",
  "incident_date": "2026-12-10",
  "status": "submitted",
  "ai_suggested_category_id": 4,
  "final_priority": "medium",
  "ai_suggested_priority": null,
  "due_at": "2026-12-22T04:10:00Z",
  "is_escalated": false,
  "escalated_at": null,
  "images": [],
  "created_at": "2026-12-20T11:10:00Z",
  "updated_at": "2026-12-20T11:10:00Z",
  "ai_text_analysis": {
    "id": 84,
    "task_type": "text_classification",
    "model_name": "xlm-roberta-base-scms",
    "model_version": "exp03_lr3e5_wd001_s42_s1024",
    "is_placeholder": false,
    "status": "completed",
    "predicted_label": "Sewerage",
    "confidence_score": 0.964215,
    "error_message": null,
    "analyzed_at": "2026-12-20T11:10:01Z",
    "created_at": "2026-12-20T11:10:01Z",
    "mode": "real",
    "threshold_applied": 0.6,
    "above_threshold": true,
    "threshold_calibrated": false,
    "top_probabilities": [
      { "label": "Sewerage", "probability": 0.964215 },
      { "label": "Water", "probability": 0.021104 },
      { "label": "Garbage", "probability": 0.008112 }
    ],
    "inference_ms": 142.5
  },
  "is_overdue": false
}
```

### Status Transitions (`ComplaintStatus`)
Valid values: `submitted`, `under_review`, `assigned`, `in_progress`, `resolved`, `closed`, `reopened`, `rejected_by_officer`.
- **Generic Status Update (`PATCH /complaints/assigned/{id}/status` or `PATCH /admin/complaints/{id}/status`):** Supports optional `expected_current_status` (`409` on mismatch). **Cannot set `"resolved"` (`400`)** — Officers must use `POST /api/v1/complaints/assigned/{id}/resolve` so a formal `Resolution` record is created.
- **Reopen (`POST /api/v1/complaints/my/{id}/reopen`):** Citizen owner can reopen a `resolved` complaint with a `reason` (min 5 chars).

---

## 5. AI Integration Overview

AI predictions are strictly **advisory recommendations** — they never reject complaints, never auto-resolve complaints, and never override final human authority.

| AI Feature | Status | Backend Component | Endpoint / Response Exposure | Failure / Unavailable Behavior |
|---|---|---|---|---|
| **XLM-RoBERTa Multilingual Text Classification** (English, Urdu, Roman Urdu) | **IMPLEMENTED (Real)** | `app/ai/providers/xlmr_text_classifier.py`, `app/services/ai_text_service.py` | Runs post-commit during `POST /complaints`; exposed on `ComplaintResponse.ai_text_analysis` and `ai_suggested_category_id` (populated only if `confidence_score >= 0.60`). | Isolated savepoint; complaint still returns `201 Created` with `ai_text_analysis.status = "failed"` (or `null` if DB write fails). Category routing still uses the citizen's selected category. |
| **Sentence Transformer E5 v2.1 Duplicate Detection** | **IMPLEMENTED (Real)** | `app/ai/providers/st_duplicate_detector.py`, `app/services/ai_duplicate_service.py` | Runs post-commit during `POST /complaints`; exposed via `/department/{id}/duplicates*` (Officer) and `/admin/complaints/{id}/duplicates*` (Admin). | Isolated savepoint; complaint creation still succeeds (`201 Created`) and `AIAnalysis` (`duplicate_detection`) logs `status = "failed"`. |
| **DBSCAN Geographic Hotspot Detection** | **IMPLEMENTED (Real)** | `app/services/hotspot_service.py` | `GET /api/v1/admin/analytics/hotspots` (Admin-only, read-only haversine DBSCAN). | Returns `422` for invalid query params; safely returns 0 clusters when points `< min_samples`. |
| **XGBoost Priority Prediction** | **PLACEHOLDER / NOT IMPLEMENTED** | `AI_PRIORITY_MODE="placeholder"` config flag + `Complaint.ai_suggested_priority` column (`null` today) | `ComplaintResponse.ai_suggested_priority` (`null` until partner model is integrated). | Complaints default safely to `final_priority = "medium"`; Admin override (`PATCH /admin/complaints/{id}/priority`) works independently. |
| **YOLO Image Issue Detection** | **PLACEHOLDER / NOT IMPLEMENTED** | `AI_IMAGE_MODE="placeholder"` config flag + `AITaskType.IMAGE_DETECTION` enum | Not exposed on any endpoint yet; `ComplaintImage` upload/retrieval works independently. | Image upload & viewing operate normally without AI inference. |

### How Frontend Should Display AI Suggestions
- Show `ai_text_analysis.predicted_label` + percentage (`confidence_score * 100`) as an **"AI Suggested Category (Advisory)"** badge when `status === "completed"` and `is_placeholder === false`.
- Notice `threshold_calibrated` is `false` — do **not** label raw softmax confidence as calibrated statistical probability.
- Handle `ai_text_analysis === null` or `status === "failed"` / `is_placeholder === true` cleanly (hide badge or show `"AI analysis unavailable"`).

---

## 6. Duplicate Detection & Date-Conflict Safety (`E5 v2.1`)

- **Model:** `civic-dup-e5-qp_swapped-cosentloss-v2.1` (`intfloat/multilingual-e5-base`, symmetric `query:`/`passage:` cosine scoring, `max_seq_length=192`, primary threshold `0.51`).
- **Why `incident_date` Matters & How Rules Work:**
  1. **Submission time vs. incident date:** `created_at` is always the server submission timestamp; `incident_date` is the citizen-reported date when the issue happened. The backend **never** treats `created_at` as `incident_date`.
  2. **Conflicting explicit `incident_date`s:** If both the new complaint and a candidate have `incident_date` values and `abs(date_a - date_b).days > AI_DUPLICATE_DATE_CONFLICT_DAYS` (default `0`), the backend **suppresses** duplicate flagging and audits the skip inside `AIAnalysis.details`. (For example, sewer blockages outside Madina Medical Store on `2026-12-10` vs `2026-12-18` are NOT flagged as duplicate suggestions.)
  3. **Missing / Uncertain `incident_date`s (`null`):** If either complaint lacks `incident_date`, semantic matches above threshold are still persisted with `review_status = "flagged"` and `date_assessment.date_uncertain = true`, `requires_human_review = true` — requiring human verification.
  4. **Same `incident_date`:** Semantically similar complaints in the same category/window (including English ↔ Urdu ↔ Roman Urdu paraphrases) are persisted with `review_status = "flagged"`.
  5. **Never Auto-Merged:** Duplicate detection **only** creates `DuplicateMatch` advisory rows (`review_status = "flagged"`). Complaints are never merged, closed, or deleted automatically.
- **Review APIs (Officer same-dept & Admin):**
  - Officer List: `GET /api/v1/complaints/department/{complaint_id}/duplicates`
  - Officer Review: `PATCH /api/v1/complaints/department/{complaint_id}/duplicates/{match_id}/review`
  - Admin List: `GET /api/v1/admin/complaints/{complaint_id}/duplicates`
  - Admin Review: `PATCH /api/v1/admin/complaints/{complaint_id}/duplicates/{match_id}/review`
  - Allowed `review_status` in `PATCH` body: `"confirmed_duplicate"` or `"dismissed"` (`"flagged"` returns `422`).

**Example Duplicate List Response (`200 OK`):**
```json
{
  "complaint_id": 43,
  "incident_date": null,
  "total": 1,
  "items": [
    {
      "id": 9,
      "complaint_id": 43,
      "matched_complaint_id": 42,
      "similarity_score": 0.88412,
      "model_name": "civic-dup-e5-qp_swapped-cosentloss-v2.1",
      "is_placeholder": false,
      "review_status": "flagged",
      "reviewed_by_id": null,
      "reviewed_at": null,
      "created_at": "2026-12-20T11:12:00Z",
      "matched_complaint": {
        "id": 42,
        "tracking_id": "SCMS-2026-8F4A21C9",
        "category_id": 4,
        "department_id": 4,
        "title": "Sewer blockage outside Madina Medical Store",
        "description": "Manhole overflowing on Link Road causing sewage accumulation.",
        "status": "submitted",
        "incident_date": "2026-12-10",
        "created_at": "2026-12-20T11:10:00Z"
      },
      "date_assessment": {
        "source_incident_date": null,
        "matched_incident_date": "2026-12-10",
        "date_diff_days": null,
        "date_safety_decision": "uncertain_missing_incident_date_requires_human_review",
        "requires_human_review": true,
        "date_uncertain": true,
        "within_conflict_window": true
      }
    }
  ]
}
```

---

## 7. Hotspot Analytics (`DBSCAN`)

- **Endpoint (IMPLEMENTED, Admin-only):** `GET /api/v1/admin/analytics/hotspots`
- **Optional Query Params:**
  - `eps_km` (`float`, `0 < eps_km <= 100`, default `0.5`) — Haversine cluster radius in km
  - `min_samples` (`int`, `2 <= min_samples <= 1000`, default `3`) — Minimum complaints to form a hotspot cluster
  - `start_date`, `end_date` (`YYYY-MM-DD`, inclusive UTC bounds)
  - `category_id` (`int > 0`), `status` (`ComplaintStatus`)
- **GPS & Privacy Rules:** Validates finite coordinates (`lat` in `[-90, 90]`, `lon` in `[-180, 180]`), excludes `(0.0, 0.0)` placeholders (`excluded_invalid_count`), caps input at `5000` recent points (`truncated: true` if exceeded), and **excludes all Citizen PII** (`citizen_id`, names, emails, phones).
- **Map Display & Empty / Insufficient Data:**
  - Each `hotspots[]` item provides `center_latitude`, `center_longitude`, `radius_km`, `complaint_count`, `category_distribution`, and `complaint_ids` — ideal for rendering Leaflet/Mapbox circles (`radius = radius_km * 1000` meters) with popup breakdown cards.
  - Note: DBSCAN identifies current/historical geographic complaint density clusters, **not** future crime/issue predictions.
  - When `total_valid_complaints < min_samples` (including an empty DB), the API returns `200 OK` with `cluster_count: 0`, `hotspots: []`, and all valid IDs listed under `noise_complaint_ids`.

---

## 8. Database and Data Models (`12` Tables + Enums)

| Table Name | Primary Purpose & Key Columns |
|---|---|
| `users` | `id`, `full_name` (`varchar(150)`), `email` (`varchar(255)` unique), `phone` (`varchar(30)`), `address` (`text`), `password_hash`, `role` (`UserRole`), `department_id` (`FK -> departments.id`), `is_active` (`bool`), `created_at`, `updated_at` |
| `departments` | `id`, `name` (`varchar(120)` unique), `code` (`varchar(32)` unique), `description`, `is_active`, `created_at`, `updated_at` |
| `categories` | `id`, `name` (`varchar(100)` unique), `slug` (`varchar(100)` unique), `description`, `default_department_id` (`FK -> departments.id`), `default_sla_hours` (`int > 0`), `is_active`, `created_at`, `updated_at` |
| `complaints` | `id`, `tracking_id` (`varchar(32)` unique), `citizen_id`, `category_id`, `department_id`, `assigned_officer_id`, `title`, `description`, `latitude` (`float`), `longitude` (`float`), `address_text` (`varchar(255)`), `incident_date` (`DATE`, nullable), `status` (`ComplaintStatus`), `ai_suggested_category_id`, `ai_suggested_priority`, `final_priority`, `is_priority_overridden`, `priority_override_reason`, `due_at` (`timestamptz`), `is_escalated`, `escalated_at`, `created_at`, `updated_at` |
| `complaint_images` | `id`, `complaint_id`, `resolution_id` (nullable), `uploaded_by_id`, `image_purpose` (`ImagePurpose`), `original_filename`, `stored_filename` (unique), `file_path`, `content_type`, `file_size_bytes` (`int`), `created_at` |
| `complaint_assignments` | `id`, `complaint_id`, `department_id`, `officer_id`, `assigned_by_id`, `assignment_reason`, `is_current` (`bool`), `assigned_at` |
| `complaint_history` | `id`, `complaint_id`, `actor_id`, `action_type` (`ComplaintActionType`), `old_value`, `new_value`, `remarks`, `created_at` |
| `resolutions` | `id`, `complaint_id`, `officer_id`, `resolution_notes` (`text`), `action_taken` (`text`), `resolved_at`, `created_at`, `updated_at` |
| `feedback` | `id`, `complaint_id`, `resolution_id` (unique FK -> `resolutions.id`), `citizen_id`, `rating` (`int 1..5`), `comments`, `created_at` |
| `notifications` | `id`, `user_id`, `complaint_id`, `title`, `message`, `notification_type`, `event_key` (unique with `user_id`), `is_read` (`bool`), `created_at` |
| `ai_analyses` | `id`, `complaint_id`, `task_type` (`AITaskType`), `model_name`, `model_version`, `is_placeholder`, `status` (`AIAnalysisStatus`), `predicted_label`, `confidence_score` (`float`), `details` (`JSONB`), `error_message`, `analyzed_at`, `created_at` |
| `duplicate_matches` | `id`, `complaint_id`, `matched_complaint_id` (unique pair, `<> self`), `similarity_score` (`float`), `model_name`, `is_placeholder`, `review_status` (`DuplicateReviewStatus`), `reviewed_by_id`, `reviewed_at`, `created_at` |

### Enums (`app/models/enums.py`)
- `UserRole`: `"citizen"`, `"officer"`, `"admin"`
- `ComplaintStatus`: `"submitted"`, `"under_review"`, `"assigned"`, `"in_progress"`, `"resolved"`, `"closed"`, `"reopened"`, `"rejected_by_officer"`
- `PriorityLevel`: `"low"`, `"medium"`, `"high"`, `"critical"`
- `ImagePurpose`: `"complaint_evidence"`, `"resolution_evidence"`
- `AITaskType`: `"text_classification"`, `"duplicate_detection"`, `"image_detection"`, `"priority_prediction"`
- `AIAnalysisStatus`: `"pending"`, `"completed"`, `"failed"`, `"skipped"`
- `DuplicateReviewStatus`: `"flagged"`, `"confirmed_duplicate"`, `"dismissed"`
- `ComplaintActionType`: `"created"`, `"mapped_department"`, `"assigned"`, `"reassigned"`, `"status_changed"`, `"priority_accepted"`, `"priority_overridden"`, `"escalated"`, `"resolved"`, `"reopened"`

---

## 9. Frontend Integration Guide

1. **Base URL & CORS:**
   - Default Base API URL: `http://127.0.0.1:8000/api/v1` (configure via `VITE_API_BASE_URL`).
   - Backend default `ALLOWED_ORIGINS` allows `http://localhost:3000` and `http://localhost:5173`. If running React on another port/host, update `.env` `ALLOWED_ORIGINS`.
2. **Auth Headers & Error Handling:**
   - Send `Authorization: Bearer <access_token>` on all protected calls.
   - Standard error envelope for all non-2xx responses:
     ```json
     { "success": false, "error": { "code": "ERROR_CODE", "message": "Human readable message", "details": [...] } }
     ```
3. **File & Protected Image Uploads (`multipart/form-data`):**
   - Upload complaint images (`POST /complaints/{id}/images`) and resolution evidence (`POST /complaints/assigned/{id}/resolutions/{res_id}/images`) with form key `files`. Max `5` images per complaint, max `5` per resolution, max `5 MB` per image, formats `.jpg`, `.jpeg`, `.png`, `.webp`.
   - Protected image `download_url` routes require Bearer auth — fetch as `Blob` (`axios` `responseType: "blob"` / `fetch`) and render via `URL.createObjectURL(blob)`.
4. **Pagination & Filtering Quirks:**
   - `GET /api/v1/notifications`: uses `page` (`>=1`) and `page_size` (`1..100`).
   - `GET /api/v1/admin/users`: uses `skip` & `limit`, and returns a **plain JSON array** (`list[UserResponse]`), not `{ items, total }`.
   - All other paginated endpoints return `{ items, total, skip, limit }`.
5. **Dates & Null Analytics Values:**
   - `created_at`, `due_at`, `resolved_at`, etc. are ISO-8601 UTC datetimes; `incident_date` and analytics `start_date`/`end_date` are `YYYY-MM-DD`.
   - Nullable analytics metrics (`average_feedback_rating`, `resolution_rate`, `sla_compliance_percentage`, `average_resolution_hours`, `average_rating`) return `null` when denominators are 0.

---

## 10. Frontend Feature-to-API Mapping

| Feature | Exact Method & Path | Required Fields / Key Params | Required Role | Status |
|---|---|---|---|---|
| Register Citizen | `POST /api/v1/auth/register` | `full_name`, `email`, `password` | Public | IMPLEMENTED |
| Login | `POST /api/v1/auth/login` | `email`, `password` | Public | IMPLEMENTED |
| Fetch / Update Own Profile | `GET` / `PATCH /api/v1/auth/me` | `full_name`, `phone`, `address` (optional on PATCH) | Any active | IMPLEMENTED |
| List Active Categories & Departments | `GET /api/v1/categories`, `GET /api/v1/departments` | Query: `department_id`, `search`, `skip`, `limit` | Any active | IMPLEMENTED |
| Submit Complaint | `POST /api/v1/complaints` | `title`, `description`, `category_id`, `latitude`, `longitude`; opt `address_text`, `incident_date` | `citizen` | IMPLEMENTED |
| Upload / List / View Complaint Images | `POST` / `GET /api/v1/complaints/{id}/images`, `GET .../images/{img_id}` | `multipart/form-data` (`files`) on POST | `citizen` (owner; GET also `officer` same dept / `admin`) | IMPLEMENTED |
| My Complaints & Track by Tracking ID | `GET /api/v1/complaints/my`, `GET /api/v1/complaints/track/{tracking_id}` | Query: `status`, `category_id`, `skip`, `limit` | `citizen` (owner) | IMPLEMENTED |
| Citizen History, Feedback & Reopen | `GET /complaints/my/{id}/history`, `POST .../feedback`, `POST .../reopen` | Feedback: `rating` (1..5); Reopen: `reason` | `citizen` (owner) | IMPLEMENTED |
| Officer Dept Context & Queues | `GET /users/officer/department`, `GET /complaints/assigned`, `GET /complaints/department` | Query: `status`, `category_id`, `skip`, `limit` | `officer` (`department` context also `admin`) | IMPLEMENTED |
| Officer Update Status | `PATCH /api/v1/complaints/assigned/{id}/status` | `status` (not `resolved`), opt `remarks`, `expected_current_status` | `officer` (assigned) | IMPLEMENTED |
| Officer Resolve + Evidence Upload | `POST /complaints/assigned/{id}/resolve`, `POST .../resolutions/{res_id}/images` | `resolution_notes`, `action_taken`; `files` for images | `officer` (assigned) | IMPLEMENTED |
| View Resolutions & Evidence | `GET /api/v1/complaints/{id}/resolutions*` | Path IDs | `citizen` (owner), `officer` (same dept), `admin` | IMPLEMENTED |
| List & Review AI Duplicate Suggestions | `GET` / `PATCH /complaints/department/{id}/duplicates*`, `GET` / `PATCH /admin/complaints/{id}/duplicates*` | PATCH: `review_status` (`confirmed_duplicate` \| `dismissed`) | `officer` (same dept) or `admin` | IMPLEMENTED |
| Notifications Center | `GET /notifications`, `/unread-count`, `PATCH /read-all`, `PATCH /{id}/read` | Query: `is_read`, `page`, `page_size` | Any active | IMPLEMENTED |
| Admin Complaint Routing & Assignment | `PATCH /admin/complaints/{id}/department`, `/officer`, `GET /assignments` | `department_id` or `officer_id` | `admin` | IMPLEMENTED |
| Admin Priority Override & Escalation | `PATCH /admin/complaints/{id}/priority`, `GET /overdue`, `POST /escalate-overdue` | Override: `priority`, `reason` | `admin` | IMPLEMENTED |
| Admin CRUD (Depts, Categories, Officers, Users) | `/api/v1/admin/departments*`, `/categories*`, `/officers*`, `/users*` | See `API_ENDPOINT_REFERENCE.md` Section 4 & 7 | `admin` | IMPLEMENTED |
| Admin Analytics & Hotspots | `GET /api/v1/admin/analytics/*` (`13` endpoints incl. `/hotspots`) | `start_date`, `end_date`, `/trends` `interval`, `/hotspots` `eps_km` & `min_samples` | `admin` | IMPLEMENTED |
| Public Unauthenticated Tracking / Categories | — | — | — | NOT IMPLEMENTED |
| Refresh Token / Forgot Password / Auto-Merge | — | — | — | NOT IMPLEMENTED |
| XGBoost Priority / YOLO Image Inference | — | — | — | PLACEHOLDER |
