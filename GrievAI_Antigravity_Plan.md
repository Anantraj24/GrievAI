# GrievAI implementation and verification plan

**Project** · [Anantraj24/GrievAI](https://github.com/Anantraj24/GrievAI)  
**Reviewed revision** · [3d5b75a](https://github.com/Anantraj24/GrievAI/tree/3d5b75a9bab636453dcab4f4dbf95937bb94dc99) on main  
**Reference** · GrievAI_Project_Report_Final_v2.pdf, chapters 3–6, figures 3 and 16, tables 2 and 5  
**Outcome** · A working college demonstration with reproducible tests, traceable algorithms and honest results.

This is an execution plan. The checkboxes start empty. Only a run against the working project can establish which checks pass.

## Start here

1. Open the complete GrievAI checkout in Antigravity. Put this file beside the root README.md. If available, attach the project report privately for cross-checking. The formulas and test requirements are included below.
2. Paste the launch prompt once. The agent should complete one small change at a time and continue automatically through all 14 phases.
3. For a later session, use the resume prompt. The progress record belongs in the project so that interrupted work can be verified and resumed.

### Launch prompt

```text
Open GrievAI_Antigravity_Plan.md at the repository root and read the whole file. Execute phases 01–14 in order on a local research-alignment branch. Check the actual working tree before relying on the earlier audit. If a requirement already works, prove it with a test and move on.

Implement the work. Do not stop after writing a plan. Complete one small change at a time. Write the failing test or baseline check first, make the smallest compatible change, run the relevant checks, inspect the diff, and update docs/ALIGNMENT_PROGRESS.md. Automatically advance after each verified step. Keep user changes intact. No pushing, deploying, paid services, production writes or destructive resets.

When a check fails, reproduce it, fix the cause, rerun the failing check and the affected regression suite. Never hide failures, lower assertions for convenience, invent results or replace a real integration with a mock and claim it passed. If a required service is unavailable, try an isolated local alternative, record the exact blocker and continue independent work. Ask only when a genuine external dependency or consequential decision prevents further progress.

Finish by running the complete verification matrix and starting the local demo if the environment supports it. Give me the exact commands, local URLs, evidence paths, passed/failed/skipped counts, remaining risks and the next action for each blocker. Claim readiness only for the modes actually tested. Do not claim zero bugs.
```

### Resume prompt

```text
Read GrievAI_Antigravity_Plan.md, docs/ALIGNMENT_PROGRESS.md and the current git diff. Verify the latest recorded checkpoint against the current code, retry previously blocked checks when possible, and resume at the first unfinished step. Follow the original launch instructions through phase 14 without redoing working changes.
```

## Operating rules

- Work within the existing React, TypeScript, Vite, FastAPI, SQLAlchemy, Alembic and PostgreSQL/pgvector stack. Preserve existing routes and the visual design unless the feature needs new controls. Keep the SQLite test path.
- Inspect repository instructions, dependency versions and current tests first. Treat names in this plan as starting points. When code has moved, follow its actual callers. Preserve unrelated work and never overwrite a user's uncommitted edits.
- Use a separate disposable test database, temporary evidence directory and synthetic records. Inspect the effective configuration before any migration, seed, worker or test. Do not print credentials or export real complaints. Keep the private report and local test outputs out of public commits.
- Prefer additive schema changes, backward-compatible API fields and reversible rollouts. A worker retry must have the same business effect as one successful run. Never close a case or send an official reply solely on an AI prediction.
- Keep a local checkpoint after each passing phase. Use a scoped commit if the workspace permits, otherwise retain a reviewed diff. Avoid broad staging. Record a blocker precisely and continue steps that do not depend on it.
- Keep a traceability matrix in docs/REPORT_ALIGNMENT.md. Each requirement gets a report page, code path and symbol, test name, observable result and status. Use PASS, FAIL, BLOCKED or NOT RUN. Record pre-existing failures separately.
- After each step, log the phase and task, files changed, exact commands, exit codes, pass/fail/skip counts, evidence location and next task in docs/ALIGNMENT_PROGRESS.md. A checklist tick requires evidence. Recheck affected earlier phases after shared code changes.

## Decisions and open parameters

| Item | Working decision | Basis |
|---|---|---|
| Priority weights and cutoffs | Start with Figure 3 values. Version the policy and test the boundaries. | Page 24 calls these illustrative. They are reproducible defaults, not validated optimal values. |
| Raw criteria | Use an explicit 0–10 rubric with fixed bounds and record missing evidence separately. | The report defines min–max normalization but omits the raw scale. Fixed bounds prevent new cases changing older scores. |
| Critical cutoff | A final score of exactly 0.80 is Critical. | The ranges on page 22 overlap at 0.80. Evaluate cutoffs from highest to lowest. |
| Routing confidence | Start at 0.80, configurable. Send ambiguous, high-impact and uncertain cases for review. | Proposed threshold. Calibrate using labelled validation data before relying on it. |
| Similarity | Initially use 0.75 for related candidates and 0.85 for strong candidates. | Existing backend values. The report provides no validated thresholds or contextual weights. |
| Clustering | Use TF-IDF and DBSCAN for recurring issues. Use BGE-M3 for pairwise similarity. | Pages 19–20 and 35 describe different tasks. Preserve both. |
| Authentication | Keep existing FastAPI JWT and bcrypt. Record a proposed correction to page 33. | The report says Supabase Auth. Database hosting alone does not establish the authentication provider. No auth migration is included. |
| AI provider | Default the report-aligned profile to local Ollama with Llama 3 and BGE-M3. Preserve an explicit optional cloud configuration. | Page 25 describes local inference. Report which provider actually ran. |
| Status transitions | Keep explicitly permitted clarification and reopening paths. Document the exceptions to “forward-only.” | Preserve the implemented student workflow and existing permissions. |
| Future work | Leave voice submission, conversational assistance, multilingual voice and predictive anomaly work outside this delivery. | Chapter 8 lists future scope. |

## Phase 01 · Establish the baseline and migration safety

- [ ] Run `git status --short --branch`, `git rev-parse HEAD` and `git diff --stat`. If already on the working branch, resume it. Otherwise create `research-alignment` from the intended checkout without discarding work. Record differences from the reviewed revision.
- [ ] Check Python and Node versions against CI and installed package requirements. Use an isolated Python environment and the frontend lockfile. Inspect the root and backend Alembic configurations. Run backend commands from backend/ to select its migration tree.
- [ ] Run the applicable baseline checks in the command section. Save a copy of the original research output before running any revised benchmarks. Trace submission through AI processing, persistence, routing, the API response and the React consumer. Trace the actual callers of escalation and clustering functions.
- [ ] Add a real integration test configuration. The current backend/tests/conftest.py uses an in-memory SQLite engine and replaces the background AI task with a no-op. Retain fast isolated tests and add a PostgreSQL suite that exercises the real task body with controlled input and its own session factory.
- [ ] Test fresh installation and upgrade of a **pre-change database fixture**. The initial migration cd1346307e2b calls live Base.metadata.create_all. Adding ORM columns can make fresh installs differ from upgrades. Capture the pre-change schema before altering models. Guard additive migrations against verified equivalent objects and fail on incompatible drift. Check the vector extension explicitly. Never use the initial drop-all downgrade on user data.
- [ ] Make backend/entrypoint.sh fail visibly on migration failure. Verify that a failed disposable migration prevents API startup. Avoid running migrations separately in every worker.

**Exit check** — Record baseline counts, the actual migration head, an isolated PostgreSQL fixture, a fresh-install result and reproducible commands. Never mark a missing service as passing.

## Phase 02 · Build and test the priority engine

**Paths** · backend/app/rules/priority.py, backend/app/schemas/enums.py, backend/tests/test_rules.py.  
**Report** · Pages 21–24.

- [ ] Add a pure scoring function and a versioned policy object. Keep a compatibility wrapper for callers expecting a priority and reason list until all callers migrate.
- [ ] Define the rubric with examples for each dimension. Severity measures harm or lost function, urgency measures time pressure, impact measures the affected scope and safety risk measures danger. Suggested anchors are 0 for a confirmed absence of that factor, 5 for a material issue and 10 for an extreme issue. Distinguish unknown evidence from a known zero. Explain intermediate scores. Retain immediately actionable safety rules.
- [ ] Validate finite inputs, nonnegative weights summing to 1 within tolerance, positive normalization ranges and strictly ordered cutoffs. Reject invalid policy updates. Use decimal arithmetic or equivalent boundary-safe comparisons. Round for display only.

```text
x* = (x - xmin) / (xmax - xmin)       initial bounds [0, 10]
P  = 0.30 S* + 0.25 U* + 0.20 I* + 0.25 R*
P' = 1.00 if R* >= 0.90, otherwise P
Critical if P' >= 0.80
High     if 0.60 <= P' < 0.80
Medium   if 0.35 <= P' < 0.60
Low      if P' < 0.35
```

- [ ] Return raw and normalized inputs, each weighted contribution, P, P', policy version, reasons and override source. Keep an explicit emergency rule distinct from the numerical override. An urgent safety signal must still work during an AI outage.
- [ ] Test the following **constructed fixtures**. They reproduce the chart totals. The original chart does not supply the underlying raw inputs. These are numerical tests, not expected model outputs for every similarly worded grievance.

| Fixture | S | U | I | R | P | P' | Level |
|---|---:|---:|---:|---:|---:|---:|---|
| Individual Wi-Fi issue | 2 | 2 | 2 | 2 | 0.20 | 0.20 | LOW |
| Hostel water failure | 6 | 8 | 6 | 4 | 0.60 | 0.60 | HIGH |
| Laboratory example | 8 | 8 | 5 | 8 | 0.74 | 0.74 | HIGH |
| Gas leak override | 6 | 7 | 2 | 9 | 0.62 | 1.00 | CRITICAL |

**Exit check** — All four rows reproduce exactly. Test immediately below, at and above 0.35, 0.60, 0.80 and risk 0.90. Test all zeroes, all tens and invalid values. A credible immediate hazard still activates the separate emergency safeguard.

## Phase 03 · Connect AI signals to real cases

**Paths** · backend/app/ai/ai_service.py, services/ai_tasks.py, services/routing_service.py, api/grievances.py, schemas/grievance.py, models.py and frontend/src/components/common/AIInsightCard.tsx. Backend paths after the first are relative to backend/app/.

- [ ] Add a shared text-preparation function for English, Hindi and Hinglish. Normalize Unicode and whitespace without losing room numbers, negations, dates or the original complaint. Keep untrusted text separate from instructions. Enforce length limits before framing the prompt so closing delimiters survive.
- [ ] Validate structured output with Pydantic, finite scores, strict booleans, known categories, valid subcategory relationships, duration, evidence and bounded confidence. A string such as "false" must never become true during type conversion. Treat invalid output as unavailable and flag review.
- [ ] Store provider, actual model, version if available, fallback reason, input revision, scoring breakdown, stage and reviewer provenance. Use a migration for new fields. Record an explicit unknown for missing metadata.
- [ ] Save the grievance, tracking ID, initial deterministic result and recoverable pending work in one transaction. Never block submission on a model call. Process AI and embeddings independently with bounded timeouts. Persist a successful result even if the other operation fails. Make pending work recoverable after a restart.
- [ ] Recalculate provisional priority through the phase 02 engine. Remove the automatic MEDIUM floor that prevents LOW. A stale task must not overwrite newer text, a human decision, a verified safety escalation or a terminal status. Recheck the current revision immediately before writing.
- [ ] Return consistent fields through both case details and the AI-analysis route. Show the breakdown, source, reasons and pending or unavailable state in the existing interface. Keep original evidence restricted to authorized users.

**Exit check** — Exercise submission with valid output, invalid JSON, invalid booleans, missing fields, an unavailable model, a partial failure and a retry after officer correction. Verify the stored row and response after refresh. A staff-approved result survives.

## Phase 04 · Correct BGE-M3 and cosine similarity

**Paths** · backend/app/ai/ai_service.py, backend/app/api/ai.py, backend/app/services/ai_tasks.py, backend/app/models.py and backend/tests/test_ai_resilience.py.  
**Report** · Pages 19–20.

- [ ] Use a shared embedding adapter and similarity utility for ingestion, retrieval and evaluation. Validate exactly 1,024 finite values and a nonzero norm for BGE-M3. Handle PostgreSQL vector arrays and JSON lists explicitly. Avoid truth-value checks on vector arrays.
- [ ] Compute `E_i = f_BGE-M3(G_i)` and `cos(A,B) = sum(a_i*b_i) / (sqrt(sum(a_i²))*sqrt(sum(b_i²)))`. Keep the signed range [-1,1]. Invalid vectors produce an unavailable result and never a fabricated zero similarity or zero embedding.
- [ ] Store model identity and input revision. Compare only compatible vectors. Keep embedding failure separate from classification. Add bounded retries, an idempotent repair command with dry-run counts and a resumable batch mode. Preserve valid rows. Never run repair on production here.
- [ ] Align background and interactive candidate retrieval. Use pgvector cosine distance on PostgreSQL where supported, with exact similarity equal to 1 minus distance. Verify parity against a reference calculation. Apply authorization and eligibility before ranking. Make any recency or candidate limit explicit and test it.

**Exit check** — Identical, orthogonal and opposite inputs yield 1, 0 and −1. Handle missing, mismatched, nonfinite and zero vectors. Replace the old zero-vector fallback expectation with an unavailable-state test. Exercise a real local BGE-M3 call separately from fixtures.

## Phase 05 · Decide whether two cases describe the same incident

**Report** · Pages 30 and 51–52.

- [ ] Implement one shared `DuplicateDecision = f(similarity, category, location, time, status)` for both write and read paths. Return the semantic score, each contextual comparison, missing inputs, explanation, policy version and proposed relation.
- [ ] Use structured campus, block, floor and room identifiers when available. Preserve unknown locations and avoid assigning a placeholder location. Carry incident_date through the submission form and API. Prefer incident time and label any use of filing time. Normalize timestamps to UTC.
- [ ] Begin with the transparent candidate policy below. The report leaves the exact logic open. Keep the time interval configurable by incident type. Start with 48 hours for the synthetic demo and validate on separate labelled cases.

| Condition | Proposed outcome |
|---|---|
| Missing or invalid vector | Similarity unavailable. Allow manual review. |
| Similarity below 0.75 | No automatic candidate. Preserve a human decision. |
| Score at least 0.75 with a context conflict or missing details | At most RELATED, with conflict or missing-field reasons. |
| Score from 0.75 up to 0.85 with compatible context | RELATED. |
| Score at least 0.85 and compatible category, location, time and active status | POTENTIAL_DUPLICATE pending a human decision. |

- [ ] Correct the current 0.65 API default versus 0.75 background mismatch. Separate a search filter from the policy that proposes a relation. Preserve confirmed and rejected decisions across retries.

**Exit check** — Compare the same issue across two hostel blocks, the same room on different dates, slow versus broken computers, a closed incident versus a new one, a multilingual paraphrase and a missing location. No score alone confirms a duplicate.

## Phase 06 · Make duplicate review persistent

**Paths** · GrievanceRelation, backend/app/api/ai.py, frontend/src/pages/DuplicateReview.tsx and frontend/src/services/grievanceService.ts.

- [ ] Add a review state distinct from the relation type. Preserve old rows, separating previously confirmed links from unreviewed score-based labels. Use a canonical unordered pair with a database uniqueness constraint. Keep the chosen primary ID separate from pair ordering.
- [ ] Add a transactional confirm or reject action with object-level authorization for both cases, reviewer, timestamp and reason. Reject self-links and conflicting or circular parent assignments. Protect concurrent writes and make identical repeated decisions idempotent.
- [ ] Record a link without erasing either case. Keep each student's evidence and tracking ID. Separate closure from linking and validate any later closure through the lifecycle service.
- [ ] Remove the default 85% match, fallback to an arbitrary grievance and local-only merge. Refresh the score when switching the target. Discard stale responses and show an explicit empty state. Disable confirmation until the chosen pair is loaded. Remove or disable any automatic merge setting that contradicts human review.

**Exit check** — An authorized decision survives reload and worker reruns. A denied or failed request changes neither case and never displays a success toast. A second reviewer cannot silently overwrite the first.

## Phase 07 · Enforce confidence-aware routing and human review

**Paths** · backend/app/rules/routing.py, rules/state_machine.py, services/routing_service.py, services/grievance_service.py, api/grievances.py and the authority queue, workspace and admin settings.

- [ ] Separate a recommended department from a binding assignment. Use an active category/subcategory rule first, then an active category rule. Treat only unambiguous authorized mappings as eligible. If a department has multiple active officers, use its configured assignment policy or keep the case in its authorized team queue. Save the recommendation, confidence, decision path and reason.
- [ ] Apply the confidence gate to the actual submission and background paths. Avoid assigning a department before the gate runs. A validated high-confidence suggestion can use deterministic routing. Send low-confidence, conflicting, unmapped, failed or high-impact cases to an authorized review queue. A safety alert must be raised immediately even when review remains pending.
- [ ] On AI outage, preserve any deterministic recommendation, route to a staffed review queue and make unresolved cases visible. Never fabricate an officer assignment. Persist admin threshold changes and convert UI percentages to ratios exactly once. Treat self-reported confidence as an estimate.
- [ ] Provide a role-restricted correction action for category, subcategory, priority and department with reason, version check and audit history. Validate the final department and assignee together, even when the caller omits the department field. Retain previous values and prevent background overwrites.
- [ ] Centralize authorized transitions for manual assignments, status changes, review, reopening and worker actions. Avoid client-generated chains of artificial intermediate statuses in updateStatusAsync. Preserve legitimate transitions and keep timestamps and events in one transaction.

**Exit check** — Test 0.79, 0.80 and 0.81, ambiguous labels, missing mappings, inactive departments, explicit officer changes, unavailable inference and a safety case at zero confidence. Verify access with two departments and two students.

## Phase 08 · Discover recurring issues every 15 minutes

**Paths** · backend/app/services/institutional_service.py, backend/requirements.txt, InstitutionalIssue, InstitutionalIssueMember and the SystemInsights, InstitutionalIssues and InstitutionalIssueDetail pages.  
**Report** · Pages 30 and 35.

- [ ] Add a compatible scikit-learn dependency. Select eligible grievances in a bounded configurable window and preserve multilingual text. Use compatible category and campus context to restrict grouping. Keep unique complaints even when multiple students report one issue.
- [ ] Use TF-IDF features and DBSCAN with cosine distance. One reproducible starting configuration is character word-boundary n-grams of lengths 3–5, L2 normalization, eps=0.35, min_samples=3 and a seven-day lookback. These are proposed parameters. Record them and calibrate them on manually labelled validation groups.
- [ ] With smoothed IDF and raw term counts, use `idf(t) = ln((1 + N)/(1 + df(t))) + 1`, `tfidf(t,d) = count(t,d) × idf(t)`, then normalize each nonempty document vector. DBSCAN uses distance `1 - cosine_similarity`. Count the point itself in the neighborhood. Treat label −1 as noise. Handle empty corpora and sparse input without crashing.
- [ ] Upsert proposed issues and memberships. Use durable cluster identity and reconcile overlapping runs by shared membership and incident context. DBSCAN's numeric labels can change between runs. Preserve reviewed groups and flag ambiguous splits or merges. Count reports and distinct reporters separately. Restrict case details to authorized viewers.
- [ ] Add a runnable one-shot job and a recurring 15-minute schedule. Use a separate worker process or an equivalent existing scheduler with database locking and a durable run record. Include an actual local start command, retry handling, last-success time and failure reporting. Reuse this worker in phase 10. Do not start a separate scheduler in every web process.

**Exit check** — Three near-identical reports for one location produce a test cluster, unrelated noise stays separate and another building stays distinct. Repeated and concurrent runs do not multiply issues. Verify discovery, persistence and admin display with a fresh browser session. Test an empty dataset and a failed summarizer.

## Phase 09 · Implement two SLA clocks

**Paths** · backend/app/rules/sla.py, models.py, schemas/admin.py, api/admin.py, api/grievances.py, services/routing_service.py, backend/seed.py, backend/tests/conftest.py, AdminSLA.tsx and adminService.ts.  
**Report** · Pages 36 and 44, Figure 16.

| Priority | First response hours | Resolution hours |
|---|---:|---:|
| CRITICAL | 2 | 12 |
| HIGH | 6 | 24 |
| MEDIUM | 12 | 48 |
| LOW | 24 | 96 |

- [ ] Store response and resolution durations, escalation settings and a policy version. Support a department-specific rule followed by the global priority policy and then the documented defaults. Keep a department-wide reporting target separate from the case policy. Require positive windows with response no later than resolution.
- [ ] Migrate existing policies safely. Replace the legacy LOW default of 120 hours for new policies. Preserve demonstrably customized values. Flag ambiguous legacy settings for review. Preserve existing case deadlines and record missing history as unknown. Keep the existing hours and sla_deadline fields as transitional aliases for resolution where needed.
- [ ] Calculate both deadlines from the same recorded UTC submission time, `t_response = t_submitted + Δ_response` and `t_resolution = t_submitted + Δ_resolution`. Store actual first response, resolution timestamps and the applied policy snapshot. On authorized reprioritization recalculate from submission, record the prior deadline and retain breaches. Never restart the clock on a routine edit.
- [ ] Define the first response as an official student-visible staff reply or a documented resolution communicated to the student. Exclude internal notes, drafts and automatic acknowledgements. Track reopening separately to preserve the original resolution event. Use elapsed hours unless an institutional calendar is specified.
- [ ] Update the backend and frontend together. Remove firstResponseHours estimates based on hours divided by four, local-only escalation toggles and invented deadlines. Save settings server-side, check the response and reload. Update seeds and old LOW assertions with the documented reason.

**Exit check** — A CRITICAL case filed on 1 January at 10:00 UTC has deadlines at 12:00 and 22:00 UTC that day. A LOW case filed then has deadlines on 2 and 5 January at 10:00 UTC. Verify custom policy precedence, equality at the deadline, late actions, time zones, response without resolution, historical policy preservation and reload.

## Phase 10 · Detect missed deadlines and deliver notifications

**Paths** · backend/app/services/sla_service.py, backend/app/api/notifications.py, the common worker and the notification and escalation workspaces.  
**Report** · Pages 27–29 and 42–44.

- [ ] Run a separate deadline scan on the shared worker. A one-minute scan is a proposed operational default. Keep it configurable. Check each outstanding clock independently and detect late completion even when it occurred between scans. A timestamp equal to the deadline is on time.
- [ ] Record deadline, detection time, clock kind, policy version and lifecycle cycle. A breach is a historical fact even when auto-escalation is disabled. Skip completed obligations and avoid duplicate or misleading escalation for cases that have already ended.
- [ ] Respect enabled policies and resolve an active recipient or team. If unavailable, leave a visible action-required record and retry. Only claim escalation when a successful handoff or appropriate authorized action has been recorded. Use a system actor for automatic actions. Never attribute an automatic breach to the student.
- [ ] Check the allowed state graph. Where a pending state cannot enter ESCALATED, retain the valid state and record a separate breach and review event, or add an explicitly tested policy transition. Never invent a chain of statuses to force an outcome.
- [ ] Emit in-app notifications on assignment, information requests, relevant progress, warning, breach, resolution and authorized reopening. Deduplicate by case, cycle, event, obligation and recipient. Keep event creation transactional and record channel outcomes. A read receipt and successful delivery are different events.

**Exit check** — Use a controllable clock. Test both windows, a disabled policy, a missing recipient, completed cases, a late reply between scans, restart recovery and two simultaneous workers. Assert the number of events per recipient and verify both the staff and student views.

## Phase 11 · Complete audit records and AI safeguards

**Paths** · backend/app/api/deps.py, api/evidence.py, AI adapter, application services, AuditLog, frontend/src/services/auditService.ts and frontend/src/pages/AdminAuditLogs.tsx.  
**Report** · Pages 37, 44–45 and 50–52.

- [ ] Enforce role, ownership, department and anonymous-report rules on detail and list routes, related-case access, aggregate queries, exports and evidence. Keep internal comments and private reviewer notes out of student responses. Test inactive accounts, logout and denied cross-account reads.
- [ ] Keep the original complaint intact. Validate model output before using it. Test that complaint text containing embedded instructions cannot change roles, deadlines or status. Only explicitly authorized application code can approve corrections, send a response, change a role or close a case. Keep drafts editable until the officer confirms. Require a real resolution reason and only accept feedback from the owner after an eligible resolution.
- [ ] Record submission, triage, correction, assignment, relation review, cluster review, status, feedback, policy edits, SLA and escalation events in the same transaction as their changes. Record actor type, identifiers, UTC timestamp, changed fields and reason without copying private complaint bodies into logs.
- [ ] Serve paginated server audit history and restricted filtered export. Remove randomly generated IP addresses and local demo events from live views. Use a separate database migration role and append-only application permissions for audit records where supported. Test the restriction using the application role. Describe only verified protections and document privileged access limitations.

**Exit check** — Invalid model responses cannot trigger privileged actions. A failed business transaction cannot leave a false success event. Verify the real audit view after a fresh login, including system actors. Check anonymous display and evidence access.

## Phase 12 · Reconcile analytics and remove fabricated live values

**Paths** · backend/app/api/analytics.py, frontend/src/services/, authority and admin dashboards, analytics and the student portal.  
**Report** · Pages 39–45 and 48–49.

- [ ] Use server-side aggregates for the full authorized population and selected date range. Never derive institution-wide measures from the first 100 client records. Keep department filters and time windows consistent. Define each denominator and display sample size and time range.
- [ ] Calculate the following from events. A missing denominator yields unavailable with the reason. Preserve real zeroes. Distinguish resolution from cancellation, duplicate linking or administrative closure.

| Metric | Definition |
|---|---|
| Resolution SLA compliance | 100 × eligible resolutions on or before the applicable deadline / all eligible resolutions |
| Mean resolution time in hours | Sum of valid resolution minus submission durations in hours / count of those durations |
| Breaches and escalations | Count distinct breached obligations and separately count distinct escalated cases. Retain historical events. |
| Mean escalation delay | Mean of successful escalation time minus the breached deadline for eligible escalations. Report unresolved handoffs separately. |
| Notification delivery rate | 100 × delivered notifications / attempted notifications for the same channel. Define what the channel can confirm. |
| Task success rate | 100 × successfully completed evaluation tasks / attempted evaluation tasks |
| CSAT | Sum of valid case ratings / number of valid case ratings. Keep questionnaire results separate. |

- [ ] Restrict simulated data and role switching to an explicit demo mode. Live empty lists remain empty. Show loading, unavailable, stale and failure states clearly. Do not infer urgency, sentiment, identity, confidence or a successful write from placeholder defaults. Invalidate or isolate caches when a user signs out or changes role. Never serve a previous user's cached records after an access denial.
- [ ] Test at least 101 records across multiple pages, no eligible records and a fully missed set. Verify that a later edit does not change resolution time. For three eligible cases resolved in 2, 4 and 9 hours with a 6-hour target, require 66.67% compliance and a 5-hour mean. One extra open case must leave both values unchanged.

**Exit check** — Independently calculated fixture totals match API and UI after refresh. Students see their own data. Authorities see only authorized records. The admin overview reflects the same underlying events.

## Phase 13 · Rebuild the research evaluation

**Paths** · backend/experiments/benchmark_*.py, backend/experiments/run_all_experiments.py, backend/docs/research_experiments_results.md and docs/research_experiments_results.md.  
**Report** · Pages 38–45, 48–49 and 51.

- [ ] Establish one canonical results artifact and generate any second copy from the same data. Label legacy hardcoded figures as unverified. Remove fixed claims including 94.5% category F1, 99.2% safety recall, perfect duplicate detection and unconditional completion statements from generated summaries.
- [ ] Build a versioned, de-identified evaluation format with case ID, language, incident group, time, location, expected category, department, priority, safety flag, pair labels, group labels and reviewer provenance as applicable. Keep synthetic demonstrations separate from manually verified data. Split by incident group before tuning to prevent paraphrases leaking into the test set.
- [ ] Use validation data for thresholds and cluster parameters. Freeze them before scoring held-out test cases. Save dataset version, split, seed, code revision, model identity, policy version, raw predictions, exclusions, failures and latency. Never manufacture human labels or survey respondents.
- [ ] Make the runner discover or explicitly invoke **every** declared experiment, including classification. Use production functions for the candidate system. Keep lexical or keyword baselines distinctly labelled. Never pass the expected category as a prediction to an end-to-end routing test. Count errors, abstentions and fallbacks separately. A fallback alone earns no credit.
- [ ] Evaluate classification and priority with per-class results, support, macro-F1 and confusion matrices. Highlight missed critical cases. Test genuine BGE-M3 inference and contextual pair decisions. Measure candidate retrieval separately from human-confirmed outcomes. Report routing by automatic, reviewed, unresolved and incorrect cases. Compare proposed clusters against labelled incident groups using pairwise precision, recall and F1. Noise points must not form one shared cluster.
- [ ] Measure submission, model and retrieval latency independently with measured sample counts and percentiles. If retaining Top-3 or MRR@5, use real ranked results. With no ranked output, omit the metric. Use blinded human ratings for draft quality when available. Until then, label examples as simulated and leave unmeasured scores unavailable.

### Metric definitions

| Quantity | Calculation |
|---|---|
| Binary accuracy | (TP + TN) / (TP + TN + FP + FN) |
| Multiclass accuracy | Correct labels / all labelled cases in the declared evaluation set |
| Precision | TP / (TP + FP) |
| Recall | TP / (TP + FN) |
| F1 | 2 × TP / (2 × TP + FP + FN) |
| False-positive rate | FP / (FP + TN) |
| False-negative rate | FN / (FN + TP) |
| Macro-F1 | Mean of per-class F1 using a declared zero-support convention. Report class counts. |
| Routing accuracy | 100 × correct department predictions / all eligible labelled routing cases |
| Automated coverage | 100 × automatically routed cases / eligible routing cases |
| Human review rate | 100 × cases sent for review / eligible cases |
| MRR@5, if supported | Mean reciprocal rank of the first relevant result in the top five, with zero for a miss |

Use ratios internally. Convert to percentages only when labelled. For a zero denominator report unavailable, with explicit exclusions and counts. Report end-to-end performance alongside any conditional metric for successful inference. Keep assisted outcomes separate from automatic predictions.

**Exit check** — A deliberately wrong prediction lowers the relevant metric. A fully unavailable model produces a labelled unavailable or failed experiment. A known example with TP=3, FP=1, FN=2, TN=4 gives accuracy 0.70, precision 0.75, recall 0.60 and F1 approximately 0.6667. Reproduce the reported metrics from saved predictions in a second run.

## Phase 14 · Verify the complete system and prepare the demo

- [ ] Trace all 16 functional cases below to actual tests. Link test names and results to the matrix. Record every skipped or blocked check and any residual regression.
- [ ] Run the full local suite, migration tests, frontend build and a live browser journey. Exercise correction, feedback, notification read state, anonymous submissions and evidence across sessions. Start the API, worker and frontend using clean documented settings. Verify both a genuine local-model run and a separate model-offline run. A mocked provider cannot verify local inference.
- [ ] Exercise a restart after submission and after a breach. Check that the task is recovered, no duplicate business action occurs and the original tracking code still works. Run a second pass against the same disposable dataset.
- [ ] Update CI to cover meaningful backend, PostgreSQL, frontend, migration and browser checks. Keep any real-model job explicit and separately reported. Check deployment configuration for one migration owner, a reachable model host, explicit allowed frontend origins, a working API base URL and an actual worker start command. Verify locally without deploying.
- [ ] Update README, docs/ARCHITECTURE.md, docs/API_REFERENCE.md and docs/REPORT_ALIGNMENT.md. Explain the specific implementation and any differences from the report. Scope O(nd) to an exact scan of n vectors of dimension d. Include preprocessing, inference, routing and scheduled clustering separately. Avoid unmeasured speed claims.
- [ ] Create docs/DEMO_RUNBOOK.md with Windows PowerShell or WSL setup as applicable, environment variable names, local prerequisites, model checks, migrations, test-data setup, start and stop commands, URLs, troubleshooting and rollback steps. No live passwords or personal data in the runbook.
- [ ] Write docs/FINAL_VERIFICATION.md containing the tested revision, change summary, migration evidence, test results, measured metrics, missing prerequisites, known limitations and a readiness decision for each mode. Use READY only when all required checks for that mode passed.

### Functional verification matrix

| Report ID | Required behavior | Evidence for passing |
|---|---|---|
| TC-01 | Valid student login | Correct identity and student dashboard after refresh |
| TC-02 | Invalid login | Rejection without an authenticated session |
| TC-03 | Role separation | Student ownership, department scoping and admin access verified through API and UI |
| TC-04 | Submit grievance | One persisted case, unique code and initial history, including a retry scenario |
| TC-05 | Incomplete submission | Empty and whitespace-only descriptions fail validation with no partial case |
| TC-06 | AI classification | Real model result and exact priority calculation checked separately against reference cases |
| TC-07 | Department routing | Correct mapping for a clear case and human review for an uncertain case |
| TC-08 | Student tracking | Own case can be retrieved with current status, timeline and both deadlines |
| TC-09 | Authority update | Valid transition persists. Invalid or unauthorized transition produces no side effects. |
| TC-10 | Notifications | Correct event and recipient, persisted read state, no duplicate after retry |
| TC-11 | SLA breach | Both clocks covered, configured escalation happens once and disabled escalation stays disabled |
| TC-12 | Resolution | Staff action and response visible to owner, timestamps recorded and eligible feedback accepted once |
| TC-13 | Clustering | Related fixture cases group correctly. Unrelated cases and noise stay separate. |
| TC-14 | Audit trail | Staff and system events have correct identity, action, target and UTC timestamp |
| TC-15 | Evidence | Allowed upload and authorized retrieval work. Invalid, oversized and unauthorized requests fail. |
| TC-16 | Admin policies | Updated department or SLA settings survive a new session and affect the next eligible grievance |

### Local verification commands

These commands reflect the reviewed repository. Recheck scripts and paths if HEAD changed. Use a disposable database with the vector extension available. Ensure the API, worker and integration tests use the intended test database. Use a separate isolated browser-test database if the suite resets data. Never point test fixtures at production.

From the repository root, inspect the working tree and create a Python environment if one is not already active. Choose the command for the current shell.

```sh
git status --short --branch
git rev-parse HEAD
python --version
node --version
npm --version
python -m venv .venv
```

On Windows PowerShell activate with `.\.venv\Scripts\Activate.ps1`. On WSL or Linux use `source .venv/bin/activate`. Use the activated Python interpreter for backend commands. If a different venv already exists, use it instead.

From backend/ in the configured test environment, run the following. Verify the resolved database destination before the upgrade.

```sh
python -m pip install -r requirements.txt
python -m pip check
python -m alembic heads
python -m alembic current
python -m alembic upgrade head
python -m alembic current
python -m pytest -q --tb=short -ra
```

From frontend/ run the following.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run playwright:install
```

For a live run, check model availability with `ollama list`. Use the configured local model names. Start the backend from backend/ using `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. Check `http://127.0.0.1:8000/health` for the database state. Start the worker using the real command implemented in phase 08, and verify its most recent successful run.

From frontend/ point VITE_API_URL to `http://127.0.0.1:8000/api/v1` and allow the test frontend origin in the development API settings. Run `npm run test:e2e`. The reviewed Playwright config launches Vite at `http://127.0.0.1:5173`. Make sure the live journey actually calls the backend and does not intercept or mock those requests. For manual use, run `npm run dev -- --host 127.0.0.1 --port 5173` after Playwright releases the port.

From backend/ run `python -m experiments.run_all_experiments` after phase 13, using the required isolated evaluation inputs. If new flags or separate PostgreSQL test commands are needed, record and execute the exact revised commands in the runbook. Run `git diff --check` and inspect both tracked and untracked changes before reporting completion.

### Five-minute demonstration

1. As a student, submit a synthetic hostel water outage. Show the tracking code, initial priority and both deadlines.
2. As an officer, inspect actual AI signals, the four weighted contributions, any safety override and the routing explanation. Compare another block's similar complaint without linking it automatically.
3. Review a low-confidence case and record an officer correction. Refresh and show that the correction persists.
4. As an admin, run the one-shot cluster job on the prepared test set. Show the grouped incident and separate counts for reports and reporters. Use a test clock or seeded overdue fixture to demonstrate a single escalation. Never change the machine clock.
5. Resolve a case, submit feedback as its owner and verify the timeline, notifications, audit record and updated dashboard. Show the evaluation evidence and name any still-unverified features.

### Recovery and final response

If an upgrade fails, stop the affected local components, retain the error and repair the migration on a fresh fixture. Test restore from a disposable backup before relying on it. Roll back only changes created by this run. Avoid destructive reset commands or a blanket Alembic downgrade. Preserve compatible data and disable a failing optional background feature independently when feasible.

The agent's final response should list working features, exact checks and results, local start commands, evidence paths, outstanding issues and any deviations from the report. A functioning offline workflow can be reported separately when Ollama is unavailable. Keep full AI readiness unverified until the real model path passes.
