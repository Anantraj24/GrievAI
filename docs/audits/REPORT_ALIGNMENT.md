# GrievAI Report Alignment & Traceability Matrix

Reference: `GrievAI_Project_Report_Final_v2.pdf` & `GrievAI_Antigravity_Plan.md`

## Phase Alignment (01–14)

| ID | Requirement / Phase | Code Path & Symbol | Test Name | Result | Status |
|---|---|---|---|---|---|
| P01 | Baseline, pre-change schema, migration fail-fast, real task integration harness | `backend/entrypoint.sh`, `backend/migrations/versions/cd1346307e2b_initial_23_tables.py`, `backend/tests/test_integration_pipeline.py` | `test_fresh_alembic_upgrade_on_disposable_sqlite`, `test_real_ai_task_pipeline_isolated_session`, `test_postgres_pgvector_integration_optional` | SQLite/integration passed; Postgres skipped (`TEST_POSTGRES_URL` unset) | PASS (SQLite) / BLOCKED (Postgres) |
| P02 | Priority scoring engine (Figure 3, weights, R*>=0.90 override, cutoffs) | `backend/app/rules/priority.py` (`PriorityPolicy`, `score_priority`) | `test_score_priority_constructed_fixtures`, `test_score_priority_boundaries_and_extremes`, `test_score_priority_invalid_inputs_and_policy_validation` | 16/16 passed in `test_rules.py` | PASS |
| P03 | AI signal validation, provenance, non-blocking persistence, stale-write guard | `backend/app/ai/ai_service.py` (`prepare_grievance_text`, `ValidatedAIOutput`), `backend/app/services/ai_tasks.py`, `frontend/src/components/common/AIInsightCard.tsx` | `test_prepare_grievance_text_multilingual_and_closing_delimiter`, `test_strict_boolean_and_invalid_json_rejected`, `test_partial_failure_low_priority_and_stale_guard` | 4/4 passed | PASS |
| P04 | BGE-M3 1024-dim validation & signed cosine similarity | `backend/app/ai/embeddings.py`, `backend/app/api/ai.py`, `backend/app/services/ai_tasks.py` | `test_ollama_client_offline_fallback`, `test_cosine_similarity_math` | Unit/API passed; live `bge-m3` pull pending | PASS (Offline) / BLOCKED (Live BGE-M3) |
| P05 | Contextual duplicate decision policy | `backend/app/services/duplicate_service.py` (`evaluate_duplicate_candidate`) | `test_duplicate_decision_contextual_cases` | Passed | PASS |
| P06 | Persistent duplicate review state & pair uniqueness | `backend/app/models.py` (`GrievanceRelation`), `backend/app/api/ai.py`, `frontend/src/pages/DuplicateReview.tsx` | `test_persistent_duplicate_review_and_auth` | Passed | PASS |
| P07 | Confidence-aware routing & human review queue | `backend/app/rules/routing.py`, `backend/app/services/routing_service.py`, `backend/app/api/grievances.py` (`apply_triage_correction`) | `test_confidence_gate_boundaries_and_safety_alert`, `test_triage_correction_and_inactive_department_guard` | 2/2 passed | PASS |
| P08 | TF-IDF + DBSCAN recurring issue clustering & 15-min worker | `backend/app/services/institutional_service.py` (`discover_recurring_issues`), `backend/app/worker.py` | `test_clustering_and_worker_idempotency` | Passed + `worker --once` CLI exited 0 | PASS |
| P09 | Two SLA clocks (Figure 16: 2/6/12/24h response, 12/24/48/96h resolution) | `backend/app/rules/sla.py`, `backend/app/models.py`, `frontend/src/pages/AdminSLA.tsx` | `test_two_sla_clocks_exact_utc_and_precedence`, `test_first_response_internal_vs_public_and_reopen_cycle` | 2/2 passed | PASS |
| P10 | Deadline scan, breach detection, deduplicated notifications | `backend/app/services/sla_service.py` (`scan_sla_deadlines`), `backend/app/api/notifications.py` | `test_sla_scan_breaches_disabled_policy_late_reply_and_dedup` | Passed | PASS |
| P11 | Audit trail & AI prompt-injection/authorization safeguards | `backend/app/api/admin.py` (`list_audit_logs`), `backend/app/api/grievances.py`, `frontend/src/pages/AdminAuditLogs.tsx` | `test_audit_logs_and_prompt_injection_safeguard`, `test_security_and_hardening.py` | Passed | PASS |
| P12 | Server-side analytics reconciliation & demo-mode isolation | `backend/app/api/analytics.py`, `frontend/src/context/AuthContext.tsx` | `test_analytics_exact_compliance_mean_and_over_100_records` | Passed (66.67%, 5.0h, 105 records) | PASS |
| P13 | Reproducible research evaluation & metric formulas | `backend/experiments/metrics.py`, `backend/experiments/run_all_experiments.py`, `docs/research_experiments_results.md` | `test_binary_metrics_known_example`, `test_noise_points_never_cluster_together`, `test_reproduce_metrics_from_saved_predictions` | 3/3 passed | PASS |
| P14 | Full verification matrix, runbook & final report | `docs/DEMO_RUNBOOK.md`, `docs/FINAL_VERIFICATION.md` | Full pytest + frontend lint/typecheck/vitest/build + worker CLI | Verified | PASS |

## Functional Verification Matrix (TC-01 to TC-16)

| Report ID | Required Behavior | Automated Test Evidence | Status |
|---|---|---|---|
| TC-01 | Valid student login | `test_login_success_and_profile_me` (`tests/test_auth.py`) | PASS |
| TC-02 | Invalid login rejected | `test_login_invalid_password_fails`, `test_unauthenticated_me_fails` (`tests/test_auth.py`) | PASS |
| TC-03 | Role separation | `test_rbac_student_blocked_from_admin_route`, `test_cross_department_bola_all_endpoints` | PASS |
| TC-04 | Submit grievance | `test_create_and_fetch_grievance`, `test_submission_creates_pending_ai_and_consistent_endpoints` | PASS |
| TC-05 | Incomplete submission rejected | `test_empty_description_rejected` (`tests/test_qa_regressions.py`) | PASS |
| TC-06 | AI classification & priority | `test_score_priority_constructed_fixtures`, `test_partial_failure_low_priority_and_stale_guard` | PASS (Offline/Mocked LLM) |
| TC-07 | Department routing | `test_confidence_gate_boundaries_and_safety_alert`, `test_routing_safety_fallback_keyword` | PASS |
| TC-08 | Student tracking & deadlines | `test_create_and_fetch_grievance`, `test_first_response_internal_vs_public_and_reopen_cycle` | PASS |
| TC-09 | Authority update & state machine | `test_valid_forward_transitions`, `test_invalid_state_transitions_raise_error` (`tests/test_state_machine.py`) | PASS |
| TC-10 | Notifications & deduplication | `test_notifications_crud`, `test_sla_scan_breaches_disabled_policy_late_reply_and_dedup` | PASS |
| TC-11 | SLA breach & escalation | `test_two_sla_clocks_exact_utc_and_precedence`, `test_sla_scan_breaches_disabled_policy_late_reply_and_dedup` | PASS |
| TC-12 | Resolution & feedback | `test_add_comment_and_feedback` (`tests/test_grievances.py`) | PASS |
| TC-13 | Clustering | `test_clustering_and_worker_idempotency` (`tests/test_phase07_08_routing_clustering.py`) | PASS |
| TC-14 | Audit trail | `test_audit_logs_and_prompt_injection_safeguard` (`tests/test_phase11_12_audit_analytics.py`) | PASS |
| TC-15 | Evidence upload & IDOR protection | `test_malicious_file_upload_rejected`, `test_idor_protection_on_evidence_download`, `test_file_upload_magic_bytes_svg_html_docx_and_download_headers` | PASS |
| TC-16 | Admin policies persist | `test_admin_department_and_category_crud`, `test_admin_sla_rules_update`, `test_confidence_gate_boundaries_and_safety_alert` | PASS |
