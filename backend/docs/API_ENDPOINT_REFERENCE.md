# API Endpoint Reference — SCMS Backend (v0.1.0)

**Base URL:** `http://127.0.0.1:8000`  
**API v1 Prefix:** `/api/v1`  
**Total Verified Unique Paths:** `79` (`90` HTTP operations, `90` unique OpenAPI operationIds)  
**Machine-Readable Spec:** [openapi.json](./openapi.json)

---

## 0. Root & Health

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/` | Root API welcome & links | None | Public | — | — | `dict[str, str]` (`200`) | — |
| `GET` | `/api/v1/health` | Liveness & PostgreSQL readiness check | None | Public | — | — | `HealthResponse` (`200`) | — |

---

## 1. Authentication & Profile

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Register new Citizen account | None | Public | — | `CitizenRegisterRequest` (`full_name`, `email`, `password`; opt: `phone`, `address`) | `UserResponse` (`201`) | `409`, `422` |
| `POST` | `/api/v1/auth/login` | Authenticate & issue Bearer JWT | None | Public | — | `LoginRequest` (`email`, `password`) | `TokenResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/auth/me` | Fetch current authenticated user | Bearer | Any active | — | — | `UserResponse` (`200`) | `401`, `403` |
| `PATCH` | `/api/v1/auth/me` | Update own profile | Bearer | Any active | — | `UserProfileUpdateRequest` (opt: `full_name`, `phone`, `address`) | `UserResponse` (`200`) | `401`, `403`, `422` |
| `POST` | `/api/v1/auth/change-password` | Change own password | Bearer | Any active | — | `ChangePasswordRequest` (`current_password`, `new_password`) | `APIResponse[None]` (`200`) | `400`, `401`, `403`, `422` |

---

## 2. Citizen Profile & Citizen Complaints

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/users/citizen/profile` | Citizen-only profile endpoint | Bearer | `citizen` | — | — | `UserResponse` (`200`) | `401`, `403` |
| `POST` | `/api/v1/complaints` | Submit a new complaint (+ triggers post-commit XLM-R classification & E5 v2.1 duplicate detection) | Bearer | `citizen` | — | `ComplaintCreateRequest` (`title`, `description`, `category_id`, `latitude`, `longitude`; opt: `address_text`, `incident_date` `YYYY-MM-DD` not future) | `ComplaintResponse` (`201`) | `400`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/complaints/my` | List own complaints | Bearer | `citizen` | Query: `status`, `category_id`, `skip` (0), `limit` (20, max 100) | — | `PaginatedComplaintResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/complaints/my/{complaint_id}` | Get own complaint details | Bearer | `citizen` (owner) | Path: `complaint_id` | — | `ComplaintResponse` (`200`) | `401`, `403`, `404` |

> **`ComplaintResponse` AI & Date Fields:** Includes `incident_date` (optional `date`, separate from `created_at`), `ai_suggested_category_id` (`int | null`), `ai_suggested_priority` (`PriorityLevel | null`), `ai_text_analysis` (`AITextAnalysisSummary | null`), `final_priority`, `due_at`, `is_escalated`, `escalated_at`, and `is_overdue`.

---

## 3. Complaint Images

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/v1/complaints/{complaint_id}/images` | Upload images to own complaint (max 5 total, 5 MB each, JPG/PNG/WEBP) | Bearer | `citizen` (owner) | Path: `complaint_id` | `multipart/form-data`: `files` (`list[UploadFile]`) | `ComplaintImageUploadResponse` (`201`) | `400`, `401`, `403`, `404`, `413`, `415` |
| `GET` | `/api/v1/complaints/{complaint_id}/images` | List complaint image metadata | Bearer | `citizen` (owner), `officer` (same dept), `admin` | Path: `complaint_id` | — | `list[ComplaintImageResponse]` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/complaints/{complaint_id}/images/{image_id}` | Download/view complaint image binary | Bearer | `citizen` (owner), `officer` (same dept), `admin` | Path: `complaint_id`, `image_id` | — | `FileResponse` (`200`, inline) | `401`, `403`, `404` |

---

## 4. Categories and Departments

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/departments` | List active departments | Bearer | Any active | Query: `search`, `skip` (0), `limit` (50, max 100) | — | `PaginatedDepartmentResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/categories` | List active categories with default department | Bearer | Any active | Query: `department_id`, `search`, `skip` (0), `limit` (50, max 100) | — | `PaginatedCategoryResponse` (`200`) | `401`, `403`, `422` |
| `POST` | `/api/v1/admin/departments` | Create department | Bearer | `admin` | — | `DepartmentCreateRequest` (`name`, `code`; opt: `description`) | `DepartmentResponse` (`201`) | `401`, `403`, `409`, `422` |
| `GET` | `/api/v1/admin/departments` | List all departments | Bearer | `admin` | Query: `search`, `is_active`, `skip` (0), `limit` (50, max 100) | — | `PaginatedDepartmentResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/departments/{department_id}` | Get department by ID | Bearer | `admin` | Path: `department_id` | — | `DepartmentResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/departments/{department_id}` | Update department | Bearer | `admin` | Path: `department_id` | `DepartmentUpdateRequest` (opt: `name`, `code`, `description`) | `DepartmentResponse` (`200`) | `401`, `403`, `404`, `409`, `422` |
| `PATCH` | `/api/v1/admin/departments/{department_id}/status` | Activate/deactivate department | Bearer | `admin` | Path: `department_id` | `DepartmentStatusUpdateRequest` (`is_active`) | `DepartmentResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `POST` | `/api/v1/admin/categories` | Create category | Bearer | `admin` | — | `CategoryCreateRequest` (`name`, `default_department_id`; opt: `slug`, `description`, `default_sla_hours`=72) | `CategoryResponse` (`201`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `GET` | `/api/v1/admin/categories` | List all categories | Bearer | `admin` | Query: `search`, `department_id`, `is_active`, `skip` (0), `limit` (50, max 100) | — | `PaginatedCategoryResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/categories/{category_id}` | Get category by ID | Bearer | `admin` | Path: `category_id` | — | `CategoryResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/categories/{category_id}` | Update category | Bearer | `admin` | Path: `category_id` | `CategoryUpdateRequest` (opt: `name`, `slug`, `description`, `default_department_id`, `default_sla_hours`) | `CategoryResponse` (`200`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `PATCH` | `/api/v1/admin/categories/{category_id}/status` | Activate/deactivate category | Bearer | `admin` | Path: `category_id` | `CategoryStatusUpdateRequest` (`is_active`) | `CategoryResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |

---

## 5. Officer Operations

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/users/officer/department` | Get Officer/Admin department context | Bearer | `officer`, `admin` | — | — | `OfficerDepartmentContextResponse` (`200`) | `401`, `403` |
| `GET` | `/api/v1/complaints/assigned` | List complaints assigned to self | Bearer | `officer` | Query: `status`, `category_id`, `skip` (0), `limit` (20, max 100) | — | `PaginatedComplaintResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/complaints/assigned/{complaint_id}` | Get assigned complaint details | Bearer | `officer` | Path: `complaint_id` | — | `ComplaintResponse` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/complaints/department` | List complaints in own department | Bearer | `officer` | Query: `status`, `category_id`, `skip` (0), `limit` (20, max 100) | — | `PaginatedComplaintResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/complaints/department/{complaint_id}` | Get department complaint details | Bearer | `officer` | Path: `complaint_id` | — | `ComplaintResponse` (`200`) | `401`, `403`, `404` |

---

## 6. AI Duplicate Detection & Human Review

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/admin/duplicates` | List paginated global duplicate review queue | Bearer | `admin` | Query: `review_status`, `department_id`, `category_id`, `date_uncertain`, `min_similarity`, `skip` (0), `limit` (20, max 100) | — | `PaginatedGlobalDuplicateQueueResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/complaints/department/{complaint_id}/duplicates` | List flagged duplicate suggestions & date assessment for complaint in own department | Bearer | `officer` (same dept) | Path: `complaint_id` | — | `DuplicateMatchListResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/complaints/department/{complaint_id}/duplicates/{match_id}/review` | Confirm or dismiss a duplicate suggestion (human decision; never auto-merges) | Bearer | `officer` (same dept) | Path: `complaint_id`, `match_id` | `DuplicateMatchReviewRequest` (`review_status`: `"confirmed_duplicate"` \| `"dismissed"`) | `DuplicateMatchResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/admin/complaints/{complaint_id}/duplicates` | List flagged duplicate suggestions & date assessment for any complaint | Bearer | `admin` | Path: `complaint_id` | — | `DuplicateMatchListResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/complaints/{complaint_id}/duplicates/{match_id}/review` | Admin confirm or dismiss a duplicate suggestion (never auto-merges) | Bearer | `admin` | Path: `complaint_id`, `match_id` | `DuplicateMatchReviewRequest` (`review_status`: `"confirmed_duplicate"` \| `"dismissed"`) | `DuplicateMatchResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |

---

## 7. Admin User, Officer & Complaint Routing Management

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/v1/admin/users` | Create Citizen, Officer, or Admin | Bearer | `admin` | — | `AdminCreateUserRequest` (`full_name`, `email`, `password`, `role`; `department_id` req if `officer`; opt: `phone`, `address`) | `UserResponse` (`201`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `GET` | `/api/v1/admin/users` | List system users with search & filters | Bearer | `admin` | Query: `role`, `department_id`, `is_active`, `search`, `skip` (0), `limit` (50, max 100) | — | `PaginatedUserResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/users/{user_id}` | Get user by ID | Bearer | `admin` | Path: `user_id` | — | `UserResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/users/{user_id}` | Safely update editable user fields or status | Bearer | `admin` | Path: `user_id` | `AdminUserUpdateRequest` (opt: `full_name`, `phone`, `address`, `department_id`, `is_active`; forbids `role`/`password`/`email`) | `UserResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `PATCH` | `/api/v1/admin/users/{user_id}/status` | Activate/deactivate user account | Bearer | `admin` | Path: `user_id` | `AdminUserStatusUpdateRequest` (`is_active`) | `UserResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `POST` | `/api/v1/admin/officers` | Create Officer assigned to active dept | Bearer | `admin` | — | `OfficerCreateRequest` (`full_name`, `email`, `password`, `department_id`; opt: `phone`, `address`) | `OfficerResponse` (`201`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `GET` | `/api/v1/admin/officers` | List Officers with filters | Bearer | `admin` | Query: `department_id`, `is_active`, `search`, `skip` (0), `limit` (50, max 100) | — | `PaginatedOfficerResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/officers/{officer_id}` | Get Officer by ID | Bearer | `admin` | Path: `officer_id` | — | `OfficerResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/officers/{officer_id}` | Update Officer details or department | Bearer | `admin` | Path: `officer_id` | `OfficerUpdateRequest` (opt: `full_name`, `department_id`, `phone`, `address`) | `OfficerResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `PATCH` | `/api/v1/admin/officers/{officer_id}/status` | Activate/deactivate Officer | Bearer | `admin` | Path: `officer_id` | `OfficerStatusUpdateRequest` (`is_active`) | `OfficerResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/admin/complaints` | List complaints across all depts with search & filters | Bearer | `admin` | Query: `department_id`, `status`, `category_id`, `search`, `priority`, `is_escalated`, `assigned_officer_id`, `start_date`, `end_date`, `skip` (0), `limit` (20, max 100) | — | `PaginatedAdminComplaintResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/complaints/{complaint_id}` | Get any complaint details | Bearer | `admin` | Path: `complaint_id` | — | `AdminComplaintResponse` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/admin/complaints/{complaint_id}/department` | Reassign complaint department | Bearer | `admin` | Path: `complaint_id` | `ComplaintDepartmentReassignRequest` (`department_id`; opt: `reason`) | `AdminComplaintResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `PATCH` | `/api/v1/admin/complaints/{complaint_id}/officer` | Assign/reassign eligible Officer | Bearer | `admin` | Path: `complaint_id` | `ComplaintOfficerAssignRequest` (`officer_id`; opt: `reason`) | `AdminComplaintResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/admin/complaints/{complaint_id}/assignments` | View assignment audit history | Bearer | `admin` | Path: `complaint_id` | — | `list[ComplaintAssignmentResponse]` (`200`) | `401`, `403`, `404` |

---

## 8. Tracking and Status Management

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/complaints/track/{tracking_id}` | Track own complaint by tracking ID | Bearer | `citizen` (owner) | Path: `tracking_id` | — | `ComplaintResponse` (`200`) | `400`, `401`, `403`, `404` |
| `GET` | `/api/v1/complaints/my/{complaint_id}/history` | Citizen view own complaint history (override remarks masked) | Bearer | `citizen` (owner) | Path: `complaint_id` | — | `list[ComplaintHistoryResponse]` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/complaints/department/{complaint_id}/history` | Officer view dept complaint history (override remarks masked) | Bearer | `officer` (same dept) | Path: `complaint_id` | — | `list[ComplaintHistoryResponse]` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/admin/complaints/{complaint_id}/history` | Admin view full complaint history (includes remarks) | Bearer | `admin` | Path: `complaint_id` | — | `list[ComplaintHistoryResponse]` (`200`) | `401`, `403`, `404` |
| `PATCH` | `/api/v1/complaints/assigned/{complaint_id}/status` | Officer update assigned complaint status (cannot set `resolved`) | Bearer | `officer` (assigned) | Path: `complaint_id` | `ComplaintStatusUpdateRequest` (`status`; opt: `remarks`, `expected_current_status`) | `ComplaintResponse` (`200`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `PATCH` | `/api/v1/admin/complaints/{complaint_id}/status` | Admin update complaint status (cannot set `resolved`) | Bearer | `admin` | Path: `complaint_id` | `ComplaintStatusUpdateRequest` (`status`; opt: `remarks`, `expected_current_status`) | `AdminComplaintResponse` (`200`) | `400`, `401`, `403`, `404`, `409`, `422` |

---

## 9. Resolution and Evidence

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/v1/complaints/assigned/{complaint_id}/resolve` | Submit formal resolution & mark `resolved` | Bearer | `officer` (assigned) | Path: `complaint_id` | `ResolutionCreateRequest` (`resolution_notes`, `action_taken`) | `ResolutionResponse` (`201`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `POST` | `/api/v1/complaints/assigned/{complaint_id}/resolutions/{resolution_id}/images` | Upload resolution evidence images (max 5 per resolution) | Bearer | `officer` (assigned) | Path: `complaint_id`, `resolution_id` | `multipart/form-data`: `files` (`list[UploadFile]`) | `ResolutionImageUploadResponse` (`201`) | `400`, `401`, `403`, `404`, `413`, `415` |
| `GET` | `/api/v1/complaints/{complaint_id}/resolutions` | List resolutions for a complaint | Bearer | `citizen` (owner), `officer` (same dept), `admin` | Path: `complaint_id` | — | `list[ResolutionResponse]` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/complaints/{complaint_id}/resolutions/{resolution_id}/images` | List resolution evidence metadata | Bearer | `citizen` (owner), `officer` (same dept), `admin` | Path: `complaint_id`, `resolution_id` | — | `list[ResolutionImageResponse]` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/complaints/{complaint_id}/resolutions/{resolution_id}/images/{image_id}` | Download/view resolution evidence binary | Bearer | `citizen` (owner), `officer` (same dept), `admin` | Path: `complaint_id`, `resolution_id`, `image_id` | — | `FileResponse` (`200`, inline) | `401`, `403`, `404` |

---

## 10. Feedback and Reopening

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/v1/complaints/my/{complaint_id}/feedback` | Submit 1–5 rating for latest resolution | Bearer | `citizen` (owner) | Path: `complaint_id` | `FeedbackCreateRequest` (`rating` 1..5; opt: `comments`) | `FeedbackResponse` (`201`) | `400`, `401`, `403`, `404`, `409`, `422` |
| `GET` | `/api/v1/complaints/my/{complaint_id}/feedback` | List feedback submitted for own complaint | Bearer | `citizen` (owner) | Path: `complaint_id` | — | `list[FeedbackResponse]` (`200`) | `401`, `403`, `404` |
| `GET` | `/api/v1/admin/feedback` | List citizen feedback across complaints | Bearer | `admin` | Query: `rating`, `min_rating`, `max_rating`, `department_id`, `officer_id`, `start_date`, `end_date`, `skip` (0), `limit` (20, max 100) | — | `PaginatedAdminFeedbackResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/complaints/{complaint_id}/feedback` | View citizen feedback for any complaint | Bearer | `admin` | Path: `complaint_id` | — | `list[AdminFeedbackResponse]` (`200`) | `401`, `403`, `404` |
| `POST` | `/api/v1/complaints/my/{complaint_id}/reopen` | Reopen a `resolved` complaint with reason | Bearer | `citizen` (owner) | Path: `complaint_id` | `ComplaintReopenRequest` (`reason`) | `ComplaintResponse` (`200`) | `400`, `401`, `403`, `404`, `422` |

---

## 11. Priority and SLA

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body (Required Fields) | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `PATCH` | `/api/v1/admin/complaints/{complaint_id}/priority` | Override complaint `final_priority` with mandatory reason | Bearer | `admin` | Path: `complaint_id` | `ComplaintPriorityOverrideRequest` (`priority`, `reason`) | `AdminComplaintResponse` (`200`) | `401`, `403`, `404`, `422` |
| `GET` | `/api/v1/admin/complaints/overdue` | List overdue non-terminal complaints | Bearer | `admin` | Query: `skip` (0), `limit` (20, max 100) | — | `PaginatedAdminComplaintResponse` (`200`) | `401`, `403`, `422` |
| `POST` | `/api/v1/admin/complaints/escalate-overdue` | Idempotently escalate all eligible overdue complaints | Bearer | `admin` | — | — | `EscalationSummaryResponse` (`200`) | `401`, `403` |

---

## 12. Notifications

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Request Body | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/notifications` | List own notifications (newest first) | Bearer | Any active | Query: `is_read`, `page` (1), `page_size` (20, max 100) | — | `NotificationListResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/notifications/unread-count` | Get unread notification count | Bearer | Any active | — | — | `UnreadNotificationCountResponse` (`200`) | `401`, `403` |
| `PATCH` | `/api/v1/notifications/read-all` | Mark all own notifications as read | Bearer | Any active | — | — | `MarkAllNotificationsReadResponse` (`200`) | `401`, `403` |
| `PATCH` | `/api/v1/notifications/{notification_id}/read` | Mark single owned notification as read | Bearer | Any active | Path: `notification_id` | — | `NotificationResponse` (`200`) | `401`, `403`, `404` |

---

## 13. Admin Analytics & DBSCAN Hotspots (All Admin-Only, Read-Only)

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/admin/analytics/overview` | Top-level dashboard KPIs | Bearer | `admin` | Query: `start_date`, `end_date` | `DashboardOverviewResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/complaints/status` | Counts & % per `ComplaintStatus` | Bearer | `admin` | Query: `start_date`, `end_date` | `StatusAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/departments` | Department-wise metrics | Bearer | `admin` | Query: `start_date`, `end_date` | `DepartmentAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/categories` | Category-wise metrics | Bearer | `admin` | Query: `start_date`, `end_date` | `CategoryAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/priorities` | Priority, AI suggestion & override counts | Bearer | `admin` | Query: `start_date`, `end_date` | `PriorityAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/sla` | SLA compliance vs overdue workload | Bearer | `admin` | Query: `start_date`, `end_date` | `SLAAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/escalations` | Escalation breakdowns | Bearer | `admin` | Query: `start_date`, `end_date` | `EscalationAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/officers` | Officer workload & resolution metrics | Bearer | `admin` | Query: `department_id`, `start_date`, `end_date`, `skip` (0), `limit` (50, max 100) | `OfficerAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/resolutions` | Resolution counts & avg hours | Bearer | `admin` | Query: `start_date`, `end_date` | `ResolutionAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/feedback` | Citizen rating distribution & averages | Bearer | `admin` | Query: `start_date`, `end_date` | `FeedbackAnalyticsResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/trends` | Chronological lifecycle trends | Bearer | `admin` | Query: `interval` (`day`\|`week`\|`month`, def `day`), `start_date`, `end_date` | `ComplaintTrendResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/locations` | Privacy-safe GPS points & grid clusters | Bearer | `admin` | Query: `start_date`, `end_date`, `precision` (0..4), `skip` (0), `limit` (200, max 500) | `GeographicComplaintResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/hotspots` | DBSCAN haversine geographic hotspot clusters | Bearer | `admin` | Query: `eps_km` (0..100), `min_samples` (2..1000), `start_date`, `end_date`, `category_id`, `status` | `HotspotAnalysisResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/ai` | AI model operational status & recorded inference stats | Bearer | `admin` | Query: `start_date`, `end_date` | `AIAnalyticsOverviewResponse` (`200`) | `401`, `403`, `422` |
| `GET` | `/api/v1/admin/analytics/duplicates` | Real duplicate match & audit suppression stats | Bearer | `admin` | Query: `start_date`, `end_date` | `DuplicateAnalyticsResponse` (`200`) | `401`, `403`, `422` |

---

## 14. Admin Reports & Exports (Admin-Only)

| Method | Exact Endpoint URL | Purpose | Auth | Allowed Roles | Params | Response Schema | Error Codes |
|---|---|---|---|---|---|---|---|
| `GET` | `/api/v1/admin/reports/complaints/export` | Export filtered privacy-safe complaint operational report (`csv` or `json`) | Bearer | `admin` | Query: `format` (`csv`\|`json`, def `csv`), `department_id`, `status`, `category_id`, `priority`, `is_escalated`, `assigned_officer_id`, `search`, `start_date`, `end_date` | `StreamingResponse` (`text/csv`) or `AdminComplaintReportResponse` (`200`) | `401`, `403`, `422` |
