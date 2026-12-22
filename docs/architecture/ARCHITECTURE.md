# GrievAI: Institutional Student Grievance Resolution Architecture

## 1. System Topology Overview

GrievAI combines a **deterministic rules & state-machine core** with optional **local LLM/embedding inference (Ollama)** and a **scheduled clustering & SLA background worker**. All submissions, routing decisions, SLA clocks, audit events, and analytics remain operational even when external or local AI services are offline.

```mermaid
graph TD
    Client["React 19 + TypeScript SPA (frontend/)"] -->|HTTPS / REST + JWT| Gateway["FastAPI Backend (backend/app/main.py)"]
    Gateway --> AuthRouter["auth.py — Register, Login, Logout/Revoke, /me"]
    Gateway --> GrievanceRouter["grievances.py — CRUD, Status, Assign, Triage Correction"]
    Gateway --> AIRouter["ai.py — Analysis, Related, Duplicate Evaluate/Review, Drafts"]
    Gateway --> EvidenceRouter["evidence.py — Magic-Byte Upload & IDOR Download"]
    Gateway --> AdminRouter["admin.py — Users, Taxonomy, SLA, Confidence, Audit Logs"]
    Gateway --> AnalyticsRouter["analytics.py — Event-Based Institutional Metrics"]

    Gateway -->|Non-blocking BackgroundTasks| AITaskWorker["services/ai_tasks.py"]
    AITaskWorker -->|Prompt-Safe NLU| OllamaLLM["Ollama LLM (llama3 / optional Groq)"]
    AITaskWorker -->|1024-dim Dense Embeddings| OllamaEmbed["BGE-M3 Vector Encoder"]
    AITaskWorker -->|Provisional Scoring & Gate| RuleEngine["rules/ + services/routing_service.py"]

    Worker["worker.py — Scheduled Background Worker (--once / 15-min)"] -->|TF-IDF + DBSCAN| ClusterSvc["services/institutional_service.py"]
    Worker -->|Dual-Clock Breach Scan| SLASvc["services/sla_service.py"]

    Gateway --> DB[("PostgreSQL + pgvector OR SQLite (Offline)")]
    Worker --> DB
```

---

## 2. Core Architectural Pillars

### A. Deterministic-First Dual Intelligence (`rules/`, `services/`, `ai/`)
1. **Priority Engine (`app/rules/priority.py`)**:
   - Exact `Decimal` Figure 3 scoring on `[0, 10]` rubric (`S`, `U`, `I`, `R`) normalized to `[0, 1]`:
     `P = 0.30 S* + 0.25 U* + 0.20 I* + 0.25 R*`, `P' = 1.00` when `R* >= 0.90`, cutoffs `0.35 / 0.60 / 0.80`.
   - Separate deterministic `emergency_safeguard` guarantees critical safety keywords trigger `CRITICAL` even during AI outages.
2. **Confidence-Aware Routing (`app/rules/routing.py`, `app/services/routing_service.py`)**:
   - Separates AI `recommended_department_id` from binding `assigned_department_id`.
   - Enforces configurable confidence threshold (default `0.80`); low-confidence, fallback, high-impact, unmapped, or ambiguous cases route to `PENDING_REVIEW` while still raising immediate `SAFETY_ALERT` notifications on critical safety cases.
3. **Contextual Duplicate Detection & Persistent Review (`app/ai/embeddings.py`, `app/services/duplicate_service.py`)**:
   - Validates 1024-dim finite nonzero BGE-M3 vectors and computes signed cosine similarity in `[-1, 1]` (exact dense scan complexity `O(nd)` over `n` candidate vectors of dimension `d = 1024`, or pgvector `<=>` on PostgreSQL).
   - `evaluate_duplicate_candidate()` combines similarity (`0.75` related, `0.85` candidate) with category, structured campus/block/room location, UTC time window (48h default), and active status.
   - Human confirm/reject decisions persist in `grievance_relations` (`review_state`, `primary_grievance_id`) without erasing or auto-closing either student case.
4. **Two SLA Clocks & Scheduled Worker (`app/rules/sla.py`, `app/services/sla_service.py`, `app/services/institutional_service.py`, `app/worker.py`)**:
   - Response and resolution deadlines computed from submission UTC time (`CRITICAL`: 2h/12h, `HIGH`: 6h/24h, `MEDIUM`: 12h/48h, `LOW`: 24h/120h — distinguishing resolution deadlines from proposed response targets), with `DepartmentSLAPolicy -> SLARule -> AUTHORITATIVE_SLA_CONFIG` precedence.
   - Dedicated worker runs `discover_recurring_issues()` (TF-IDF `char_wb` 3–5 + DBSCAN cosine `eps=0.35`, `min_samples=3`) and `scan_sla_deadlines()` (independent clocks, equality-at-deadline on time, `dedupe_key` notifications) under DB-backed `WorkerRun` locking.

### B. Security & Integrity Controls
- **Authentication & Revocation**: `bcrypt` password hashes, `HS256` JWTs with `jti` persisted in `revoked_tokens` on logout, uniform `401` errors, and rate limiting.
- **Object-Level Authorization (`app/api/deps.py`)**: Ownership checks for students (`assert_grievance_access`) and department scoping for authorities on grievances, comments, AI analysis, duplicate review, and evidence.
- **Upload Hardening (`app/api/evidence.py`)**: Extension, size (`<= 10 MB`), and magic-byte inspection with `X-Content-Type-Options: nosniff` downloads.
- **AI Safeguards (`app/ai/ai_service.py`, `app/services/ai_tasks.py`)**: `<untrusted_grievance_data>` prompt framing, `ValidatedAIOutput` strict Pydantic types, and `input_revision` / `human_reviewed_at` stale-write guards.

---

## 3. Database Schema & Migrations

Managed exclusively by Alembic in `backend/migrations/` (`cd1346307e2b` through `20261219_06`):
- **Identity & Access**: `users`, `roles`, `revoked_tokens`
- **Taxonomy & Policies**: `departments`, `categories`, `subcategories`, `routing_rules`, `sla_rules`, `department_sla_policies`, `escalation_rules`, `institution_settings`, `system_settings`
- **Grievance Lifecycle**: `grievances`, `grievance_assignments`, `status_history`, `comments`, `evidence`, `feedback`, `escalations`, `sla_breaches`, `notifications`, `audit_logs`
- **AI & Clustering**: `ai_analyses`, `grievance_embeddings`, `grievance_relations`, `institutional_issues`, `institutional_issue_members`, `worker_runs`
