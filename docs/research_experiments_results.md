# GrievAI — Reproducible Research Evaluation Results

> **Dataset:** `synthetic-eval-v1.0` (Synthetic demonstration dataset (not manually verified production labels))  
> **Code Revision:** `3d5b75a`  
> **Generated:** `2026-12-19T09:19:18.934110+00:00`  
> **Note:** Legacy hardcoded benchmark claims (94.5% category F1, 99.2% safety recall, 100% duplicate detection) are archived as unverified in `docs/research_experiments_results.baseline.md`. All numbers below are computed from actual code execution.

---

## 1. Experiment 1 — Classification, Safety & Priority (Deterministic Rule Baseline)

- **Policy Version:** `priority-v1.0` | **Samples:** `10` | **Mean Latency:** `0.008 ms`
- **Live LLM NLU Status:** `UNAVAILABLE` (live_llm not requested)

| Metric | Observed Value |
|---|---:|
| Priority Multiclass Accuracy | 1.0000 |
| Priority Macro-F1 (classes=3) | 1.0000 |
| Safety Binary Precision | 1.0000 |
| Safety Binary Recall | 1.0000 |
| Safety Binary F1 | 1.0000 |
| Safety FPR / FNR | 0.0000 / 0.0000 |

---

## 2. Experiment 2 — Recurring Issue Clustering (TF-IDF + DBSCAN) & Retrieval

- **Policy Version:** `tfidf-dbscan-v1.0` | **Samples:** `10` | **Latency:** `23.446 ms`
- **BGE-M3 Retrieval Status:** `UNAVAILABLE` (live_llm not requested)

| Metric | Observed Value |
|---|---:|
| Pairwise Precision | UNAVAILABLE |
| Pairwise Recall | 0.0000 |
| Pairwise F1 | 0.0000 |

---

## 3. Experiment 3 — Department Routing Accuracy

| Metric | Observed Value |
|---|---:|
| Eligible Cases | 10 |
| Routing Accuracy | 50.00% |
| Automated Coverage | 50.00% |
| Human Review Rate | 50.00% |
| Unresolved / Incorrect | 0 / 0 |

---

## 4. Experiment 4 — Response Draft Quality

- **Status:** `UNAVAILABLE` (No blinded human evaluation ratings collected; simulated survey scores omitted by policy).
