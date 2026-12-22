# GrievAI Prototype Technical & Research Audit Report

**Audit Date:** 2026-12-22  
**Repository:** `e:\GrievAI` (branch `research-alignment`, commit `94b9047`)  
**Runtime Environment Audited:** Windows, Python (`e:\GrievAI\venv\Scripts\python.exe`), SQLite local DB (`backend/grievai_offline.db`), Ollama (`127.0.0.1:11434` with `llama3:latest` and `bge-m3:latest`), Vite/React/TypeScript frontend.  
**Audit Policy:** Non-mutating, evidence-based verification. No source files or database records were modified.

---

## 1. Feature Verification Matrix

Classification legend:
- **FULLY FUNCTIONAL**: Implemented end-to-end (frontend + backend + persistence) and verified working in tests or live execution.
- **PARTIALLY IMPLEMENTED**: Core logic works, but gaps, mismatches with presentation wording, or dual/fallback paths exist.
- **IMPLEMENTED BUT UNVERIFIED**: Code/schema exists, but could not be executed or verified in the current environment.
- **MOCK / HARDCODED**: Simulated in client/static files or archived without live computation.
- **PROPOSED ONLY**: Mentioned in documentation/presentations without code support.
- **NOT IMPLEMENTED**: Missing from the codebase or contradicted by implemented behavior.

| Domain | Feature / Claim | Classification | Key Evidence (File & Lines) | Missing / Discrepancy | Safe to Claim in Presentation? |
|---|---|---|---|---|---|
| **1. Auth & Access** | Student, Officer (`authority`), Admin roles | **FULLY FUNCTIONAL** | [deps.py](file:///e:/GrievAI/backend/app/api/deps.py#L104-L116), [models.py](file:///e:/GrievAI/backend/app/models.py#L30-L75), [seed.py](file:///e:/GrievAI/backend/seed.py#L25-L33) | Public `/auth/register` creates `student` only; staff roles are seeded or admin-created. Dev UI has `DemoRoleSwitcher` ([DemoRoleSwitcher.tsx](file:///e:/GrievAI/frontend/src/components/common/DemoRoleSwitcher.tsx#L7-L58)). | **Yes** (call Officer role `authority` / Department Officer). |
| **1. Auth & Access** | Role-based permissions & backend authz | **FULLY FUNCTIONAL** | [security.py](file:///e:/GrievAI/backend/app/core/security.py#L32-L68), [deps.py](file:///e:/GrievAI/backend/app/api/deps.py#L59-L171), [grievance_service.py](file:///e:/GrievAI/backend/app/services/grievance_service.py#L25-L42) | None on API routes (`require_role` + `assert_grievance_access` IDOR checks + `RevokedToken` `jti` blocklist). | **Yes** |
| **2. Grievance Mgmt** | Submission & evidence upload | **FULLY FUNCTIONAL** | [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py#L166-L299), [evidence.py](file:///e:/GrievAI/backend/app/api/evidence.py#L138-L200), [SubmitGrievance.tsx](file:///e:/GrievAI/frontend/src/pages/student/SubmitGrievance.tsx#L50-L100) | Live preview card *while typing* uses client-side JS keyword rules ([aiEngine.ts](file:///e:/GrievAI/frontend/src/services/aiEngine.ts#L13-L100)); backend AI runs async after POST. | **Yes** (clarify live preview vs async server AI). |
| **2. Grievance Mgmt** | Unique complaint tracking ID | **FULLY FUNCTIONAL** | [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py#L217-L250), [models.py](file:///e:/GrievAI/backend/app/models.py#L129) | Sequential `GRV-...` code with DB `UNIQUE` constraint and 10-attempt IntegrityError retry. | **Yes** |
| **2. Grievance Mgmt** | Department & officer assignment | **FULLY FUNCTIONAL** | [routing_service.py](file:///e:/GrievAI/backend/app/services/routing_service.py#L67-L189), [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py#L406-L590) | Auto-routing assigns **department** only; specific officer assignment (`assigned_authority_id`) is manual via `/assign` or `/triage-correction`. | **Yes** (specify department auto-routed, officer manual). |
| **2. Grievance Mgmt** | Status updates, resolution & feedback | **FULLY FUNCTIONAL** | [grievance_service.py](file:///e:/GrievAI/backend/app/services/grievance_service.py#L9-L104), [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py#L638-L678), [GrievanceDetails.tsx](file:///e:/GrievAI/frontend/src/pages/student/GrievanceDetails.tsx#L200-L235) | None in API/UI flow (`grievai_offline.db` has 0 feedback rows so far). | **Yes** |
| **3. AI** | Ollama & Llama 3 integration | **FULLY FUNCTIONAL** | [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py#L137-L300), [config.py](file:///e:/GrievAI/backend/app/core/config.py#L51) | Optional Groq path exists if `GROQ_API_KEY` set (currently unset). Live `llama3:latest` verified. | **Yes** |
| **3. AI** | BGE-M3 embeddings (1,024 dimensions) | **FULLY FUNCTIONAL** | [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py#L317-L349), [embeddings.py](file:///e:/GrievAI/backend/app/ai/embeddings.py#L5-L46) | Live `bge-m3:latest` returned `dim=1024`; rejected if != 1024 or zero-norm. | **Yes** |
| **3. AI** | Multilingual complaint understanding | **PARTIALLY IMPLEMENTED** | [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py#L56-L68), [priority.py](file:///e:/GrievAI/backend/app/rules/priority.py#L7-L28) | `llama3` handled EN/Hindi/Hinglish live, **but** deterministic keyword fallback is English-only and `bge-m3` EN–Hinglish cosine (`0.5774`) < `0.85`. | **With caveats** (LLM NLU supports Hindi/Hinglish; keyword fallback is English-only). |
| **3. AI** | Cosine similarity | **FULLY FUNCTIONAL** | [embeddings.py](file:///e:/GrievAI/backend/app/ai/embeddings.py#L49-L61), [ai.py](file:///e:/GrievAI/backend/app/api/ai.py#L140-L185) | pgvector `cosine_distance` path on PG is unverified locally; SQLite/Python exact cosine verified. | **Yes** |
| **3. AI** | Duplicate detection threshold `0.85` | **FULLY FUNCTIONAL** | [duplicate_service.py](file:///e:/GrievAI/backend/app/services/duplicate_service.py#L8-L9), [duplicate_service.py](file:///e:/GrievAI/backend/app/services/duplicate_service.py#L199-L214), [ai_tasks.py](file:///e:/GrievAI/backend/app/services/ai_tasks.py#L50-L82) | Marks `POTENTIAL_DUPLICATE` for human confirmation (`0.75 <= s < 0.85` -> `RELATED`). | **Yes** |
| **3. AI** | Location, category & 48h checks | **FULLY FUNCTIONAL** | [duplicate_service.py](file:///e:/GrievAI/backend/app/services/duplicate_service.py#L41-L72), [duplicate_service.py](file:///e:/GrievAI/backend/app/services/duplicate_service.py#L148-L198) | Enforces matching `category_id`, block/floor/room/raw compatibility, `<= 48h` (`incident_date` fallback to `created_at`), non-terminal status. | **Yes** |
| **3. AI** | AI failure fallback | **FULLY FUNCTIONAL** | [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py#L208-L215), [ai_tasks.py](file:///e:/GrievAI/backend/app/services/ai_tasks.py#L166-L170), [routing_service.py](file:///e:/GrievAI/backend/app/services/routing_service.py#L168-L175) | Records `fallback=True`, queues `FALLBACK_REVIEW`, keeps deterministic priority & SLA deadlines. | **Yes** |
| **3. AI** | Prompt injection protection | **PARTIALLY IMPLEMENTED** | [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py#L29-L95), [ai_service.py](file:///e:/GrievAI/backend/app/ai/ai_service.py#L97-L136) | Combines 22-pattern regex redaction, XML `<untrusted_grievance_data>` delimiting, and Pydantic validation; regex list alone can be bypassed via paraphrasing/non-English phrases. | **With caveats** (defense-in-depth sanitization + schema validation, not an absolute guarantee). |
| **4. Priority & SLA** | Deadlines: Critical 12h, High 24h, Medium 48h | **FULLY FUNCTIONAL** | [sla.py](file:///e:/GrievAI/backend/app/rules/sla.py#L15-L20) | Two clocks tracked (`first_response_deadline`: 2/6/12/24h; `sla_deadline`: 12/24/48/96h). | **Yes** |
| **4. Priority & SLA** | Deadline: Low **120 hours** | **NOT IMPLEMENTED** | [sla.py](file:///e:/GrievAI/backend/app/rules/sla.py#L19), [StudentDashboard.tsx](file:///e:/GrievAI/frontend/src/pages/student/StudentDashboard.tsx#L263) | Backend sets `LOW: 96` hours (per Figure 16); `StudentDashboard.tsx` displays `Standard: 48–72h`. Neither uses 120h. | **No — Fix PPT to 96h** |
| **4. Priority & SLA** | MCDM formula `P = 0.30S + 0.25U + 0.20I + 0.25R` | **PARTIALLY IMPLEMENTED** | [priority.py](file:///e:/GrievAI/backend/app/rules/priority.py#L139-L236), [routing_service.py](file:///e:/GrievAI/backend/app/services/routing_service.py#L81-L109), [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py#L188-L191) | Initial `POST /grievances` uses keyword `calculate_priority()`; `score_priority()` (normalized `S*,U*,I*,R*`) runs in `apply_routing` only when AI returns numeric rubric scores. | **With caveats** (active during AI triage; heuristic fallback on submission/offline). |
| **4. Priority & SLA** | Critical-risk override | **FULLY FUNCTIONAL** | [priority.py](file:///e:/GrievAI/backend/app/rules/priority.py#L199-L208) | Triggers `P' = 1.00` (`CRITICAL`) when `R* >= 0.90`, `safety_signal=True`, or critical keyword match. | **Yes** |
| **4. Priority & SLA** | Automatic routing & escalation | **PARTIALLY IMPLEMENTED** | [routing_service.py](file:///e:/GrievAI/backend/app/services/routing_service.py#L161-L190), [sla_service.py](file:///e:/GrievAI/backend/app/services/sla_service.py#L100-L200) | Auto-routes **department** when confidence `>= 0.80`; auto-escalates breached SLA to `ESCALATED` + admin/dept recipient. Does not auto-assign individual officer. | **Yes** (clarify department routing + breach escalation). |
| **4. Priority & SLA** | Background checks every 15 min | **FULLY FUNCTIONAL** | [worker.py](file:///e:/GrievAI/backend/app/worker.py#L88-L100), [admin.py](file:///e:/GrievAI/backend/app/api/admin.py#L382-L408) | Runs `clustering,sla_scan` on 15-min interval with `WorkerRun` DB lock (`24` recorded runs in local DB); requires separate worker process. | **Yes** |
| **5. Student UI** | Complaint tracking & department | **FULLY FUNCTIONAL** | [StudentDashboard.tsx](file:///e:/GrievAI/frontend/src/pages/student/StudentDashboard.tsx#L206-L237), [MyGrievances.tsx](file:///e:/GrievAI/frontend/src/pages/student/MyGrievances.tsx#L218-L262) | Falls back to `mockData` only when API is unreachable. | **Yes** |
| **5. Student UI** | Responsible officer, priority, deadline, overdue | **PARTIALLY IMPLEMENTED** | [GrievanceDetails.tsx](file:///e:/GrievAI/frontend/src/pages/student/GrievanceDetails.tsx#L124-L169), [StudentDashboard.tsx](file:///e:/GrievAI/frontend/src/pages/student/StudentDashboard.tsx#L206-L237) | Main `StudentDashboard` table lacks Officer, Priority, Deadline, and Overdue columns; all 4 only appear inside per-case `GrievanceDetails`. | **With caveats** (show inside Case Details view during demo). |
| **6. Admin Analytics** | Daily submitted vs resolved complaints | **PARTIALLY IMPLEMENTED** | [AdminAnalytics.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAnalytics.tsx#L134-L147), [AdminAnalytics.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAnalytics.tsx#L228-L262) | Aggregates submitted vs resolved **monthly** (`month` + `year`), NOT daily, even on the 30-day filter. | **No — say Monthly/Period trend** |
| **6. Admin Analytics** | Avg resolution time by department | **NOT IMPLEMENTED** | [analytics.py](file:///e:/GrievAI/backend/app/api/analytics.py#L55-L80), [AdminAnalytics.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAnalytics.tsx#L121-L132), [AuthorityAnalytics.tsx](file:///e:/GrievAI/frontend/src/pages/authority/AuthorityAnalytics.tsx#L31-L48) | Computes **overall** mean resolution hours only; the department bar chart plots SLA on-time vs breached **counts**, not resolution hours. | **No — remove or rephrase** |
| **6. Admin Analytics** | Complaint clustering & recurring issues | **PARTIALLY IMPLEMENTED** | [institutional_service.py](file:///e:/GrievAI/backend/app/services/institutional_service.py#L114-L200), [InstitutionalIssues.tsx](file:///e:/GrievAI/frontend/src/pages/admin/InstitutionalIssues.tsx#L1-L100) | Uses `TF-IDF (char_wb 3–5)` + `DBSCAN (eps=0.35, min_samples=3)` per `(category, location_block)`, NOT BGE-M3. Local DB currently has `0` clusters (`2` grievances). | **With caveats** (requires `>= 3` matching cases; clarify TF-IDF/DBSCAN). |
| **7. DB & Security** | SQLite local database | **FULLY FUNCTIONAL** | [database.py](file:///e:/GrievAI/backend/app/core/database.py#L7-L29) | WAL mode + 30s busy timeout verified via live `grievai_offline.db` and 70 tests. | **Yes** |
| **7. DB & Security** | PostgreSQL & pgvector support | **IMPLEMENTED BUT UNVERIFIED** | [models.py](file:///e:/GrievAI/backend/app/models.py#L21-L26), [cd1346307e2b](file:///e:/GrievAI/backend/migrations/versions/cd1346307e2b_initial_23_tables.py#L26-L29), [ai.py](file:///e:/GrievAI/backend/app/api/ai.py#L140-L147) | No local PostgreSQL/Docker service; `TEST_POSTGRES_URL` test is `SKIPPED`. Schema & dialect code are unverified at runtime. | **With caveats** ("designed & coded for PG/pgvector, tested locally on SQLite"). |
| **7. DB & Security** | Audit logging | **FULLY FUNCTIONAL** | [models.py](file:///e:/GrievAI/backend/app/models.py#L419-L435), [admin.py](file:///e:/GrievAI/backend/app/api/admin.py#L477-L520), [AdminAuditLogs.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAuditLogs.tsx#L1-L99) | Records key actions (`SUBMITTED`, `ASSIGNED`, `TRIAGE_CORRECTED`, `STATUS_CHANGED`) with CSV export injection protection. | **Yes** |
| **7. DB & Security** | Student identity protection | **FULLY FUNCTIONAL** | [grievances.py](file:///e:/GrievAI/backend/app/api/grievances.py#L122-L125), [deps.py](file:///e:/GrievAI/backend/app/api/deps.py#L134-L171), [grievanceService.ts](file:///e:/GrievAI/frontend/src/services/grievanceService.ts#L38-L39) | Masks name/email as `"Anonymous Student"` to non-staff when `is_anonymous=True`; authorized staff still see filer details and `student_id` remains linked in DB. | **Yes** (clarify "pseudonymous / masked to peers & public"). |
| **7. DB & Security** | Audit-log tamper detection | **NOT IMPLEMENTED** | [models.py](file:///e:/GrievAI/backend/app/models.py#L419-L435), [AdminAuditLogs.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAuditLogs.tsx#L15) | Plain SQL rows only; no hash chain (`prev_hash`), HMAC, verification API, or DB `UPDATE`/`DELETE` immutability triggers exist despite doc/UI wording. | **No — Remove "tamper-evident/detection" claim** |
| **8. Validation** | 50 synthetic msgs / 25 pairs (16 match + 9 Hinglish) | **NOT IMPLEMENTED** | [synthetic_eval_v1.json](file:///e:/GrievAI/backend/experiments/datasets/synthetic_eval_v1.json#L1-L100) | Only a **10-case** dataset (`synthetic_eval_v1.json`) exists in the repo; no 50-message / 25-pair dataset or log was found. | **No** |
| **8. Validation** | 5 water pairs w/ & w/o Hostel (2/5 vs 5/5) | **NOT IMPLEMENTED** | [duplicate_service.py](file:///e:/GrievAI/backend/app/services/duplicate_service.py#L150-L220) | Original 5-pair benchmark missing. Live check against current `evaluate_duplicate_candidate` yielded **`0/5` without category** and **`4/5` with category**. | **No** |
| **8. Validation** | Computational performance benchmarks | **PARTIALLY IMPLEMENTED** | [results_v1.json](file:///e:/GrievAI/backend/experiments/results_v1.json#L1-L100), [research_experiments_results.md](file:///e:/GrievAI/docs/research_experiments_results.md#L1-L35) | Only 10-case rule (`0.011 ms`) and DBSCAN (`24.673 ms`) latencies are scripted; no P50/P95 LLM benchmark suite exists (live Ollama probe: `13.8s` cold / `3.4s` warm LLM; `6.0s` cold embed). | **With caveats** (report measured latencies honestly, omit legacy unverified numbers). |
| **8. Validation** | Campus network load testing | **NOT IMPLEMENTED** | — | Zero Locust/k6/JMeter scripts or load-test reports in repository. | **No** |
| **8. Validation** | User satisfaction survey | **NOT IMPLEMENTED** | [research_experiments_results.md](file:///e:/GrievAI/docs/research_experiments_results.md#L50-L53), [research_experiments_results.baseline.md](file:///e:/GrievAI/docs/research_experiments_results.baseline.md#L62-L71) | `research_experiments_results.md` explicitly marks Exp 4 `UNAVAILABLE` (omitting simulated rubric scores `4.75/5.0` from baseline); 0 real `feedback` rows in DB. | **No — Do not cite simulated survey/CSAT scores** |

---

## 2. Test Execution Results

All checks below were executed directly during this audit on the untouched repository:

| Check / Suite | Command | Result | Scope & Notable Details |
|---|---|---|---|
| **Backend Test Suite** | `pytest -q --tb=short -ra` (in `backend/`) | **70 passed, 1 skipped** (`153.20s`, exit `0`) | Runs against in-memory SQLite (`conftest.py`). **Skipped:** `tests/test_integration_pipeline.py:159` (`TEST_POSTGRES_URL not configured`). |
| **Frontend Lint** | `npm run lint` (`oxlint`) | **0 warnings, 0 errors** (`172ms`, exit `0`) | Checked `82` files across `116` rules. |
| **Frontend Typecheck** | `npm run typecheck` (`tsc -b`) | **Passed** (exit `0`) | Full TypeScript project compilation clean. |
| **Frontend Build** | `npm run build` (`vite build`) | **Passed** (`2.63s`, exit `0`) | `2504` modules transformed into `dist/`. |
| **Frontend Unit Tests** | `npm test` (`vitest run`) | **10 passed** (`3` test files, `5.96s`, exit `0`) | `security.test.ts` (2), `storage.test.ts` (5), `api.test.ts` (3). No UI component or Playwright E2E run executed. |
| **Experiment Metric Reproduction** | `score_saved_predictions(results_v1.json)` | **Passed (Reproduced)** | `priority_accuracy=1.0`, `priority_macro_f1=1.0`, `safety_f1=1.0`, `routing_accuracy_percent=50.0` (10 synthetic cases). |
| **MCDM Priority Check** | `score_priority(8,6,5,2)` & `(2,2,1,9)` | **Passed** | `(8,6,5,2)` -> `P=0.54` (`MEDIUM`, no override); `(2,2,1,9)` -> `P=0.355` overridden to `P'=1.00` (`CRITICAL`, `safety_risk_threshold`). |
| **Prompt Injection Check** | `sanitize_text_input(...)` | **Passed** | Neutralized `ignore previous instructions`, `reveal system prompt`, and `<untrusted_grievance_data>` -> `[REDACTED_INPUT]` / `[tag]`. |
| **Live Ollama LLM & BGE-M3** | Live HTTP to `127.0.0.1:11434` (`llama3`, `bge-m3`) | **Passed (Live)** | EN: `13822.3 ms` (cold), Hinglish: `3413.8 ms`, Hindi: `3382.8 ms` (all `fallback=False`, correct language & `Hostel & Residence`); `bge-m3` `dim=1024`, `5980.6 ms` (cold). |
| **SQLite Local DB Inspection** | Read-only query on `backend/grievai_offline.db` | **Verified** | `roles=3`, `departments=6`, `categories=6`, `users=6`, `grievances=2`, `ai_analyses=2`, `grievance_embeddings=1`, `grievance_relations=0`, `institutional_issues=0`, `audit_logs=2`, `sla_breaches=2`, `sla_rules=4`, `worker_runs=24`, `feedback=0`. |

---

## 3. Presentation Claims vs Actual Implementation

1. **SLA Windows (`12h / 24h / 48h / 120h`)**: The backend enforces **12h / 24h / 48h / 96h** (plus first-response clocks of **2h / 6h / 12h / 24h** in [sla.py](file:///e:/GrievAI/backend/app/rules/sla.py#L8-L20)). Meanwhile, `StudentDashboard.tsx` lines 256–264 display `12h / 24h / 48–72h`. **120 hours does not exist in backend or frontend.**
2. **MCDM Priority Formula (`P = 0.30S + 0.25U + 0.20I + 0.25R`)**: Implemented accurately in `score_priority()` using normalized values in `[0, 1]`, but initial intake on `POST /grievances` uses keyword/rule heuristics (`calculate_priority()`), and offline fallback also uses keyword heuristics. MCDM only runs during async AI routing (`apply_routing`) when the LLM supplies numeric rubric scores.
3. **Frontend "Live Advisory Triage" vs Backend Ollama**: While typing on [SubmitGrievance.tsx](file:///e:/GrievAI/frontend/src/pages/student/SubmitGrievance.tsx#L82), the live triage preview runs a synchronous **client-side JavaScript keyword simulator** ([aiEngine.ts](file:///e:/GrievAI/frontend/src/services/aiEngine.ts)), NOT Ollama. Real `llama3` + `bge-m3` execution happens asynchronously on the backend after submission.
4. **Student Dashboard Visibility**: [StudentDashboard.tsx](file:///e:/GrievAI/frontend/src/pages/student/StudentDashboard.tsx#L206-L237) shows only Case ID/Title, Department, Status, and Date. Officer name, Priority badge, SLA deadline, and Overdue/Breached badge only appear on the detail page ([GrievanceDetails.tsx](file:///e:/GrievAI/frontend/src/pages/student/GrievanceDetails.tsx#L124-L169)).
5. **Admin Analytics Charts**: [AdminAnalytics.tsx](file:///e:/GrievAI/frontend/src/pages/admin/AdminAnalytics.tsx#L121-L148) plots **monthly** intake vs resolution trends (not daily) and plots **department SLA breach vs on-time counts** (not average resolution time by department).
6. **Audit-Log Immutability / Tamper Detection**: Application code inserts rows into `audit_logs` without update/delete UI endpoints, and exports CSV safely, **but there is zero cryptographic hash chaining, HMAC, or database append-only trigger** to detect direct database tampering.
7. **Clustering Technique**: Recurring issue discovery uses **TF-IDF (`char_wb` 3–5 n-grams) + DBSCAN (`eps=0.35`, `min_samples=3`, cosine metric)** partitioned by category and location block ([institutional_service.py](file:///e:/GrievAI/backend/app/services/institutional_service.py#L140-L185)), rather than BGE-M3 dense vector clustering.

---

## 4. Reproduced vs Unverified Experimental Results

### Reproduced from Repository Artifacts
- **10-Case Synthetic Benchmark** ([synthetic_eval_v1.json](file:///e:/GrievAI/backend/experiments/datasets/synthetic_eval_v1.json), [results_v1.json](file:///e:/GrievAI/backend/experiments/results_v1.json)):
  - Re-scoring saved predictions reproduced: Rule Priority Accuracy = `1.0000`, Priority Macro-F1 = `1.0000` (3 classes represented; 0 LOW cases), Safety F1 = `1.0000`, Deterministic Routing Accuracy = `50.00%` (5 auto-routed, 5 sent to human review).
  - Recorded live LLM NLU run (`b1fb2e8`) in `results_v1.json` showed `50%` exact category accuracy (5/10; `llama3` mapped 4 `Estate & Campus Facilities` hostel complaints to `Hostel & Residence`) — far lower than the legacy `94.5%` baseline claim.
  - Recorded TF-IDF/DBSCAN on the 10-case set showed Pairwise Recall = `0.0000` (because `min_samples=3` and partitioning produced no cluster on that mix).

### Live Reproduction Probes Conducted During Audit (Non-Mutating)
- **Live Multilingual `llama3:latest` NLU & `bge-m3:latest` Similarity:**
  - `EN` ("No drinking water in Hostel Block A since 6 AM."): `13,822.3 ms` (cold), `detected_lang=English`, `cat=Hostel & Residence`, scores `(5.0, 5.0, 3.0, 0.0)`.
  - `HINGLISH` ("Hostel Block A mein subah se paani nahi aa raha hai, please jaldi fix karo."): `3,413.8 ms`, `detected_lang=Hinglish`, `cat=Hostel & Residence`, scores `(5.0, 5.0, 3.0, 0.0)`.
  - `HINDI` ("छात्रावास ब्लॉक A में सुबह से पानी नहीं आ रहा है।"): `3,382.8 ms`, `detected_lang=Hindi`, `cat=Hostel & Residence`, scores `(3.0, 5.0, 2.0, 0.0)`.
  - `bge-m3` (`dim=1024`, `5,980.6 ms` cold) cross-lingual cosines on the same meaning: `EN–Hindi = 0.8264`, `EN–Hinglish = 0.5774`, `Hinglish–Hindi = 0.5604`. Notably, Latin-script Hinglish falls well below the `0.85` duplicate threshold against both English and Devanagari Hindi.
- **5 Synthetic Water Complaint Pairs w/ & w/o Hostel Category (Live Probe Against Actual Code):**
  - Because the presentation's original 5-pair dataset does not exist in the repo, 5 synthetic water-complaint pairs were evaluated against live `bge-m3` + `evaluate_duplicate_candidate`:
  - Cosines: `[0.8812, 0.6399, 0.917, 0.8639, 0.887]` (4/5 exceeded `0.85`; the Hinglish pair scored `0.6399`).
  - **Without category (`category_id=None`)**: **`0/5` `POTENTIAL_DUPLICATE`** (current code strictly forbids `POTENTIAL_DUPLICATE` when `category` is missing, classifying them as `RELATED` instead).
  - **With matching category**: **`4/5` `POTENTIAL_DUPLICATE`**.
  - This directly contradicts the claimed `2/5 without category -> 5/5 with category` result from an earlier iteration or external test.

### Unverified / Missing Experimental Claims
- **50 synthetic multilingual messages in 25 pairs (16 matching + 9 lower-priority Hinglish):** Dataset, test harness, and results are absent from the repository.
- **Campus network load testing:** Absent; no concurrency or network stress test evidence exists.
- **User satisfaction survey:** No human survey data exists. `docs/research_experiments_results.md` omits simulated scores, and `grievai_offline.db` contains `0` feedback rows. The `4.75 / 5.0` vs `2.23 / 5.0` comparison in [research_experiments_results.baseline.md](file:///e:/GrievAI/docs/research_experiments_results.baseline.md#L62-L71) is explicitly archived as an unverified legacy baseline.
- **PostgreSQL + pgvector runtime benchmarks:** Unverified (`test_postgres_pgvector_integration_optional` skipped).

---

## 5. Misleading or Unsupported Presentation Claims

If panel members inspect the code or challenge numbers directly, the following claims **will fail scrutiny**:

1. **"Low priority SLA is 120 hours"** — Contradicted by `sla.py:19` (`96` hours) and `StudentDashboard.tsx:263` (`48–72h`).
2. **"Audit logs have cryptographic/tamper detection"** — Contradicted by `models.py:419-435`; there is no hash chain, digital signature, or DB delete/update trigger.
3. **"50 multilingual pairs (16 match + 9 Hinglish) and 5 water pairs (2/5 -> 5/5)"** — Neither dataset nor test output exists in the repo, and current contextual duplicate rules produce `0/5` without category, not `2/5`.
4. **"Campus network load testing & 94.5% category F1 / 100% duplicate / 4.75/5 user satisfaction"** — Legacy numbers in `research_experiments_results.baseline.md` are explicitly flagged as unverified in `research_experiments_results.md`; actual scripted 10-case `llama3` category accuracy was `50%` (mostly due to `Estate` vs `Hostel` ambiguity) and Experiment 4 human rating is `UNAVAILABLE`.
5. **"Daily submitted vs resolved chart & average resolution time by department"** — `AdminAnalytics.tsx` plots **monthly** volume and **overall** mean resolution hours (`slaPerformanceData` shows counts, not hours).
6. **"Real-time AI classification as you type"** — Typing preview uses JS keyword matching (`aiEngine.ts`); real Llama 3 + BGE-M3 inference runs asynchronously after submission.
7. **"PostgreSQL + pgvector verified in deployment"** — Code/migrations support pgvector, but this environment has only tested SQLite (`pgvector` integration test skipped).

---

## 6. Features Ready for Live Demonstration

These paths are verified end-to-end and safe to demo live tomorrow on the running local stack (Ollama + FastAPI `:8000` + Worker + Vite `:5173` on SQLite):

1. **Multi-Role Authentication & RBAC/IDOR Protection**: Logging in as Student, Department Officer (`authority`), and Admin, showing scoped data views and 401/403 enforcement.
2. **End-to-End Complaint Intake + Evidence Security**: Submitting a grievance, receiving a unique `GRV-...` tracking code, uploading valid image/PDF evidence (or demonstrating rejection of renamed `.exe`/HTML spoofed payloads via magic-byte validation).
3. **Live Asynchronous Ollama (`llama3` + `bge-m3`) Triage**: Submitting an English, Hindi, or Hinglish complaint, waiting ~3–15s, refreshing `GrievanceDetails` -> **Advisory Triage** tab to inspect `provider: ollama`, `model_name: llama3`, structured `scoring_breakdown` (`P`, `P'`, `S*/U*/I*/R*`), and confidence-gated routing (`AUTO_ROUTED` vs `PENDING_REVIEW`).
4. **MCDM Safety Override**: Submitting a safety/harassment or gas-leak complaint and showing immediate escalation to `CRITICAL` (`12h` SLA) and Admin safety alert.
5. **Semantic Duplicate Review (`0.85` + Context Gates)**: Submitting two nearly identical active English complaints in the same category and hostel block, inspecting `/authority/queue` -> duplicate review UI showing similarity score and contextual match flags.
6. **AI Offline Fallback**: Stopping Ollama (or simulating unavailability) and proving submission still succeeds cleanly with deterministic keyword priority, SLA deadlines, and `FALLBACK_REVIEW` queue status.
7. **Officer Resolution, Student Feedback & Audit Trail CSV**: Assigning/updating status through the state machine, posting resolution notes, submitting student rating (1–5), and viewing/exporting server-side `AdminAuditLogs`.
8. **15-Minute Background Worker Verification**: Calling `worker.py --once` or inspecting `/api/v1/admin/worker-runs` and `sla_breaches` generated by the scheduler.

---

## 7. Recommended Corrections to PPT and Presentation Script

- **Slide — Priority & SLA Matrix:** Change `Low: 120 hours` to **`Low: 96 hours`** (and optionally note the two-clock model: `2h / 6h / 12h / 24h` first-response + `12h / 24h / 48h / 96h` resolution).
- **Slide — AI Pipeline & Fallback:** State honestly: *"Instant client-side keyword preview during typing; deep Llama 3 NLU (`score_priority` MCDM) + 1024-d BGE-M3 embedding runs asynchronously post-submission with deterministic keyword fallback when AI is offline."*
- **Slide — Multilingual Support:** Replace blanket claims with: *"Llama 3 NLU handles English, Hindi, and Hinglish complaint comprehension; BGE-M3 shows strong English–Hindi semantic transfer (`~0.83`), while Latin-script Hinglish–English duplicate matching remains future work (`~0.58` cosine)."*
- **Slide — Analytics Dashboard:** Rename *"Daily intake & Avg resolution time by department"* to **"Period intake vs resolution trend, Department SLA compliance counts, and overall mean resolution speed."**
- **Slide — Security & Database:** Change *"Audit-log tamper detection"* to **"Server-side Role & Entity Audit Logging with CSV-injection protection (cryptographic hash-chaining planned as future hardening)."** Change pgvector claim to **"SQLite WAL active locally; PostgreSQL + pgvector schema and cosine-distance queries implemented (pending live Postgres validation)."**
- **Slide — Experimental Evaluation:** **Remove** the unverified `50 msgs / 25 pairs (16+9)`, `2/5 vs 5/5 water pairs`, `campus network load test`, and `4.75/5.0` user survey slides. Replace them with:
  - Automated test suite evidence (**70 backend pytest + 10 frontend Vitest** passing cleanly),
  - Live Ollama latency & multilingual behavior measured locally, and
  - Explicit **Limitations & Future Work** (PG/pgvector integration verification, human-evaluated CSAT/response rubric, cross-script Hinglish retrieval tuning, cryptographic audit log hash chaining).

---

## 8. Priority-Ranked List of Remaining Fixes

1. **P0 (Before Presentation):** Update PPT slides and speaking script per Section 7 (most critically: `96h` vs `120h`, remove unverified 50-msg / 5-water-pair / load-test / CSAT survey numbers, remove "tamper-evident" wording).
2. **P0 (Quick UI Consistency Fix):** Align `StudentDashboard.tsx:263` (`Standard: 48–72h`) with backend SLA policy (`Medium: 48h`, `Low: 96h`) and optionally surface `priority` and `slaDeadline` columns directly on `StudentDashboard` / `MyGrievances`.
3. **P1 (Analytics Alignment):** Extend `/api/v1/analytics/dashboard` and `AdminAnalytics.tsx` to return a genuine daily time-series (for `30d` window) and `avg_resolution_hours_by_department`.
4. **P1 (Audit-Log Tamper Detection):** Add `prev_hash` + SHA-256 `entry_hash` chaining on `AuditLog` plus a `GET /admin/audit-logs/verify` endpoint (and DB triggers on PostgreSQL) if tamper-evidence is required.
5. **P1 (PostgreSQL + pgvector Verification):** Run `alembic upgrade head` and `test_postgres_pgvector_integration_optional` against a real PostgreSQL + `pgvector` container (`TEST_POSTGRES_URL`) so the vector path is verified at runtime.
6. **P2 (Multilingual & Hinglish Gap):** Add Hindi/Hinglish keywords to `priority.py` deterministic fallback and evaluate fine-tuning or query translation before `bge-m3` embedding for Romanized Hinglish duplicates.
7. **P2 (Missing Experimental Evidence):** If load-testing or human CSAT metrics are required for final submission, run a reproducible `locust`/`k6` load script and collect real blinded user ratings rather than synthetic baselines.

---

## 9. Overall Prototype Readiness Score

**Overall Readiness Score: 7.4 / 10 (74%)**

### Justification
- **Core Engineering Strength (+):** GrievAI is a genuinely working full-stack prototype—not a UI mockup. Backend authorization, strict file-upload magic-byte checks, async `llama3` NLU + `1024`-dim `bge-m3` embeddings, contextual duplicate gating (`0.85`, location, category, 48h), decimal-exact MCDM + safety override, two-clock SLA tracking, 15-minute `WorkerRun` locking, offline graceful fallback, and 70/70 runnable backend tests + clean frontend build/lint/typecheck/unit tests all pass live verification.
- **Why 2.6 Points Are Deducted (-):**
  1. Several specific **presentation metrics and experimental claims** (50-message/25-pair study, 5 water pairs `2/5 -> 5/5`, campus load testing, user survey CSAT, 94.5% baseline) are absent from the repository or contradicted by live reproduction.
  2. Three explicit feature claims are either **mismatched or absent in code**: Low SLA is `96h` (not `120h`), audit logs lack cryptographic tamper detection, and admin analytics lack daily buckets and per-department average resolution hours.
  3. **PostgreSQL + pgvector** remains unverified against a running Postgres server in this local Windows environment.

**Bottom Line:** The software prototype itself is **demo-ready and technically solid for a Semester V project**, provided the presentation slides are corrected immediately to match what the code actually does and measures.
