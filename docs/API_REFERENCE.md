# GrievAI REST API Specification (v1)

Base URL: `http://127.0.0.1:8000/api/v1`

---

## 1. Authentication Endpoints

### `POST /auth/register`
Register a new student account (`email`, `password`, `full_name`). Rejects weak/invalid inputs and duplicate emails.

### `POST /auth/login`
Authenticate with `email` and `password` to receive a Bearer JWT (`access_token`, `token_type`, `role`, `user_id`).

### `POST /auth/logout`
Revoke the current JWT (`jti` recorded in `revoked_tokens`) so the token cannot be reused.

### `GET /auth/me`
Retrieve authenticated user's profile (`Authorization: Bearer <token>`).

---

## 2. Grievance Management Endpoints

### `POST /grievances`
Submit a grievance (`title`, `description`, `location`, `incident_date`, `is_anonymous`, optional `category_id`/`subcategory_id`). Saves the grievance, unique `grievance_code`, two SLA deadlines (`first_response_deadline`, `sla_deadline`), initial `StatusHistory`, `PENDING` `AIAnalysis`, and `AuditLog` in one transaction.

### `GET /grievances`
Paginated list scoped by role (`status`, `priority`, `department_id`, `category_id`, `search`, `page`, `page_size`).

### `GET /grievances/{id}`
Full grievance details including internal-note filtering for students, timeline, evidence, feedback, routing metadata, and consistent `ai_analysis` breakdown.

### `POST /grievances/{id}/status`
Execute a validated state-machine transition (`status`, `reason`). Records `resolved_at`, `reopened_at`, `sla_cycle`, `StatusHistory`, `AuditLog`, and deduplicated notifications.

### `POST /grievances/{id}/assign`
Assign case to an active `authority` or `admin` user (`assigned_to_user_id`, optional `department_id`, `notes`), validating department + assignee together.

### `PATCH /grievances/{id}/triage-correction`
Staff (`authority`/`admin`) correction of `category_id`, `subcategory_id`, `priority`, `assigned_department_id`, `assigned_to_user_id`, `reason`, and optional `expected_revision`. Locks `human_reviewed_at` and increments `input_revision` against stale AI overwrites.

### `POST /grievances/{id}/comments`
Post a student-visible comment or internal staff note (`content`, `is_internal_only`). First public staff reply records `first_responded_at`.

### `POST /grievances/{id}/feedback`
Owner-only 1–5 star rating (`rating`, `tags`, `feedback_text`) after resolution.

---

## 3. Evidence & File Upload Endpoints

### `POST /grievances/{id}/evidence`
Multipart upload (`file`, `is_resolution`). Validates extension, `<= 10 MB`, and magic bytes (PDF, PNG, JPG, WEBP, DOCX).

### `GET /grievances/{id}/evidence/{evidence_id}`
Authorized download with object-level ownership/department check and `X-Content-Type-Options: nosniff`.

---

## 4. AI Intelligence & Duplicate Review Endpoints

### `GET /grievances/{id}/ai-analysis`
Latest structured AI analysis with `provider`, `model_name`, `model_version`, `fallback`, `fallback_reason`, `status`, `stage`, `scoring_breakdown`, and `priority_reasons`.

### `GET /grievances/{id}/related`
Semantic similarity search (`threshold` default `0.75`, `limit`, `candidate_limit`) scoped to authorized cases.

### `GET /grievances/{id}/duplicate-evaluate?target_id=<uuid>`
Evaluate contextual `DuplicateDecision` (`similarity_score`, `category_match`, `location_match`, `time_match`, `time_source`, `conflicts`, `missing_inputs`, `proposed_relation`) and existing `review_state`.

### `POST /grievances/{id}/duplicate-review`
Persistently `CONFIRMED` or `REJECTED` relation (`target_id`, `decision`, optional `primary_id`, `reason`, `relation_type`) with dual-case authorization and conflict protection, without erasing or closing either case.

### `POST /grievances/{id}/response-draft`
Generate tone-calibrated (`Formal`, `Empathetic`, `Direct`) staff response draft using prompt-isolated input.

---

## 5. In-App Notifications

- `GET /notifications` (`unread_only`, `limit`)
- `POST /notifications/{id}/read`
- `POST /notifications/read-all`

---

## 6. Admin & Analytics Endpoints

- `GET /admin/users`, `POST /admin/users`, `PATCH /admin/users/{id}`
- `GET /admin/departments`, `POST /admin/departments`, `PUT /admin/departments/{id}`
- `GET /admin/categories`, `POST /admin/categories`
- `GET /admin/sla-rules`, `PUT /admin/sla-rules/{priority}` (updates `hours`, `first_response_hours`, `auto_escalate_on_breach`)
- `GET /admin/settings/routing-confidence`, `PUT /admin/settings/routing-confidence`
- `GET /admin/institutional-issues`, `POST /admin/institutional-issues/discover`
- `GET /admin/worker-runs`
- `GET /admin/audit-logs` (`page`, `page_size`, `action`, `actor_role`, `search`)
- `GET /analytics/dashboard` (`start_date`, `end_date`, `department_id`) — full-population event-based SLA compliance %, mean resolution hours (`resolved_at - created_at`), breach counts, escalation delay, notification delivery rate, and CSAT.
