# Role-Based Screen Mapping — SCMS Frontend

This guide maps every Citizen, Officer, and Admin screen to the **exact** backend APIs currently implemented. Any feature without a backend endpoint is explicitly marked **UNAVAILABLE**.

---

## 1. Citizen Screens (`role === "citizen"`)

| # | Screen / View | Exact Backend API Calls | Notes & Constraints |
|---|---|---|---|
| 1 | **Registration** | `POST /api/v1/auth/register` | Always registers as `citizen`. Password min 8 chars. |
| 2 | **Login** | `POST /api/v1/auth/login` | Returns `access_token` + `user`. Redirects based on `user.role`. |
| 3 | **Citizen Dashboard** | `GET /api/v1/complaints/my?limit=100` (or filtered by `status`), `GET /api/v1/notifications/unread-count` | No dedicated citizen KPI summary endpoint exists; compute summary counts client-side from `/complaints/my` `total` / `items` or filtered queries. |
| 4 | **Submit Complaint** (Category, Description, GPS, Images) | 1. `GET /api/v1/categories` (populate category dropdown)<br>2. `POST /api/v1/complaints` (creates complaint, returns `id` & `tracking_id`)<br>3. `POST /api/v1/complaints/{complaint_id}/images` (optional, max 5 files, `files` form field) | Two-step flow: submit JSON complaint first, then upload images using returned `id`. GPS `latitude` `[-90, 90]`, `longitude` `[-180, 180]`. |
| 5 | **My Complaints List** | `GET /api/v1/complaints/my?status=...&category_id=...&skip=0&limit=20` | Supports pagination (`skip`/`limit`) and filtering by `status` and `category_id`. |
| 6 | **Track by Tracking ID** | `GET /api/v1/complaints/track/{tracking_id}` | Requires Citizen JWT; returns `404` if not found or owned by another citizen (no anonymous public tracking). |
| 7 | **Complaint Details, Images & History** | 1. `GET /api/v1/complaints/my/{complaint_id}`<br>2. `GET /api/v1/complaints/my/{complaint_id}/history`<br>3. `GET /api/v1/complaints/{complaint_id}/images/{image_id}` (blob fetch for thumbnails) | `priority_override_reason` and override remarks are automatically masked by the backend. |
| 8 | **View Resolution & Evidence** | 1. `GET /api/v1/complaints/{complaint_id}/resolutions`<br>2. `GET /api/v1/complaints/{complaint_id}/resolutions/{resolution_id}/images/{image_id}` (blob fetch) | Displays `resolution_notes`, `action_taken`, `resolved_at`, `officer.full_name`, and evidence images. |
| 9 | **Submit Feedback & View Feedback** | 1. `POST /api/v1/complaints/my/{complaint_id}/feedback`<br>2. `GET /api/v1/complaints/my/{complaint_id}/feedback` | Allowed only when status is `resolved` or `closed`; 1 feedback per resolution (`409` on duplicate). |
| 10 | **Request Reopening** | `POST /api/v1/complaints/my/{complaint_id}/reopen` | Allowed only when status is `resolved`; requires `reason` (min 5 chars). |
| 11 | **Notifications Center** | `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/{id}/read`, `PATCH /api/v1/notifications/read-all` | Uses `page` & `page_size` pagination. |
| 12 | **Citizen Profile & Password** | `GET /api/v1/auth/me` (or `GET /api/v1/users/citizen/profile`), `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password` | Email and role cannot be changed via `/auth/me`. |

**Unavailable Citizen Features:**
- Public/unauthenticated complaint tracking (`GET /complaints/track/{tracking_id}` requires Citizen login).
- Forgot-password / email reset flow.
- Editing or deleting a submitted complaint.

---

## 2. Officer Screens (`role === "officer"`)

| # | Screen / View | Exact Backend API Calls | Notes & Constraints |
|---|---|---|---|
| 1 | **Officer Login** | `POST /api/v1/auth/login` | Same login endpoint; Officers are created by Admin. |
| 2 | **Officer Dashboard & Workload** | 1. `GET /api/v1/users/officer/department`<br>2. `GET /api/v1/complaints/assigned?limit=100`<br>3. `GET /api/v1/complaints/department?limit=20`<br>4. `GET /api/v1/notifications/unread-count` | No dedicated officer analytics endpoint exists; derive active/overdue counts from `/complaints/assigned` (`is_overdue` computed field). |
| 3 | **Assigned Complaints Queue** | `GET /api/v1/complaints/assigned?status=...&category_id=...&skip=0&limit=20` | Lists complaints directly assigned to the logged-in Officer. |
| 4 | **Department Complaints Queue (Read-Only)** | `GET /api/v1/complaints/department?status=...&category_id=...&skip=0&limit=20` | Lists all complaints routed to the Officer's department. |
| 5 | **Complaint Details, Images & History** | 1. `GET /api/v1/complaints/assigned/{complaint_id}` (or `/department/{complaint_id}`)<br>2. `GET /api/v1/complaints/department/{complaint_id}/history`<br>3. `GET /api/v1/complaints/{complaint_id}/images/{image_id}` (blob fetch)<br>4. `GET /api/v1/complaints/{complaint_id}/resolutions` | Note: History uses `/department/{complaint_id}/history` (there is no `/assigned/{id}/history`). |
| 6 | **Update Complaint Status & Remarks** | `PATCH /api/v1/complaints/assigned/{complaint_id}/status` | Send `expected_current_status` for concurrency protection. **Cannot** set `status="resolved"` (`400`). |
| 7 | **Submit Resolution & Evidence** | 1. `POST /api/v1/complaints/assigned/{complaint_id}/resolve`<br>2. `POST /api/v1/complaints/assigned/{complaint_id}/resolutions/{resolution_id}/images` | Two-step flow: submit resolution JSON (returns `resolution.id`), then upload up to 5 evidence images. |
| 8 | **Notifications & Profile** | `GET /api/v1/notifications*`, `PATCH /api/v1/notifications/*`, `GET/PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password` | Same shared endpoints as all authenticated users. |

**Unavailable Officer Features:**
- Viewing individual Citizen feedback on a complaint (`GET /complaints/my/{id}/feedback` is Citizen-only).
- Viewing `priority_override_reason` or Admin override remarks.
- Self-assigning unassigned department complaints (only Admin assigns officers).

---

## 3. Admin Screens (`role === "admin"`)

| # | Screen / View | Exact Backend API Calls | Notes & Constraints |
|---|---|---|---|
| 1 | **Admin Dashboard & Analytics** | All 12 `GET /api/v1/admin/analytics/*` endpoints (`/overview`, `/complaints/status`, `/departments`, `/categories`, `/priorities`, `/sla`, `/escalations`, `/officers`, `/resolutions`, `/feedback`, `/trends`, `/locations`) | Supports `start_date` & `end_date` (`YYYY-MM-DD`). `/locations` returns privacy-safe GPS points + grid clusters. |
| 2 | **All Complaints & Overdue Queue** | 1. `GET /api/v1/admin/complaints?department_id=...&status=...&category_id=...`<br>2. `GET /api/v1/admin/complaints/overdue`<br>3. `POST /api/v1/admin/complaints/escalate-overdue` | Includes `is_priority_overridden` and `priority_override_reason`. |
| 3 | **Admin Complaint Details & Audit** | 1. `GET /api/v1/admin/complaints/{complaint_id}`<br>2. `GET /api/v1/admin/complaints/{complaint_id}/history`<br>3. `GET /api/v1/admin/complaints/{complaint_id}/assignments`<br>4. `GET /api/v1/complaints/{complaint_id}/resolutions`<br>5. `GET /api/v1/complaints/{complaint_id}/images/{image_id}` | Full history includes Admin remarks and override reasons. |
| 4 | **Assign / Reassign Department & Officer** | 1. `PATCH /api/v1/admin/complaints/{complaint_id}/department`<br>2. `PATCH /api/v1/admin/complaints/{complaint_id}/officer`<br>3. `GET /api/v1/admin/officers?department_id=...&is_active=true` | Reassigning department clears `assigned_officer_id` and normalizes active statuses to `submitted`; terminal complaints cannot be reassigned. |
| 5 | **Priority Override & Close Complaint** | 1. `PATCH /api/v1/admin/complaints/{complaint_id}/priority` (mandatory `reason`)<br>2. `PATCH /api/v1/admin/complaints/{complaint_id}/status` (e.g. `resolved` -> `closed`) | Cannot set `status="resolved"` via generic status PATCH. |
| 6 | **Manage Departments** | `GET /api/v1/admin/departments`, `POST /api/v1/admin/departments`, `PATCH /api/v1/admin/departments/{id}`, `PATCH /api/v1/admin/departments/{id}/status` | Soft activation/deactivation preserves historical complaints. |
| 7 | **Manage Categories** | `GET /api/v1/admin/categories`, `POST /api/v1/admin/categories`, `PATCH /api/v1/admin/categories/{id}`, `PATCH /api/v1/admin/categories/{id}/status` | Configurable `default_department_id` and `default_sla_hours`. |
| 8 | **Manage Officers** | `GET /api/v1/admin/officers`, `POST /api/v1/admin/officers`, `PATCH /api/v1/admin/officers/{id}`, `PATCH /api/v1/admin/officers/{id}/status` | Supports search, department filter, and status toggle. |
| 9 | **Manage System Users** | `GET /api/v1/admin/users`, `POST /api/v1/admin/users`, `GET /api/v1/admin/users/{id}`, `PATCH /api/v1/admin/users/{id}/status` | Note: `GET /admin/users` returns a plain array (`list[UserResponse]`), and there is no `PATCH /admin/users/{id}` profile edit endpoint for Citizens/Admins. |
| 10 | **Admin Notifications & Profile** | `GET /api/v1/notifications*`, `PATCH /api/v1/notifications/*`, `GET/PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password` | Same shared endpoints. |

**Unavailable Admin Features:**
- Editing a Citizen/Admin profile via `/admin/users/{id}` (only status toggle exists on `/admin/users`; full edit exists only on `/admin/officers/{id}`).
- Viewing per-complaint individual Citizen feedback comments via a dedicated complaint endpoint (only aggregate/grouped feedback exists in `GET /api/v1/admin/analytics/feedback`).
- AI model management, duplicate-match review, or DBSCAN hotspot endpoints (not yet implemented — Phase 14).
