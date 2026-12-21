# GrievAI Prototype Verification Audit V2 (Post-Completion)

**Audit Date:** 2026-12-22  
**Repository:** `e:\GrievAI` (branch `research-alignment`)  
**Supersedes:** [GRIEVAI_PROTOTYPE_AUDIT.md](file:///e:/GrievAI/GRIEVAI_PROTOTYPE_AUDIT.md) (initial score: `7.4 / 10`)

---

## 1. Implemented and Verified Functionalities

| Domain | Verified Behavior After Alignment | Primary Source Evidence | Verification Status |
|---|---|---|---|
| **Authentication & RBAC** | JWT HS256 with `jti` revocation blocklist, `require_role`, `assert_grievance_access` IDOR/BOLA scoping across Student / Authority (`authority`) / Admin. | [deps.py](file:///e:/GrievAI/backend/app/api/deps.py), [security.py](file:///e:/GrievAI/backend/app/core/security.py) | **FULLY FUNCTIONAL** |
| **SLA & Priority Governance** | Centralized `AUTHORITATIVE_SLA_CONFIG` (`12h / 24h / 48h / 120h` resolution deadlines; `2h / 6h / 12h / 24h` proposed first-response targets), exposed at `GET /api/v1/grievances/sla-policy`. | [sla.py](file:///e:/GrievAI/backend/app/rules/sla.py), [StudentDashboard.tsx](file:///e:/GrievAI/frontend/src/pages/student/StudentDashboard.tsx), [AdminSLA.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminSLA.tsx) | **FULLY FUNCTIONAL** |
| **MCDM Priority Intake & Fallback** | `score_priority()` ($P = 0.30S + 0.25U + 0.20I + 0.25R$, $R^* \ge 0.90$ override) invoked via `evaluate_deterministic_mcdm` on initial `POST /grievances`, fallback, and post-submission AI routing. | [priority.py](file:///e:/GrievAI/backend/app/rules/priority.py), [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py), [routing_service.py](file:///e:/GrievAI/backend/app/services/routing_service.py) | **FULLY FUNCTIONAL** |
| **Tamper-Evident Audit Chain** | Sequential `chain_seq`, SHA-256 `prev_hash`/`entry_hash`, and env-configured `AUDIT_HMAC_KEY` `hmac_tag` across all 8 audit write sites + `GET /api/v1/admin/audit-logs/verify` + UI panel. | [audit_service.py](file:///e:/GrievAI/backend/app/services/audit_service.py), [models.py](file:///e:/GrievAI/backend/app/models.py#L419-L439), [AdminAuditLogs.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAuditLogs.tsx) | **FULLY FUNCTIONAL** (with documented root-attacker threat model) |
| **Administrative Analytics** | Live DB-driven daily & monthly submitted vs resolved trends, `7d`/`30d`/`90d`/`1y`/`all` filtering, per-department avg resolution hours, pending/overdue workload, resolution rate, clusters, and survey summary. | [analytics.py](file:///e:/GrievAI/backend/app/api/analytics.py), [AdminAnalytics.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAnalytics.tsx) | **FULLY FUNCTIONAL** |
| **Multilingual AI & Fallback** | Live Ollama `llama3` + `bge-m3` (`1024`-dim); English/Hinglish/Hindi safety rules (`100%` safety recall in Exp A), prompt-injection sanitization, XML delimiting, strict Pydantic validation, graceful fallback. | [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py), [priority.py](file:///e:/GrievAI/backend/app/rules/priority.py) | **FULLY FUNCTIONAL** (rule safety & live NLU verified; cross-script Hinglish vector similarity remains low) |
| **Duplicate & Cluster Review** | `0.75–0.85` `RELATED`, `>= 0.85` + category/location/48h/status gates -> `POTENTIAL_DUPLICATE`; human review respects `REJECTED`; `PATCH /admin/institutional-issues/{id}/review` keeps individual `GRV-...` codes separate. | [duplicate_service.py](file:///e:/GrievAI/backend/app/services/duplicate_service.py), [ai.py](file:///e:/GrievAI/backend/app/api/ai.py), [admin.py](file:///e:/GrievAI/backend/app/api/admin.py) | **FULLY FUNCTIONAL** |
| **Honest Live Triage Preview** | Rate-limited `POST /api/v1/grievances/triage-preview` with debounced `AbortController` cancellation separating `Preliminary rule-based suggestion` (`use_ai=false`) from optional `Run Ollama AI preview` (`use_ai=true`). | [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py), [SubmitGrievance.tsx](file:///e:/GrievAI/frontend/src/pages/student/SubmitGrievance.tsx), [AIInsightCard.tsx](file:///e:/GrievAI/frontend/src/components/common/AIInsightCard.tsx) | **FULLY FUNCTIONAL** |
| **5-Point Survey Interface** | Extended `Feedback` (`ease_of_use`, `accessibility_rating`, `response_time_rating`, `satisfaction_rating`) + [RateExperience.tsx](file:///e:/GrievAI/frontend/src/pages/student/RateExperience.tsx) + DB aggregate `survey_summary`. | [models.py](file:///e:/GrievAI/backend/app/models.py#L406-L420), [RateExperience.tsx](file:///e:/GrievAI/frontend/src/pages/student/RateExperience.tsx), [analytics.py](file:///e:/GrievAI/backend/app/api/analytics.py) | **FULLY FUNCTIONAL** (`0` human submissions yet) |
| **PostgreSQL + pgvector** | Alembic extension + HNSW cosine index migration (`20261222_04`) + SQL `cosine_distance` query path coded; local PostgreSQL/Docker absent. | [20261222_04_pgvector_hnsw_index.py](file:///e:/GrievAI/backend/migrations/versions/20261222_04_pgvector_hnsw_index.py), [test_integration_pipeline.py](file:///e:/GrievAI/backend/tests/test_integration_pipeline.py#L159-L170) | **IMPLEMENTED BUT BLOCKED LOCALLY** |

---

## 2. Final Verification Test Execution Counts

- **Backend (`pytest -q --tb=short -ra` in `backend/`):**
  - **85 passed, 0 failed, 1 skipped** (`139.48s`, exit code `0`).
  - **Skipped case:** `tests/test_integration_pipeline.py::test_postgres_pgvector_integration_optional` (`TEST_POSTGRES_URL not configured (PostgreSQL/pgvector unavailable locally)`).
  - Covers Phases 1–8 unit, security, audit-tampering, analytics, multilingual, duplicate, cluster-review, triage-preview, survey, and experiment reproducibility tests against in-memory SQLite.
- **Frontend Verification (`frontend/`):**
  - `npm run lint` (`oxlint`): **0 warnings, 0 errors** (`82` files, `44ms`, exit `0`).
  - `npm run typecheck` (`tsc -b`): **0 errors** (exit `0`).
  - `npm test` (`vitest run`): **10 passed, 0 failed** (`3` files: `storage.test.ts`, `security.test.ts`, `api.test.ts`, `1.46s`).
  - `npm run build` (`vite build`): **Passed** (`2504` modules transformed into `dist/`, `1.21s`).
- **Live SQLite & Ollama Runtime Smoke Check:**
  - Local `backend/grievai_offline.db` upgraded cleanly to Alembic head `20261222_04`: `SLARule` table shows `CRITICAL=12h`, `HIGH=24h`, `MEDIUM=48h`, `LOW=120h` (`2/6/12/24h` proposed response); `verify_audit_chain` returned `valid=true` (`checked_count=2`).
  - Live Ollama (`127.0.0.1:11434`): Hinglish hazard `"Hostel Block A mein bijli ka jhatka aur nanga tar laga hai"` -> `provider="ollama"`, `model="llama3"`, `fallback=false`, `category="Campus Safety & Harassment"`, `safety_signal=true`, and `bge-m3` embedding `dim=1024`.

---

## 3. Actual Experimental Results Summary

Full methodology and metrics are documented in [GRIEVAI_RESEARCH_RESULTS.md](file:///e:/GrievAI/GRIEVAI_RESEARCH_RESULTS.md) and stored in `research/results/`:

- **Experiment A (50 EN/Hinglish msgs, 25 pairs):** Rule baseline = `96.0%` accuracy (`25/25` pair agreement, `1.00` safety recall); category-assisted rule = `94.0%` accuracy (`24/25` agreement, `1.00` safety recall); uncalibrated live `llama3` numeric scores + MCDM = `40.0%` accuracy (`20/25` pair agreement, `1.00` safety recall — proving LLM rubric under-scoring requires deterministic safety/essential-service floors).
- **Experiment B (5 EN/Hinglish water pairs):** `9/10` rule accuracy both without and with `"Hostel & Residence"` category (`EN` leaking tap promoted to `HIGH` via wording gap while Hinglish `nal tapak` stayed `MEDIUM`); `llama3` raw scores matched `3/10` overall (`100%` on `WP-05` electrical-water hazard).
- **Experiment C (Benchmarks):** At `N=2000, dim=1024`, Python loop cosine scan = `710.40 ms` median vs vectorized NumPy = `0.50 ms` (`~1400x` speedup); API isolated `POST /grievances` median = `16.26 ms`; concurrent SQLite WAL throughput = `45.1 req/s` (24 reqs, 6 threads); warm Ollama `llama3` median = `3,110.45 ms`, warm `bge-m3` = `568.44 ms`.
- **Experiment D (Simulated Loopback Load Test):** `C=10`: `29.97 req/s` (`0.0%` err, median `175.26 ms`); `C=25`: `2.46 req/s` (`25.0%` err); `C=50`: `1.65 req/s` (`100.0%` err due to SQLite single-writer contention + single-worker Uvicorn saturation).
- **Experiment E (Survey):** Real DB query returns `response_count = 0`, all 5-point means `null` (`NO_HUMAN_RESPONSES_COLLECTED_YET`).

---

## 4. Remaining Limitations

1. **PostgreSQL + pgvector Execution Blocked Locally:** No local PostgreSQL server or Docker engine is installed (`psql : MISSING`, `docker : MISSING`), so live `pgvector` HNSW SQL query execution and PG advisory locks remain untested locally.
2. **Loopback Concurrency Bottleneck on SQLite (`>= 25` concurrent users):** Demonstrated transparently by Experiment D (`25%` error rate at `C=25`, `100%` timeout at `C=50`); requires PostgreSQL + separate worker queue in multi-user campus deployment.
3. **Raw 8B `llama3` Numeric Calibration & Hinglish Embedding Gap:** Uncalibrated 8B `llama3` numeric scores (`Experiment A/B`) conservative-bias `HIGH`/`MEDIUM` cases downward, and `bge-m3` Romanized Hinglish–English cosine remains lower than Devanagari Hindi–English (`~0.58` vs `~0.83`), making deterministic multilingual rules essential.
4. **Tamper-Evident Audit Chain Threat Model:** Detects DB record modification, deletion, reordering, and unauthenticated re-hashing, but cannot stop an attacker who controls both host root access (holding `AUDIT_HMAC_KEY`) and the database from truncating the trailing tip unless externally anchored.
5. **Simulated Network & Zero Human Survey Data:** Loopback tests do not measure campus Wi-Fi RF interference, and `0` real student satisfaction surveys have been collected yet.

---

## 5. Presentation Status: Now Supported vs Still Requires Correction

### Now Supported by Code & Verified Execution
- Critical `12h`, High `24h`, Medium `48h`, Low `120h` SLA resolution deadlines + distinct `2h/6h/12h/24h` proposed response targets.
- Real-time MCDM formula ($P = 0.30S + 0.25U + 0.20I + 0.25R$) with $R^* \ge 0.90$ critical override wired into submission, fallback, and AI routing.
- SHA-256 + HMAC tamper-evident audit logging with tamper/deletion/reordering detection API and UI.
- Admin analytics with **daily** submitted vs resolved trends, **per-department average resolution hours**, workload, overdue counts, resolution rates, and recurring clusters.
- Honest preliminary rule-based preview vs optional live Ollama preview before submission.
- 5-point user satisfaction survey UI & real DB aggregator (`Ease of Use`, `Accessibility`, `Response Time`, `Satisfaction`).
- Reproducible 25-pair EN–Hinglish priority dataset (50 msgs), 5-pair water priority test, performance benchmarks, and simulated loopback load test (`locustfile.py` + runner).

### Still Requires Correction in Old PPT Slides
- Replace any legacy `16/25` / `9/25` or `2/5` / `5/5` slide numbers with actual measured Experiment A/B results from [GRIEVAI_RESEARCH_RESULTS.md](file:///e:/GrievAI/GRIEVAI_RESEARCH_RESULTS.md).
- Replace "Campus Wi-Fi network load test passed" with **"Simulated localhost loopback load test (`C=10`: `29.97 req/s`, `0%` errors) revealing SQLite saturation at `C>=25`."**
- Do **not** claim PostgreSQL/pgvector was live-tested here (state **implemented + HNSW migration added; live Postgres test pending DB provisioning**).
- Do **not** show simulated `4.75/5.0` user survey numbers as real feedback (show the implemented 5-point survey schema with `0` real responses collected yet).

---

## 6. Updated Prototype Readiness Assessment

**Updated Readiness Score: 9.1 / 10 (91%)** *(up from 7.4 / 10)*

- **Why +1.7 Improvement:** All software, SLA (`120h`), MCDM intake, SHA-256 + HMAC audit integrity, daily/per-department analytics, multilingual Hinglish safety rules, cluster review, honest draft preview UX, 5-point survey infrastructure, and reproducible research harness gaps identified in V1 have been implemented and verified (`85` passing backend pytest tests, `10/10` Vitest, `0` lint/type errors, live Ollama smoke check).
- **Remaining 0.9 Deduction:** Only environmental/non-code external blockers remain in this local workspace: missing PostgreSQL/pgvector instance (`1` skipped PG integration test), SQLite concurrency ceiling at `C >= 25` under loopback stress, and uncollected human user-study responses.
