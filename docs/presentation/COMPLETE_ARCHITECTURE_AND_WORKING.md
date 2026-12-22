# GrievAI — Complete Project Architecture, Folder Structure & Working Reference

---

## 1. System Overview & Tech Stack

**GrievAI** is a deterministic-first, AI-augmented Student Grievance Redressal Platform designed for colleges and universities. It works both **100% offline** (SQLite + local Ollama `llama3`/`bge-m3` + deterministic rules) and in **cloud/PostgreSQL (`pgvector`)** deployments.

| Layer | Technology | Role |
|---|---|---|
| **Frontend UI** | React 19, TypeScript 6, Vite 8, Tailwind CSS 3 | Role-based SPA for Students, Authorities, and Admins |
| **Backend API** | FastAPI, Pydantic v2, SQLAlchemy 2, Alembic | REST API, RBAC/JWT security, deterministic rules, non-blocking AI orchestration |
| **Background Worker** | Python CLI (`app.worker`) + `scikit-learn` | Scheduled 15-min TF-IDF/DBSCAN clustering & dual-clock SLA breach scanner |
| **Local AI Engine** | Ollama (`llama3` + `bge-m3`) / optional Groq | NLU triage extraction, 1024-dim dense embeddings, official response drafting |
| **Database** | SQLite (local offline) or PostgreSQL + `pgvector` | Persistent storage for users, cases, SLA clocks, embeddings, clusters, audit logs |

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TB
    Browser["React 19 Frontend (http://127.0.0.1:5173)<br/>auth/ | student/ | authority/ | admin/"]
    API["FastAPI Gateway (http://127.0.0.1:8000/api/v1)<br/>auth | grievances | ai | evidence | notifications | admin | analytics"]
    Rules["Deterministic Rules (app/rules/)<br/>Priority (Decimal Figure 3) | Routing | Two-Clock SLA | State Machine"]
    Services["Business Services (app/services/)<br/>ai_tasks | routing_service | duplicate_service | institutional_service | sla_service | grievance_service"]
    AI["Local AI Client (app/ai/)<br/>Ollama llama3 (NLU & Drafts) + bge-m3 (1024-dim Vectors)"]
    Worker["Background Worker (app/worker.py)<br/>--once or --interval-minutes 15 (DB-locked via worker_runs)"]
    DB[("Database (SQLite or PostgreSQL + pgvector)<br/>backend/grievai_offline.db | backend/storage/evidence/")]

    Browser -- "REST JSON + Bearer JWT" --> API
    API --> Rules
    API --> Services
    API -- "Reads / Writes" --> DB
    Services -. "Non-blocking BackgroundTasks" .-> AI
    Worker -- "Clustering + SLA Breach Scan" --> DB
```

---

## 3. Complete Repository Folder & File Structure

```text
GrievAI/
├── start-demo.ps1                     # One-click Windows PowerShell launcher (Ollama + API + Worker + Frontend)
├── package.json                       # Root workspace scripts (dev, build, lint, typecheck, test:frontend, test:backend, test:e2e)
├── README.md                          # Main setup & project overview
├── DEPLOYMENT.md                      # Render, Vercel, Supabase & Docker deployment guide
├── docker-compose.yml                 # Local multi-container stack
├── docker-compose.prod.yml            # Production multi-container stack
├── render.yaml / vercel.json / Procfile
├── GrievAI_Antigravity_Plan.md        # 14-phase verification & alignment execution plan
│
├── backend/
│   ├── alembic.ini                    # Alembic config pointing to backend/migrations/
│   ├── requirements.txt               # Python dependencies (fastapi, sqlalchemy, alembic, scikit-learn, pgvector, pytest, etc.)
│   ├── Dockerfile / entrypoint.sh     # Production container (runs `alembic upgrade head` fail-fast before Gunicorn)
│   ├── seed.py                        # Seeds Roles, Departments, Demo Users, Categories, Routing Rules & Figure 16 SLA Rules
│   ├── .env                           # Active backend environment config (ignored by git)
│   ├── grievai_offline.db             # Local SQLite database (ignored by git)
│   ├── storage/evidence/              # UUID-named uploaded evidence files (ignored by git)
│   ├── migrations/
│   │   ├── env.py
│   │   └── versions/
│   │       ├── cd1346307e2b_initial_23_tables.py
│   │       ├── 20261128_01_add_revoked_tokens.py
│   │       ├── 20261219_01_phase03_ai_provenance.py
│   │       ├── 20261219_02_phase04_embedding_revision.py
│   │       ├── 20261219_03_phase06_duplicate_review.py
│   │       ├── 20261219_04_phase07_routing_review.py
│   │       ├── 20261219_05_phase08_clustering_worker.py
│   │       └── 20261219_06_phase09_10_two_sla_clocks.py
│   ├── app/
│   │   ├── main.py                    # FastAPI app, CORS, security headers, /health, router registration
│   │   ├── models.py                  # SQLAlchemy ORM schema (Users, Grievances, AIAnalysis, SLABreach, AuditLog, WorkerRun, etc.)
│   │   ├── worker.py                  # Background worker CLI (`python -m app.worker --once` / `--interval-minutes 15`)
│   │   ├── core/
│   │   │   ├── config.py              # Pydantic settings + production secret/SSRF validation
│   │   │   ├── database.py            # SQLAlchemy engine, pooling, SessionLocal & get_db()
│   │   │   ├── security.py            # bcrypt hashing + HS256 JWT + jti revocation check
│   │   │   └── rate_limit.py          # Rate limiting + SQL LIKE wildcard escaping
│   │   ├── api/
│   │   │   ├── deps.py                # Auth, RBAC (`require_role`), IDOR/BOLA guard (`assert_grievance_access`), `build_user_response`
│   │   │   ├── auth.py                # /auth/register, /auth/login, /auth/logout, /auth/me
│   │   │   ├── grievances.py          # CRUD, /status, /assign, PATCH /triage-correction, /comments, /feedback
│   │   │   ├── ai.py                  # /ai-analysis, /related, /duplicate-evaluate, /duplicate-review, /response-draft
│   │   │   ├── evidence.py            # Magic-byte validated file upload & authorized download
│   │   │   ├── notifications.py       # /notifications, /{id}/read, /read-all
│   │   │   ├── admin.py               # Users, departments, categories, SLA rules, routing-confidence, audit-logs, worker-runs, cluster trigger
│   │   │   └── analytics.py           # /analytics/dashboard (server-side event-based KPIs)
│   │   ├── rules/
│   │   │   ├── priority.py            # Figure 3 Decimal scoring (`score_priority`), `PriorityPolicy`, emergency safeguard, `calculate_priority()`
│   │   │   ├── routing.py             # Active-department hierarchical routing (`resolve_department_routing_detailed`)
│   │   │   ├── sla.py                 # Figure 16 two-clock SLA calculation (`calculate_two_sla_deadlines`) & precedence
│   │   │   └── state_machine.py       # Valid status transition graph & role-level transition enforcement
│   │   ├── services/
│   │   │   ├── ai_tasks.py            # Background AI execution, stale-write protection (`input_revision`, `human_reviewed_at`), embedding repair
│   │   │   ├── routing_service.py     # Confidence-gated routing (0.80 default), `PENDING_REVIEW`, immediate `SAFETY_ALERT`
│   │   │   ├── duplicate_service.py   # `evaluate_duplicate_candidate()`, structured location parser, UTC time window, `canonical_pair()`
│   │   │   ├── institutional_service.py # TF-IDF (`char_wb` 3-5) + DBSCAN (`cosine`, `eps=0.35`, `min_samples=3`) clustering
│   │   │   ├── sla_service.py         # Dual-clock breach scan (`scan_sla_deadlines`) & `dedupe_key` notification emission
│   │   │   └── grievance_service.py   # Centralized status transitions (`resolved_at`, `reopened_at`, `sla_cycle`, `StatusHistory`, `AuditLog`)
│   │   ├── ai/
│   │   │   ├── ai_service.py          # OllamaClient (`format: "json"`), `prepare_grievance_text()`, prompt delimiters, `ValidatedAIOutput`
│   │   │   └── embeddings.py          # 1024-dim BGE-M3 validation & signed `cosine_similarity` in [-1, 1]
│   │   └── schemas/                   # Pydantic contracts (`auth.py`, `grievance.py`, `admin.py`, `notification.py`, `enums.py`)
│   ├── experiments/                   # Reproducible benchmark suite (`run_all_experiments.py`, `metrics.py`, `results_v1.json`, `datasets/`)
│   └── tests/                         # 71 automated pytest tests (70 passed, 1 PostgreSQL test skipped locally)
│
├── frontend/
│   ├── .env                           # `VITE_API_URL=http://127.0.0.1:8000/api/v1` (ignored by git)
│   ├── package.json / vite.config.ts / playwright.config.ts
│   ├── e2e/                           # 54 live Playwright browser & API tests
│   └── src/
│       ├── App.tsx / main.tsx / index.css
│       ├── api/api.ts                 # Axios client with Bearer JWT interceptor
│       ├── context/                   # AuthContext (clears cached keys on logout) & ToastContext
│       ├── components/                # PortalShell, Layouts, AIInsightCard, AIDraftEditor, Timeline, EvidenceGallery, UI primitives
│       ├── pages/
│       │   ├── auth/                  # Login, Register, NotFound
│       │   ├── student/               # Dashboard, SubmitGrievance, SubmissionSuccess, MyGrievances, GrievanceDetails, RateExperience, Notifications, Profile
│       │   ├── authority/             # Dashboard, GrievanceQueue, Workspace, ResolutionWorkspace, EscalationWorkspace, DuplicateReview, InformationRequest, Analytics, Notifications
│       │   └── admin/                 # Dashboard, AdminAnalytics, SystemInsights, InstitutionalIssues, InstitutionalIssueDetail, Users, Departments, Categories, SLA, AuditLogs
│       ├── services/                  # grievanceService, adminService, auditService, notificationService, aiEngine, storage, mockData
│       ├── utils/                     # userMapper.ts, urlSecurity.ts
│       ├── types/index.ts             # TypeScript domain interfaces
│       └── __tests__/                 # Vitest unit tests (10/10 passed)
│
└── docs/                              # Architecture, API, Runbook, Presentation Guides, PDF & Verification Reports
```

---

## 4. End-to-End Working Lifecycle (How Everything Connects)

### Step 1 — Authentication & Session Security (`auth.py`, `deps.py`, `security.py`)
1. Registration hashes passwords with `bcrypt`, normalizes emails to lowercase, and assigns `student` role (rejecting mass-assignment attempts).
2. Login verifies `bcrypt` and issues an `HS256` JWT carrying a unique `jti`.
3. Every protected route calls `get_current_active_user` -> rejects missing, expired, inactive-user, or `revoked_tokens` JWTs with `401`.
4. `assert_grievance_access` enforces object-level authorization (students see only their own cases; department authorities see only their department/unassigned/assigned cases; admins see all).

### Step 2 — Non-Blocking Grievance Submission (`grievances.py`)
1. Validates description (`422` if empty/whitespace) and category/subcategory hierarchy.
2. Generates sequential unique `GRV-YYYY-XXXX` code (with integrity retry).
3. Computes initial deterministic priority (with safety keyword safeguard) and **two SLA clocks** from UTC `created_at`:
   - `CRITICAL`: `2h` response / `12h` resolution
   - `HIGH`: `6h` response / `24h` resolution
   - `MEDIUM`: `12h` response / `48h` resolution
   - `LOW`: `24h` proposed response / `120h` resolution deadline
4. In **one transaction**, inserts `Grievance`, `StatusHistory` (`SUBMITTED`), `AIAnalysis` (`PENDING`), and `AuditLog` (`GRIEVANCE_SUBMITTED` — no private body copied).
5. Schedules `process_grievance_ai_sync` in the background and returns `201 Created` immediately.

### Step 3 — Background AI Triage, Embeddings & Stale-Write Protection (`ai_service.py`, `ai_tasks.py`, `embeddings.py`)
1. Loads text & `input_revision` and closes the DB session before slow HTTP calls.
2. Runs NLU (`llama3` with `format: "json"`) and Embeddings (`bge-m3`) concurrently via `asyncio.gather(..., return_exceptions=True)` so partial failure still saves whichever succeeded.
3. Sanitizes untrusted text with Unicode `NFKC` normalization and `<untrusted_grievance_data>` XML boundaries; validates JSON strictly with `ValidatedAIOutput` (`StrictBool`, finite scores).
4. Re-opens DB and checks `input_revision`, `human_reviewed_at`, and terminal status before writing (`SKIPPED_STALE` if modified concurrently).
5. Validates 1024-dim embedding (`validate_bge_m3_embedding` — `None` if unavailable/invalid, never zero vector) and stores signed `cosine_similarity` (`[-1, 1]`) candidates.

### Step 4 — Figure 3 Priority Math & Confidence-Aware Routing (`priority.py`, `routing_service.py`)
1. Computes exact `Decimal` priority from normalized `[0, 1]` rubric scores:
   - `P = 0.30 S* + 0.25 U* + 0.20 I* + 0.25 R*`
   - `P' = 1.00` if `R* >= 0.90`, else `P`
   - `CRITICAL` (`>= 0.80`), `HIGH` (`0.60–0.7999`), `MEDIUM` (`0.35–0.5999`), `LOW` (`< 0.35`).
2. Stores AI recommendation (`recommended_department_id`) separately from binding `assigned_department_id`.
3. Checks configurable confidence threshold (default `0.80`):
   - `>= 0.80` + active unambiguous rule + non-high-impact + non-fallback -> `AUTO_ROUTED`.
   - Otherwise -> `PENDING_REVIEW` (while **still** raising an immediate `SAFETY_ALERT` notification if `CRITICAL` or `safety_signal=True`).
4. Staff correction (`PATCH /grievances/{id}/triage-correction`) validates department + assignee together, sets `human_reviewed_at`, increments `input_revision`, and prevents future AI overwrites.

### Step 5 — Contextual Duplicate Review (`duplicate_service.py`, `ai.py`, `DuplicateReview.tsx`)
- `evaluate_duplicate_candidate()` combines semantic similarity (`>= 0.85` candidate, `0.75–0.85` related, `< 0.75` no candidate) with category, parsed block/floor/room location, 48-hour UTC window (`incident_date` preferred), and active status.
- Staff Confirm/Reject (`POST /grievances/{id}/duplicate-review`) stores `review_state` (`CONFIRMED`/`REJECTED`) and `primary_grievance_id` using canonical unordered pair ordering, leaving both cases' tracking codes and evidence intact.

### Step 6 — 15-Minute Clustering & Dual-Clock SLA Worker (`worker.py`, `institutional_service.py`, `sla_service.py`)
- **`discover_recurring_issues()`**: Partitions recent grievances by `(category_id, location_context)`, vectorizes with TF-IDF (`char_wb`, n-grams 3–5, L2 norm, smoothed IDF), runs DBSCAN (`eps=0.35`, `min_samples=3`, `cosine`), excludes noise `-1`, reconciles overlapping clusters, and counts total reports and distinct reporters separately.
- **`scan_sla_deadlines()`**: Evaluates `FIRST_RESPONSE` and `RESOLUTION` clocks independently (`now == deadline` is on time; `now > deadline` is breached), detects late completions between scans, respects `auto_escalate_on_breach`, uses system actor attribution, and emits `dedupe_key`-protected notifications.

### Step 7 — Resolution, Audit Trail & Event-Based Analytics (`grievance_service.py`, `admin.py`, `analytics.py`)
- First public staff comment records `first_responded_at` (internal notes do not).
- `RESOLVED` records `resolved_at`; `REOPENED` increments `sla_cycle` while preserving original `resolved_at`.
- `GET /analytics/dashboard` computes SLA compliance %, mean resolution time (`resolved_at - created_at`), breach counts, escalation delay, notification delivery %, and CSAT (`Feedback.satisfaction_rating`) server-side across the full authorized population.

---

## 5. Verification Status & Start Commands

- **Backend `pytest`:** `70 passed, 1 skipped` (`TEST_POSTGRES_URL` optional test skipped locally)
- **Playwright Live E2E (`npm run test:e2e`):** `54 passed` against live Backend (`:8000`) + Frontend (`:5173`) + Ollama (`:11434`)
- **Frontend Static & Unit:** `oxlint` (`0 warnings, 0 errors`), `tsc -b` (`0 errors`), `vitest` (`10 passed`), `vite build` (`2504 modules`)
- **Launch Command:**
  ```powershell
  cd e:\GrievAI
  powershell -ExecutionPolicy Bypass -File .\start-demo.ps1
  ```
