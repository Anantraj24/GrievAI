# GrievAI Project Structure & File Reference

This document maps every active folder and file in the repository so you know what each part does.

---

## 1. Repository Root (`/`)

| Path | Purpose |
|---|---|
| `backend/` | FastAPI + SQLAlchemy + Alembic backend, AI/ML pipeline, background worker, and pytest suite |
| `frontend/` | React + TypeScript + Vite + Tailwind CSS web application |
| `docs/` | Alignment reports, verification evidence, demo runbook, and project structure |
| `package.json` | Root workspace helper scripts (`npm run dev`, `npm run qa:static`, `npm run qa:unit`) |
| `docker-compose.yml` / `docker-compose.prod.yml` | Local & production Docker Compose orchestration |
| `render.yaml` / `vercel.json` / `Procfile` | Deployment manifests for Render and Vercel |
| `README.md` / `DEPLOYMENT.md` | Project overview and deployment guide |
| `GrievAI_Antigravity_Plan.md` | 14-phase research-alignment execution checklist |

---

## 2. Backend (`backend/`)

### Core Configuration & Entrypoints (`backend/` & `backend/app/`)
| File | What It Does |
|---|---|
| `backend/app/main.py` | FastAPI application entrypoint, CORS, security headers, health check, and router registration |
| `backend/app/models.py` | All SQLAlchemy ORM tables (`User`, `Role`, `Department`, `Category`, `Grievance`, `AIAnalysis`, `GrievanceEmbedding`, `GrievanceRelation`, `SLARule`, `DepartmentSLAPolicy`, `SLABreach`, `Notification`, `AuditLog`, `InstitutionalIssue`, `WorkerRun`, `SystemSetting`, etc.) |
| `backend/app/worker.py` | Scheduled background worker (`python -m app.worker --once` or `--interval-minutes 15`) running clustering + SLA scans with DB locking |
| `backend/seed.py` | Populates initial roles, departments, categories, Figure 16 SLA rules, and demo accounts |
| `backend/alembic.ini` & `backend/migrations/` | Alembic schema migration configuration and versioned migration scripts (`cd1346307e2b` through `20261219_06`) |
| `backend/entrypoint.sh` & `backend/Dockerfile` | Production container startup script (runs `alembic upgrade head` fail-fast before launching Gunicorn) |
| `backend/requirements.txt` | Python dependencies (`fastapi`, `sqlalchemy`, `alembic`, `scikit-learn`, `pgvector`, `httpx`, `pytest`, etc.) |

### `backend/app/core/` — Infrastructure & Security
| File | What It Does |
|---|---|
| `config.py` | Pydantic settings (`DATABASE_URL`, `SECRET_KEY`, `OLLAMA_*`, `GROQ_*`, `CORS_ORIGINS`) with SSRF & prod checks |
| `database.py` | SQLAlchemy engine, connection pooling, and `SessionLocal` / `get_db()` |
| `security.py` | Password hashing (`bcrypt`) and JWT creation/verification (`jti` revocation support) |
| `rate_limit.py` | In-memory rate limiting and SQL `LIKE` wildcard escaping |

### `backend/app/api/` — HTTP Route Handlers
| File | What It Does |
|---|---|
| `deps.py` | Auth dependencies (`get_current_active_user`, `require_role`, `assert_grievance_access`, `get_user_role`, `build_user_response`) |
| `auth.py` | `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/me` |
| `grievances.py` | Grievance CRUD, status updates, assignment, `PATCH /triage-correction`, comments (sets `first_responded_at`), and feedback |
| `ai.py` | `/grievances/{id}/ai-analysis`, `/related`, `/duplicate-evaluate`, `/duplicate-review`, `/response-draft` |
| `evidence.py` | Secure file upload (magic-byte + size validation) and IDOR-protected download |
| `notifications.py` | List user notifications and mark single/all as read |
| `admin.py` | User/department/category/SLA management, `GET /audit-logs`, `GET/PUT /settings/routing-confidence`, `/institutional-issues/discover`, `/worker-runs` |
| `analytics.py` | Server-side event-based `/analytics/dashboard` (SLA compliance %, mean resolution time, breaches, escalation delay, CSAT) |

### `backend/app/rules/` — Pure Deterministic Business Rules
| File | What It Does |
|---|---|
| `priority.py` | Figure 3 `Decimal`-based priority scoring (`score_priority`), `PriorityPolicy`, emergency safeguard, and `calculate_priority()` |
| `routing.py` | Active-department hierarchical routing (`resolve_department_routing_detailed`) with ambiguity detection |
| `sla.py` | Figure 16 two-clock SLA calculation (`first_response_hours`: 2/6/12/24, `resolution_hours`: 12/24/48/96) and department precedence |
| `state_machine.py` | Allowed status transitions and role-based transition permissions (`validate_transition`) |

### `backend/app/services/` — Business Workflows
| File | What It Does |
|---|---|
| `ai_tasks.py` | Async background AI pipeline (`process_grievance_ai`), embedding storage, stale-write guard, and `repair_missing_embeddings` |
| `routing_service.py` | Confidence-gated routing (`0.80` default), `PENDING_REVIEW` fallback, and immediate `SAFETY_ALERT` notifications |
| `duplicate_service.py` | Contextual duplicate evaluation (`evaluate_duplicate_candidate`), structured location parsing, and `canonical_pair()` |
| `institutional_service.py` | TF-IDF (`char_wb` 3–5) + DBSCAN (`cosine`, `eps=0.35`, `min_samples=3`) recurring issue clustering |
| `sla_service.py` | Dual-clock breach scanner (`scan_sla_deadlines`), policy-respecting escalation, and `dedupe_key` notifications |
| `grievance_service.py` | Centralized status transition service recording `resolved_at`, `reopened_at`, `sla_cycle`, `StatusHistory`, and `AuditLog` |

### `backend/app/ai/` & `backend/app/schemas/` & `backend/experiments/`
| Folder / File | What It Does |
|---|---|
| `app/ai/ai_service.py` | `OllamaClient` (Ollama + optional Groq), `prepare_grievance_text()`, prompt-injection sanitization, and `ValidatedAIOutput` |
| `app/ai/embeddings.py` | 1024-dim BGE-M3 validation (`validate_bge_m3_embedding`) and signed `cosine_similarity` in `[-1, 1]` |
| `app/schemas/` | Pydantic request/response contracts (`auth.py`, `grievance.py`, `admin.py`, `notification.py`, `enums.py`) |
| `experiments/` | Reproducible evaluation runner (`run_all_experiments.py`), exact metric formulas (`metrics.py`), and `datasets/synthetic_eval_v1.json` |
| `tests/` | Automated `pytest` suite (unit, security, integration, and Phase 01–13 verification tests) |

---

## 3. Frontend (`frontend/src/`)

| Folder / File | What It Does |
|---|---|
| `App.tsx`, `main.tsx`, `index.css` | React router, lazy-loaded role routes, providers, and Tailwind styles |
| `api/api.ts` | Configured Axios HTTP client with JWT interceptor |
| `context/AuthContext.tsx` | Authentication state, `/auth/me` hydration, and session cleanup on logout |
| `context/ToastContext.tsx` | Global toast notification provider |
| `components/PortalShell.tsx` & `*Layout.tsx` | Shared navigation shell and Student / Authority / Admin layouts |
| `components/common/` | Reusable domain widgets (`AIInsightCard.tsx`, `Badge.tsx`, `EvidenceGallery.tsx`, `Modal.tsx`, `EmptyState.tsx`, `ErrorBoundary.tsx`, `LoadingSkeleton.tsx`) |
| `components/grievances/` | Case workspace widgets (`AIDraftEditor.tsx`, `CommentThread.tsx`, `Timeline.tsx`) |
| `components/ui/` | Base UI primitives (`Button.tsx`, `FormControls.tsx`, `Panel.tsx`, `Avatar.tsx`) |
| `pages/auth/` | `Login.tsx`, `Register.tsx`, `NotFound.tsx` |
| `pages/student/` | Student portal (`StudentDashboard.tsx`, `SubmitGrievance.tsx`, `SubmissionSuccess.tsx`, `MyGrievances.tsx`, `GrievanceDetails.tsx`, `RateExperience.tsx`, `StudentNotifications.tsx`, `StudentProfile.tsx`) |
| `pages/authority/` | Authority portal (`AuthorityDashboard.tsx`, `GrievanceQueue.tsx`, `Workspace.tsx`, `ResolutionWorkspace.tsx`, `EscalationWorkspace.tsx`, `DuplicateReview.tsx`, `InformationRequest.tsx`, `AuthorityAnalytics.tsx`, `AuthorityNotifications.tsx`) |
| `pages/admin/` | Admin portal (`AdminDashboard.tsx`, `AdminAnalytics.tsx`, `SystemInsights.tsx`, `InstitutionalIssues.tsx`, `InstitutionalIssueDetail.tsx`, `AdminUsers.tsx`, `AdminDepartments.tsx`, `AdminCategories.tsx`, `AdminSLA.tsx`, `AdminAuditLogs.tsx`) |
| `services/` | API & client service modules (`grievanceService.ts`, `adminService.ts`, `auditService.ts`, `notificationService.ts`, `aiEngine.ts`, `storage.ts`, `mockData.ts`) |
| `utils/` | `userMapper.ts` (API user normalization) and `urlSecurity.ts` |
| `types/index.ts` | Shared TypeScript interfaces |
| `__tests__/` | Frontend Vitest unit tests |
