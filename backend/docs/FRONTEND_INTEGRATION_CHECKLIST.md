# Frontend Integration & Compatibility Checklist — SCMS

Share this checklist with the frontend developer to verify their existing React screens and API client against the actual implemented SCMS backend (`http://127.0.0.1:8000/api/v1`).

---

## 1. Environment, CORS & Authentication
- [ ] API base URL is configurable (`http://127.0.0.1:8000/api/v1`) rather than hardcoded.
- [ ] Frontend origin (`http://localhost:5173` or `http://localhost:3000`) matches backend `ALLOWED_ORIGINS`.
- [ ] Every protected request sends `Authorization: Bearer <access_token>`.
- [ ] Login uses `POST /api/v1/auth/login` with JSON `{ "email", "password" }` (not `OAuth2PasswordRequestForm` form-data).
- [ ] Session hydration calls `GET /api/v1/auth/me` on reload.
- [ ] `401 Unauthorized` clears client token and redirects to `/login` (no refresh-token endpoint exists).
- [ ] Logout clears client token locally (no `/auth/logout` endpoint exists).
- [ ] Error banners parse `response.error.message` and `response.error.details` (standardized error envelope).

## 2. Citizen Dashboard & Complaint Submission
- [ ] Citizen dashboard aggregates counts from `GET /api/v1/complaints/my` + `GET /api/v1/notifications/unread-count` (no dedicated citizen KPI summary endpoint exists).
- [ ] Category dropdown loads dynamically from `GET /api/v1/categories` **after** authentication (not unauthenticated).
- [ ] Submission (`POST /api/v1/complaints`) sends only `{ title, description, category_id, latitude, longitude, address_text?, incident_date? }` — no `status`, `citizen_id`, or `priority` fields (`extra="forbid"` rejects them).
- [ ] Optional `incident_date` picker sends `YYYY-MM-DD` (not ISO datetime) and prevents selecting future dates.
- [ ] Image uploads run as step 2 via `POST /api/v1/complaints/{id}/images` using `FormData` field `files` (max 5 images, max 5 MB each, JPG/PNG/WEBP).

## 3. Complaint Tracking, History, Feedback & Reopening
- [ ] Tracking ID search calls authenticated `GET /api/v1/complaints/track/{tracking_id}` (Citizen-only, returns `404` for unowned IDs).
- [ ] Protected complaint/resolution images are fetched with Bearer auth (`blob` + `URL.createObjectURL(...)`), never plain `<img src={download_url}>`.
- [ ] History calls `GET /api/v1/complaints/my/{id}/history` (and handles `remarks: null` cleanly for masked Admin override events).
- [ ] Feedback (`POST /api/v1/complaints/my/{id}/feedback`) is enabled only for `resolved`/`closed` complaints and handles `409 Conflict` for already-rated resolutions.
- [ ] Reopen (`POST /api/v1/complaints/my/{id}/reopen`) is enabled only when `status === "resolved"` and requires `reason` (`>= 5` chars).

## 4. AI Text Classification Display
- [ ] Reads `complaint.ai_text_analysis` and displays `predicted_label` + `confidence_score` as an **advisory** badge only when `status === "completed"` and `is_placeholder === false`.
- [ ] Gracefully handles `ai_text_analysis === null`, `is_placeholder === true`, or `status === "failed"` without breaking complaint views.
- [ ] Shows a clear fallback note if citizen's chosen category differs from `ai_suggested_category_id`.

## 5. AI Duplicate Suggestions & Human Review (Officer & Admin)
- [ ] Duplicate panel fetches `GET /api/v1/complaints/department/{id}/duplicates` (Officer, same dept) or `GET /api/v1/admin/complaints/{id}/duplicates` (Admin).
- [ ] Displays `similarity_score`, `matched_complaint.tracking_id`, `matched_complaint.incident_date`, and `date_assessment.date_uncertain` / `date_safety_decision`.
- [ ] Review buttons (`Confirm Duplicate` -> `"confirmed_duplicate"`, `Dismiss` -> `"dismissed"`) call `PATCH .../duplicates/{match_id}/review`.
- [ ] UI never implies complaints are automatically merged or rejected when flagged/confirmed.

## 6. Officer Dashboard & Workflows
- [ ] Loads department info from `GET /api/v1/users/officer/department`.
- [ ] Renders Assigned Queue (`GET /api/v1/complaints/assigned`) and Department Queue (`GET /api/v1/complaints/department`).
- [ ] Fetches complaint history via `GET /api/v1/complaints/department/{id}/history`.
- [ ] Status updates (`PATCH /api/v1/complaints/assigned/{id}/status`) send `expected_current_status` and handle `409 Conflict`.
- [ ] Officer UI never calls `PATCH .../status` with `"resolved"`; instead calls `POST /api/v1/complaints/assigned/{id}/resolve` (`resolution_notes`, `action_taken`) followed by optional `POST .../resolutions/{res_id}/images`.
- [ ] Does not expect `priority_override_reason` or individual citizen feedback comments on Officer views.

## 7. Admin Dashboard, Hotspot Map, Analytics & Error/Permission States
- [ ] Dashboard KPIs & charts wire all 12 metrics endpoints under `/api/v1/admin/analytics/*` (passing `start_date`/`end_date` as `YYYY-MM-DD`, rendering `null` averages as `"N/A"`).
- [ ] Hotspot map calls `GET /api/v1/admin/analytics/hotspots` (`eps_km`, `min_samples`, filters) and handles `cluster_count === 0` (`hotspots: []`) cleanly without crashing.
- [ ] Routing modals fetch active officers filtered by `department_id` (`GET /api/v1/admin/officers?department_id=...&is_active=true`) before assigning.
- [ ] Priority override modal enforces non-empty `reason` (`>= 5` chars) via `PATCH /api/v1/admin/complaints/{id}/priority`.
- [ ] Admin Users list handles `GET /api/v1/admin/users` returning a plain array (`UserResponse[]`), while Officers/Departments/Categories/Complaints return `{ items, total, skip, limit }`.
- [ ] Notifications panel uses `page` & `page_size` (`GET /api/v1/notifications`).
- [ ] Every role-restricted screen enforces route guards and handles `403 Forbidden` cleanly.
