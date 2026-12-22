# GrievAI Alignment Progress

Branch: `research-alignment` (created from `main` at `3d5b75a9bab636453dcab4f4dbf95937bb94dc99`)
Plan: `GrievAI_Antigravity_Plan.md`

## Environment & Blockers
- Python: `3.14.4` (`e:\GrievAI\venv\Scripts\python.exe`)
- Node / npm: `v26.12.1` / `12.2.1`
- PostgreSQL / pgvector: **BLOCKED locally** (no `psql`, no `docker`, no local Postgres service; Supabase pooler in `backend/.env` failed with `ENOTFOUND tenant/user postgres.pwaczzkywwwfrohzzkjl not found`). Isolated SQLite disposable DBs are used for local migration and integration verification; `TEST_POSTGRES_URL` hook is provided for PostgreSQL runs when available.
- Ollama: Installed (`qwen2.5-coder:7b` present); `llama3` and `bge-m3` not yet pulled locally.

## Phase Log

### Phase 01 — Baseline & Migration Safety
- Status: **DONE**
- Saved baseline research results copy to `docs/research_experiments_results.baseline.md`.
- Verified `alembic heads` = `20261128_01 (head)` and fresh SQLite `alembic upgrade head` succeeded.
- Captured pre-change 24-table ORM schema to `backend/tests/fixtures/pre_change_schema.json`.
- Hardened `backend/entrypoint.sh` to abort startup (`exit 1`) when `alembic upgrade head` fails.
- Guarded `cd1346307e2b_initial_23_tables.py` `downgrade()` against accidental drop-all on user data.
- Added `backend/tests/test_integration_pipeline.py` (`pytest tests/test_integration_pipeline.py -v`: 3 passed, 1 skipped `test_postgres_pgvector_integration_optional` due to no local PostgreSQL/pgvector).

### Phase 02 — Priority Engine
- Status: **DONE**
- Implemented `PriorityPolicy` (`priority-v1.0`), `PriorityScoreResult`, `PRIORITY_RUBRIC`, and `score_priority()` in `backend/app/rules/priority.py` using `Decimal` arithmetic (`x* = (x - xmin)/(xmax - xmin)`, `P = 0.30 S* + 0.25 U* + 0.20 I* + 0.25 R*`, `P' = 1.00 if R* >= 0.90 else P`, cutoffs `0.35 / 0.60 / 0.80`).
- Preserved `calculate_priority()` compatibility wrapper and emergency safeguard (`override_source="emergency_safeguard"`).
- Verified in `backend/tests/test_rules.py` (`pytest tests/test_rules.py -v`: 16 passed, including all 4 constructed fixtures, boundary tests, unknown vs zero, and invalid inputs/policies).

### Phase 03 — Connect AI Signals to Real Cases
- Status: **DONE**
- Added `prepare_grievance_text()`, `ValidatedAIOutput` (with `StrictBool` and finite score checks), and `_generate_with_meta()` provenance tracking in `backend/app/ai/ai_service.py`; enforced length limits prior to `<untrusted_grievance_data>` framing.
- Added Alembic migration `20261219_01_phase03_ai_provenance.py` (`provider`, `fallback_reason`, `input_revision`, `scoring_breakdown`, `stage`, `reviewer_id`, `reviewed_at`, and `human_reviewed_at`/`human_reviewed_by`) with idempotent column guards.
- Updated `backend/app/services/ai_tasks.py` and `backend/app/services/routing_service.py` for independent `asyncio.gather(..., return_exceptions=True)`, `PENDING` task creation on submission, `score_priority()` integration (removing `MEDIUM` floor so `LOW` is preserved), and stale-write/human-review/terminal-status guards.
- Unified `AIAnalysisResult` across `GET /grievances/{id}` and `GET /grievances/{id}/ai-analysis`, and updated `frontend/src/components/common/AIInsightCard.tsx` to display provenance, pending/unavailable state, breakdown, and reasons.
- Verified: `pytest tests/test_phase03_ai_pipeline.py tests/test_ai_resilience.py -v` (8 passed) and frontend `npm run typecheck` + `npm run lint` (0 errors, 0 warnings).

### Phase 04 — BGE-M3 & Signed Cosine Similarity
- Status: **DONE** (unit & API verified; live `bge-m3` model pull pending locally)
- Created `backend/app/ai/embeddings.py` with `BGE_M3_DIM = 1024`, `coerce_vector()` (no array truth-value checks), `validate_bge_m3_embedding()`, and signed `cosine_similarity()` in `[-1, 1]` returning `None` for invalid/zero/mismatched vectors.
- Updated `OllamaClient.generate_embedding()` to validate 1024-dim finite nonzero vectors with bounded retries and return `None` when unavailable (replacing zero-vector fallback).
- Added `input_revision` to `GrievanceEmbedding` via migration `20261219_02_phase04_embedding_revision.py`, aligned `/related` default threshold to `0.75` with pgvector cosine-distance support on PostgreSQL, and added `repair_missing_embeddings(dry_run=...)`.
- Verified: Alembic upgrade to `20261219_02` and `pytest tests/test_ai_resilience.py tests/test_phase03_ai_pipeline.py -v` (8 passed).

### Phase 11 & 12 — Audit Records, AI Safeguards & Event-Based Analytics
- Status: **DONE**
- Added paginated server-side audit log endpoint `GET /admin/audit-logs` in `backend/app/api/admin.py` and `GRIEVANCE_SUBMITTED` audit logging (without copying private complaint bodies) in `backend/app/api/grievances.py`.
- Updated `frontend/src/services/auditService.ts` (removed random IP generation, added `getAuditLogsAsync`), `frontend/src/pages/AdminAuditLogs.tsx` (wired to live server audit logs), and `frontend/src/context/AuthContext.tsx` (clears cached `grievai_*` storage keys on logout).
- Rebuilt `GET /analytics/dashboard` in `backend/app/api/analytics.py` to compute `resolution_sla_compliance_percent`, `mean_resolution_time_hours` (using `resolved_at - created_at`, unaffected by later edits), `breaches_count`, `escalated_cases_count`, `unresolved_handoffs_count`, `mean_escalation_delay_hours`, `notification_delivery_rate_percent`, and `csat_mean` across the full authorized population (`None` when denominator is 0).
- Verified: `pytest tests/test_phase11_12_audit_analytics.py -v` (2 passed, including exact 2h/4h/9h against 6h target -> 66.67% & 5.0h and 105-record scale check), frontend `npm run lint` + `npm run typecheck` (0 errors, 0 warnings).

### Phase 13 — Reproducible Research Evaluation
- Status: **DONE**
- Created `backend/experiments/metrics.py` (exact binary, multiclass, routing, and pairwise clustering metrics with noise `-1` isolation and zero-denominator `None` handling).
- Created versioned synthetic dataset `backend/experiments/datasets/synthetic_eval_v1.json`.
- Rebuilt `backend/experiments/run_all_experiments.py` to invoke all declared experiments using production functions, save raw predictions to `backend/experiments/results_v1.json`, and generate identical canonical reports at `docs/research_experiments_results.md` and `backend/docs/research_experiments_results.md` (with legacy hardcoded claims archived in `docs/research_experiments_results.baseline.md`).
- Verified: `python -m experiments.run_all_experiments` + `pytest tests/test_phase13_experiments.py -v` (3 passed).

### Phase 14 — Final Verification & Demo Runbook
- Status: **DONE**
- Created `docs/DEMO_RUNBOOK.md`, updated `docs/REPORT_ALIGNMENT.md` (`TC-01..TC-16`), and generated `docs/FINAL_VERIFICATION.md`.
- Verified full backend suite (`pytest -q --tb=short -ra`: **70 passed, 1 skipped** `test_postgres_pgvector_integration_optional`), full frontend suite (`oxlint` 0 warnings/0 errors, `tsc -b` 0 errors, `vitest` 3 files / 10 tests passed, `vite build` 2504 modules built in 2.38s), Alembic upgrade to `20261219_06 (head)`, and `python -m app.worker --once` (exit code 0).
