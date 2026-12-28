# Backend-to-Frontend Integration Handover — SCMS

**Project:** AI-Powered Smart Citizen Complaint Management System (SCMS)  
**Backend Status:** Phases 1–13 Complete & Audited (`69/69` Pytest passing, Alembic head `29a0cf8d3f94`)  
**OpenAPI Export:** [openapi.json](./openapi.json) (`68` paths, `78` HTTP operations)

> **Important:** This document reflects **only** the actual implemented backend code in `app/`. No endpoints, fields, or AI features have been invented.

---

## Part A — Backend Overview

### 1. Technology Stack
- **Language:** Python 3.12 (`3.11+` compatible)
- **Web Framework:** FastAPI + Uvicorn (ASGI)
- **Database:** PostgreSQL 18 + SQLAlchemy 2.x ORM + Alembic
- **Validation & Settings:** Pydantic v2 + `pydantic-settings`
- **Authentication & Security:** JWT (`HS256` via PyJWT) + Argon2id password hashing (`pwdlib`)
- **Image Processing / Validation:** Pillow (`JPEG`, `PNG`, `WEBP` binary verification)
- **Testing:** Pytest + HTTPX (`TestClient`)

### 2. Backend Project Structure
```text
app/
├── main.py                  # FastAPI app factory, CORS, lifespan, root "/" endpoint
├── core/
│   ├── config.py            # Settings loaded from .env (with non-dev SECRET_KEY guard)
│   ├── database.py          # SQLAlchemy engine, SessionLocal, get_db, health check
│   ├── exceptions.py        # AppException hierarchy + global JSON error handlers
│   ├── logging_config.py    # Console + logs/app.log logging setup
│   └── security.py          # Argon2id hashing + JWT encode/decode
├── models/                  # 12 SQLAlchemy ORM tables + enums.py
├── schemas/                 # Pydantic v2 request/response models (extra="forbid" on inputs)
├── services/                # Business logic (auth, complaints, workflow, routing, SLA, etc.)
├── api/
│   ├── dependencies.py      # get_current_user & require_roles(...) RBAC dependencies
│   └── v1/                  # Versioned API routers registered in router.py
├── scripts/
│   └── seed_data.py         # Idempotent seed for 8 departments, 8 categories, and initial admin
└── ai/                      # Empty placeholder packages for future Phase 14 AI integration
```

### 3. Local Server Startup & URLs
```powershell
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```
- **Server Root:** `http://127.0.0.1:8000/`
- **Base API URL (v1):** `http://127.0.0.1:8000/api/v1`
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc UI:** `http://127.0.0.1:8000/redoc`
- **OpenAPI JSON:** `http://127.0.0.1:8000/openapi.json`
- **CORS Allowed Origins (default):** `http://localhost:3000`, `http://localhost:5173` (`allow_credentials=True`, `allow_methods=["*"]`, `allow_headers=["*"]`)

### 4. Authentication Mechanism
- **Scheme:** HTTP Bearer JWT (`Authorization: Bearer <access_token>`)
- **Algorithm:** `HS256`
- **Token Expiration:** Configurable via `ACCESS_TOKEN_EXPIRE_MINUTES` (default `60` minutes; returned in login response as `expires_in_minutes`).
- **Refresh Tokens:** **Not implemented.** Frontend must handle `401 Unauthorized` by clearing session state and redirecting to Login.
- **Inactive Users:** Deactivated users (`is_active = false`) are blocked at both login (`403`) and every authenticated request (`403`).

### 5. User Roles & Actual Permissions (`UserRole` Enum)
| Role Value | Registration / Creation | Actual Backend Capabilities |
|---|---|---|
| `citizen` | Public `POST /api/v1/auth/register` (always forced to `citizen`) or Admin `POST /api/v1/admin/users` | Submit complaints (`POST /api/v1/complaints`), upload up to 5 complaint images, view/track own complaints (`/my*`, `/track/{tracking_id}`), view resolutions & download evidence images for own complaints, submit 1–5 feedback per resolution, reopen own `resolved` complaints, manage own profile & notifications, read active departments/categories. |
| `officer` | Created by Admin via `POST /api/v1/admin/officers` or `POST /api/v1/admin/users` (requires `department_id`) | View complaints in own department (`/department*`), view/process complaints assigned to self (`/assigned*`), update status (`under_review`, `in_progress`, `rejected_by_officer`), submit formal resolutions (`POST /api/v1/complaints/assigned/{id}/resolve`) + up to 5 resolution evidence images, view/download images for own department's complaints, manage own profile & notifications, read active departments/categories. **Cannot** view `priority_override_reason` or Admin override remarks. |
| `admin` | Seeded via `seed_data.py` or created by another Admin (`POST /api/v1/admin/users`) | Full cross-department complaint access, assign/reassign departments & officers, override priority with mandatory reason, view overdue complaints & trigger bulk escalation, CRUD + activate/deactivate Departments, Categories, Officers, and Users, close `resolved` complaints, view full complaint history (including admin remarks), access all 12 Admin Analytics endpoints, manage own notifications. |

---

## Part D — Exact API Integration Examples

### Standardized Error Envelope (`app/core/exceptions.py`)
All errors (`400`, `401`, `403`, `404`, `409`, `413`, `415`, `422`, `500`) return:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": []
  }
}
```
> Note: `details` is omitted when `None`. Always check `error.message` (and `error.details` for `422` field errors).

---

### 1. Login (`POST /api/v1/auth/login`)
**Request:**
```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "email": "citizen@example.com",
  "password": "StrongPassword123!"
}
```
**Response (`200 OK`):**
```json
{
  "access_token": "<jwt_token>",
  "token_type": "bearer",
  "expires_in_minutes": 60,
  "user": {
    "id": 2,
    "full_name": "Amina Khan",
    "email": "citizen@example.com",
    "phone": null,
    "address": null,
    "role": "citizen",
    "department_id": null,
    "is_active": true,
    "created_at": "2026-12-17T07:00:00Z",
    "updated_at": "2026-12-17T07:00:00Z"
  }
}
```
**Errors:** `401` (invalid email/password), `403` (deactivated account), `422` (invalid email format/blank).

---

### 2. Fetch Current User (`GET /api/v1/auth/me`)
**Request:**
```http
GET /api/v1/auth/me
Authorization: Bearer <jwt_token>
```
**Response (`200 OK`):** Returns `UserResponse` (same `user` object as login above).  
**Errors:** `401` (missing/expired/invalid JWT), `403` (account deactivated).

---

### 3. Submit Complaint (`POST /api/v1/complaints`) — *Citizen Only*
> Note: `extra="forbid"` is enabled. **Do not** send `status`, `citizen_id`, `department_id`, `priority`, or `tracking_id`.

**Request:**
```http
POST /api/v1/complaints
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "title": "Deep pothole near main market",
  "description": "Large pothole blocking two lanes near Sector G-9 Markaz.",
  "category_id": 1,
  "latitude": 33.6844,
  "longitude": 73.0479,
  "address_text": "Sector G-9 Markaz, Islamabad"
}
```
**Response (`201 Created`):**
```json
{
  "id": 15,
  "tracking_id": "SCMS-2026-A3F91C0B",
  "citizen_id": 2,
  "category_id": 1,
  "category": { "id": 1, "name": "Roads", "slug": "roads" },
  "department_id": 1,
  "department": { "id": 1, "name": "Public Works & Roads Department", "code": "PWD", "is_active": true },
  "assigned_officer_id": null,
  "assigned_officer": null,
  "title": "Deep pothole near main market",
  "description": "Large pothole blocking two lanes near Sector G-9 Markaz.",
  "latitude": 33.6844,
  "longitude": 73.0479,
  "address_text": "Sector G-9 Markaz, Islamabad",
  "status": "submitted",
  "final_priority": "medium",
  "ai_suggested_priority": null,
  "due_at": "2026-12-20T07:30:00Z",
  "is_escalated": false,
  "escalated_at": null,
  "images": [],
  "created_at": "2026-12-17T07:30:00Z",
  "updated_at": "2026-12-17T07:30:00Z",
  "is_overdue": false
}
```
**Errors:** `400` (inactive category/department), `401`, `403` (non-citizen), `404` (category not found), `422` (invalid title/description length, invalid/NaN/out-of-range GPS).

---

### 4. Upload Complaint Images (`POST /api/v1/complaints/{complaint_id}/images`) — *Citizen Owner Only*
**Request (`multipart/form-data`):**
- Form field name: `files` (one or more files; max `5` per complaint, max `5 MB` each; allowed: `.jpg`, `.jpeg`, `.png`, `.webp`).
```http
POST /api/v1/complaints/15/images
Authorization: Bearer <jwt_token>
Content-Type: multipart/form-data
```
**Response (`201 Created`):**
```json
{
  "complaint_id": 15,
  "uploaded_count": 1,
  "images": [
    {
      "id": 4,
      "complaint_id": 15,
      "uploaded_by_id": 2,
      "image_purpose": "complaint_evidence",
      "original_filename": "pothole.jpg",
      "content_type": "image/jpeg",
      "file_size_bytes": 245120,
      "created_at": "2026-12-17T07:31:00Z",
      "download_url": "/api/v1/complaints/15/images/4"
    }
  ]
}
```
> **Important:** `download_url` requires the `Authorization: Bearer <token>` header! Standard `<img src="...">` tags do **not** send Bearer headers; fetch the image via `fetch`/`axios` (`responseType: 'blob'`) and render with `URL.createObjectURL(blob)`.

---

### 5. Fetch Citizen Complaints (`GET /api/v1/complaints/my`)
**Request:**
```http
GET /api/v1/complaints/my?status=submitted&skip=0&limit=20
Authorization: Bearer <jwt_token>
```
**Response (`200 OK`):**
```json
{
  "items": [ /* ComplaintResponse[] */ ],
  "total": 1,
  "skip": 0,
  "limit": 20
}
```

---

### 6. Fetch Complaint Details (`GET /api/v1/complaints/my/{complaint_id}`)
- Citizen: `GET /api/v1/complaints/my/{complaint_id}` or `GET /api/v1/complaints/track/{tracking_id}`
- Officer: `GET /api/v1/complaints/assigned/{complaint_id}` or `GET /api/v1/complaints/department/{complaint_id}`
- Admin: `GET /api/v1/admin/complaints/{complaint_id}` (returns `AdminComplaintResponse` which adds `is_priority_overridden` and `priority_override_reason`).

---

### 7. Update Complaint Status as Officer (`PATCH /api/v1/complaints/assigned/{complaint_id}/status`)
> Note: Cannot be used to set `status: "resolved"` (returns `400`); use the `/resolve` endpoint instead.

**Request:**
```http
PATCH /api/v1/complaints/assigned/15/status
Authorization: Bearer <officer_jwt_token>
Content-Type: application/json

{
  "status": "in_progress",
  "remarks": "Field team dispatched to inspect Sector G-9.",
  "expected_current_status": "assigned"
}
```
**Response (`200 OK`):** Returns updated `ComplaintResponse`.  
**Errors:** `400` (invalid transition or `status="resolved"`), `403` (not assigned officer / wrong dept), `404`, `409` (`expected_current_status` mismatch).

---

### 8. Submit Resolution (`POST /api/v1/complaints/assigned/{complaint_id}/resolve`) — *Assigned Officer Only*
**Request:**
```http
POST /api/v1/complaints/assigned/15/resolve
Authorization: Bearer <officer_jwt_token>
Content-Type: application/json

{
  "resolution_notes": "Filled pothole with hot-mix asphalt and compacted road surface.",
  "action_taken": "Asphalt patching and leveling"
}
```
**Response (`201 Created`):**
```json
{
  "id": 7,
  "complaint_id": 15,
  "officer_id": 5,
  "officer": { "id": 5, "full_name": "Tariq Mahmood", "department_id": 1 },
  "resolution_notes": "Filled pothole with hot-mix asphalt and compacted road surface.",
  "action_taken": "Asphalt patching and leveling",
  "resolved_at": "2026-12-17T10:15:00Z",
  "created_at": "2026-12-17T10:15:00Z",
  "updated_at": "2026-12-17T10:15:00Z",
  "evidence_images": []
}
```
**Errors:** `400` (status cannot transition to `resolved`), `403` (not assigned officer), `404`, `409` (already `resolved`).

---

### 9. Submit Feedback (`POST /api/v1/complaints/my/{complaint_id}/feedback`) — *Owning Citizen Only*
**Request:**
```http
POST /api/v1/complaints/my/15/feedback
Authorization: Bearer <citizen_jwt_token>
Content-Type: application/json

{
  "rating": 5,
  "comments": "Road was repaired cleanly and quickly."
}
```
**Response (`201 Created`):**
```json
{
  "id": 3,
  "complaint_id": 15,
  "resolution_id": 7,
  "citizen_id": 2,
  "rating": 5,
  "comments": "Road was repaired cleanly and quickly.",
  "created_at": "2026-12-17T11:00:00Z"
}
```
**Errors:** `400` (complaint not `resolved`/`closed`), `404` (not found or not owned), `409` (feedback already submitted for this resolution).

---

### 10. Fetch Notifications (`GET /api/v1/notifications`) — *Any Authenticated User*
**Request:**
```http
GET /api/v1/notifications?is_read=false&page=1&page_size=20
Authorization: Bearer <jwt_token>
```
**Response (`200 OK`):**
```json
{
  "items": [
    {
      "id": 12,
      "complaint_id": 15,
      "title": "Complaint Resolved",
      "message": "A resolution has been submitted for your complaint SCMS-2026-A3F91C0B.",
      "notification_type": "complaint_resolved",
      "is_read": false,
      "created_at": "2026-12-17T10:15:00Z"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 20,
  "unread_count": 1
}
```

---

### 11. Fetch Admin Analytics (`GET /api/v1/admin/analytics/overview`) — *Admin Only*
**Request:**
```http
GET /api/v1/admin/analytics/overview?start_date=2026-12-01&end_date=2026-12-31
Authorization: Bearer <admin_jwt_token>
```
**Response (`200 OK`):**
```json
{
  "total_complaints": 6,
  "new_complaints": 1,
  "pending_complaints": 3,
  "under_review_complaints": 0,
  "assigned_complaints": 0,
  "in_progress_complaints": 1,
  "reopened_complaints": 1,
  "resolved_complaints": 1,
  "closed_complaints": 1,
  "rejected_complaints": 1,
  "overdue_complaints": 2,
  "escalated_complaints": 2,
  "total_active_citizens": 2,
  "total_active_officers": 3,
  "total_active_admins": 1,
  "total_resolutions": 3,
  "average_feedback_rating": 3.5
}
```

---

## Part E — Frontend Integration Rules

1. **No Frontend Code Exists Yet:** The repository contains only the FastAPI backend (`app/`) and `dataset_design/`. The project requirements specify **React**, and default CORS allows `http://localhost:3000` (CRA/Next) and `http://localhost:5173` (Vite).
2. **Centralized API Client:** Configure a single `API_BASE_URL` env variable (e.g., `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`) and attach `Authorization: Bearer <token>` via request interceptors.
3. **JWT Token Handling:** Store the token and `user` object securely in memory/session storage, hydrate user state via `GET /api/v1/auth/me` on app reload, and auto-logout on `401 Unauthorized`.
4. **Protected Routes & Role-Based Navigation:** Gate routes using `user.role` (`citizen`, `officer`, `admin`). Never rely solely on frontend hiding—always handle `403 Forbidden` gracefully.
5. **Pagination Convention Difference (Important!):**
   - **Notifications (`GET /api/v1/notifications`)** use **`page` (1-based) & `page_size`**.
   - **All other paginated endpoints** (complaints, departments, categories, officers, admin analytics `/officers` & `/locations`) use **`skip` & `limit`**.
   - **`GET /api/v1/admin/users`** returns a raw `list[UserResponse]` (uses `skip`/`limit`, no `{ items, total }` wrapper).
6. **Image Upload & Protected Image Rendering:**
   - Upload via `FormData` with key `files` (do **not** manually set `Content-Type` boundary; let the browser set it).
   - Enforce client-side pre-checks: max 5 files, max 5 MB each, `.jpg`/`.jpeg`/`.png`/`.webp`.
   - Download/display images via authenticated `fetch`/`blob` using `download_url` because `<img>` tags cannot send Bearer tokens.
7. **GPS / Location Handling:** Send finite numbers: `latitude` in `[-90, 90]`, `longitude` in `[-180, 180]`, optional `address_text` (max 255 chars). Never send `NaN`, `null`, or strings like `"N/A"`.
8. **Date/Time Formatting:** All backend timestamps are ISO-8601 UTC (`Z` / `+00:00`). Format them in the user's local timezone on the frontend. Date-range filters (`start_date`, `end_date`) on analytics endpoints expect `YYYY-MM-DD`.
9. **Empty & Null States:** Analytics averages (`average_feedback_rating`, `resolution_rate`, `sla_compliance_percentage`, `average_resolution_hours`, `average_rating`) return `null` when denominators are zero—render `"N/A"` or `"—"` instead of `"0%"`.

---

## Part F — Backend / Frontend Responsibility Boundary

| Area | Backend Handles | Frontend Handles | Must Never Be Hardcoded in Frontend |
|---|---|---|---|
| **Auth & Roles** | Argon2id hashing, JWT signing, role enforcement, active-account checks | Login/Register forms, token storage, route guards, conditional nav | Admin credentials, JWT secrets, client-trusted role flags |
| **Categories & Routing** | Active categories/departments, auto-routing to `default_department_id` | Fetching `GET /api/v1/categories` for dropdowns | Category IDs, category-to-department mapping, SLA hours |
| **Complaint Lifecycle** | Tracking ID (`SCMS-YYYY-XXXXXXXX`), `due_at` SLA, transition validation, `Resolution` requirement | Status badges, passing `expected_current_status` for concurrency safety | Tracking IDs, initial status, valid transition matrix as authority |
| **Priority & Escalation** | Default priority (`medium`), Admin override + reason masking, overdue detection | Displaying `final_priority`, `is_overdue`, Admin override modal | Priority override reasons shown to Citizens/Officers |
| **Images** | Extension + Pillow magic-byte + MIME validation, UUID filenames, 5-image cap | File picker, preview, authenticated `blob:` image loading | Filesystem paths, upload directory structure |
| **Analytics & Notifications** | SQL aggregations, date filtering, event-driven notifications & deduplication | Charts, KPI cards, unread badge polling, mark-read actions | Dummy chart numbers or synthetic KPIs |

---

## Part G — Integration Risks and Missing Items

1. **No Public (Unauthenticated) Category/Department Endpoints:**
   - `GET /api/v1/categories` and `GET /api/v1/departments` require `get_current_user` (any authenticated user). A public landing page cannot fetch categories/departments before login.
2. **No Dedicated `GET /api/v1/complaints/{id}/feedback` for Officers/Admins:**
   - Citizens have `GET /api/v1/complaints/my/{complaint_id}/feedback`, and Admins have aggregate feedback in `GET /api/v1/admin/analytics/feedback`, but there is no endpoint to list individual feedback rows for a specific complaint as an Officer or Admin.
3. **No Dedicated `GET /api/v1/complaints/assigned/{id}/history` Route:**
   - Officers must use `GET /api/v1/complaints/department/{complaint_id}/history` to view complaint history (works for any complaint in their department, including assigned ones).
4. **Pagination Inconsistency Across Endpoints:**
   - `/notifications` uses `page`/`page_size`, `/admin/users` returns a plain array (`list[UserResponse]`), and all other list endpoints use `skip`/`limit` with `{ items, total, skip, limit }`.
5. **No Token Refresh / Password Reset (Forgot Password) Flow:**
   - Only `POST /api/v1/auth/login` and `POST /api/v1/auth/change-password` (authenticated) exist. Forgot-password email reset and refresh tokens do not exist.
6. **No AI Endpoints Yet (Phase 14):**
   - `app/ai/` contains only empty `__init__.py` files. `ai_suggested_priority` is currently `null` on submitted complaints, and no AI analysis, duplicate-match review, or DBSCAN hotspot endpoints exist yet.
7. **Admin User Update Overlap (`/admin/users` vs `/admin/officers`):**
   - `/admin/users` supports create, list, get by ID, and status toggle, but has no `PATCH /admin/users/{user_id}` to edit a citizen/admin profile; `/admin/officers` supports full `PATCH /api/v1/admin/officers/{officer_id}`.
