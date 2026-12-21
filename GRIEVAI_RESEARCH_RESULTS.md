# GrievAI Reproducible Research & Experimental Results

All experiments in [research/](file:///e:/GrievAI/research/README.md) were executed against the actual GrievAI implementation using synthetic data and isolated temporary environments. Zero results were fabricated or manually adjusted.

---

## Experiment A — Multilingual Priority Consistency (25 EN–Hinglish Pairs = 50 Messages)

- **Dataset:** [multilingual_priority_25_pairs.json](file:///e:/GrievAI/research/datasets/multilingual_priority_25_pairs.json)
- **Script:** [run_experiment_a.py](file:///e:/GrievAI/research/scripts/run_experiment_a.py) (`--live-llm`, `llama3:latest` live, `fallback_count = 0`)
- **Output:** [experiment_a_results.json](file:///e:/GrievAI/research/results/experiment_a_results.json)

| Pipeline Mode | Overall Accuracy | Macro-F1 | English Acc | Hinglish Acc | EN–Hinglish Pair Agreement | Safety Recall (`CRITICAL`) |
|---|---:|---:|---:|---:|---:|---:|
| **1. Initial Rule-Based (`category=None`)** | **96.00%** (`48/50`) | **0.9626** | `96.0%` | `96.0%` | **25 / 25 (`100.0%`)** | **1.0000** (`10/10`) |
| **2. Category-Assisted Rule** | **94.00%** (`47/50`) | **0.9466** | — | — | **24 / 25 (`96.0%`)** | **1.0000** (`10/10`) |
| **3. Live AI (`llama3`) + MCDM** | **40.00%** (`20/50`) | **0.3829** | `44.0%` | `36.0%` | **20 / 25 (`80.0%`)** | **1.0000** (`10/10`) |

**Key Observations & Confusion Matrix Insights:**
- Safety-critical Hinglish complaints (`chedkhani`, `dhamki`, `aag lag`, `bijli ka jhatka`, `gas ki smell`) achieved **100% safety recall** across all three modes — zero emergencies were downgraded due to language.
- Rule-based misses (`2/50`): Both EN and Hinglish messages of `MP-08` (*food poisoning*, reference `HIGH`) matched the `"poison"` substring in `CRITICAL_KEYWORDS` and escalated conservatively to `CRITICAL` (`precision = 0.8333`, zero false negatives on safety). In category-assisted mode, `MP-16` (EN leaking tap) additionally elevated to `HIGH` via generic hostel fallback (`47/50 = 94.0%`).
- Uncalibrated `llama3` numeric scores (`S, U, I, R`) systematically under-scored routine/moderate complaints (`13/14` `MEDIUM` scored `LOW`; `11/18` `HIGH` scored `MEDIUM`), empirically proving why deterministic MCDM floors remain essential alongside LLM NLU.

---

## Experiment B — Category-Based Water Priority Evaluation (5 EN–Hinglish Pairs = 10 Messages)

- **Dataset:** [water_priority_5_pairs.json](file:///e:/GrievAI/research/datasets/water_priority_5_pairs.json)
- **Script:** [run_experiment_b.py](file:///e:/GrievAI/research/scripts/run_experiment_b.py) (`--live-llm`)
- **Output:** [experiment_b_results.json](file:///e:/GrievAI/research/results/experiment_b_results.json)

| Configuration Mode | Exact Match (`out of 10`) | `WP-01` Leaking Tap (EN / HG) | `WP-03` Full Outage (EN / HG) | `WP-05` Electrical Burst Hazard (EN / HG) |
|---|---|---|---|---|
| **Without Category** | **9 / 10** | `MEDIUM` / `MEDIUM` | `HIGH` / `HIGH` | `CRITICAL` / `CRITICAL` |
| **With `Hostel & Residence`** | **9 / 10** | `HIGH` / `MEDIUM` | `HIGH` / `HIGH` | `CRITICAL` / `CRITICAL` |
| **Live AI (`llama3` + MCDM)** | **3 / 10** | `LOW` / `LOW` | `MEDIUM` / `HIGH` | `CRITICAL` / `CRITICAL` |

**Key Finding:**
- Hinglish `WP-01` (`nal tapak`) remained `MEDIUM` while `WP-03` (`paani nahi`) elevated to `HIGH` (`distinguished=true`), whereas English `WP-01` (`"tap is leaking slowly"`) missed the exact `"leaking tap"` keyword substring and was promoted to `HIGH` by generic `Hostel & Residence` fallback policy. All modes assigned `CRITICAL` ($P' = 1.0$) to the live electrical-water burst (`WP-05`).

---

## Experiment C — Computational Performance Benchmarks

- **Script:** [run_experiment_c.py](file:///e:/GrievAI/research/scripts/run_experiment_c.py) (`--live-llm`)
- **Output:** [experiment_c_results.json](file:///e:/GrievAI/research/results/experiment_c_results.json)
- **Hardware & Environment:** Windows 11, Python 3.14.4, 20 CPU cores, Intel64 Family 6 Model 198, isolated SQLite WAL (`pgvector` HNSW unavailable locally).

### Vector Search Latency (`dim = 1024`)

| Dataset Size | Python Exact Cosine Scan (Median / P95) | Vectorized NumPy Scan (Median / P95) | 20% Category-Partitioned Scan (Median / P95) |
|---:|---:|---:|---:|
| `500` vectors | `113.50 ms` / `177.25 ms` | `0.288 ms` / `0.337 ms` | `0.028 ms` / `0.069 ms` |
| `2,000` vectors | `710.40 ms` / `759.38 ms` | `0.499 ms` / `0.628 ms` | `0.132 ms` / `0.157 ms` |

### API, Concurrency & Live Ollama Latencies

| Benchmark | Sample Size | Median | P95 | Notes |
|---|---:|---:|---:|---|
| `GET /api/v1/health` | 15 (after 1 warm-up) | `2.224 ms` | `2.737 ms` | Isolated SQLite WAL |
| `POST /api/v1/grievances` | 15 | `16.262 ms` | `17.783 ms` | Background LLM mocked out to isolate HTTP/DB |
| `GET /api/v1/grievances` | 15 | `18.587 ms` | `34.377 ms` | Authorized list query |
| `GET /api/v1/analytics/dashboard` | 15 | `9.565 ms` | `11.438 ms` | Live aggregation query |
| `GET /api/v1/admin/audit-logs/verify` | 15 | `6.649 ms` | `8.131 ms` | SHA-256 + HMAC chain verification |
| **Concurrent `POST /grievances` (`6` threads)** | 24 | `71.138 ms` | `278.329 ms` | **45.1 req/s** (`0.532s` total, `0` errors) |
| **Warm Ollama `llama3` triage** | 5 (after cold `7.45s` load) | `3,110.45 ms` | `3,469.88 ms` | Live `127.0.0.1:11434` |
| **Warm Ollama `bge-m3` (`1024`-d)** | 5 | `568.44 ms` | `4,440.92 ms` | Live `127.0.0.1:11434` |

---

## Experiment D — Simulated Local Loopback Network Load Test

- **Script:** [run_experiment_d.py](file:///e:/GrievAI/research/scripts/run_experiment_d.py) + Locust spec [locustfile.py](file:///e:/GrievAI/research/load/locustfile.py)
- **Output:** [experiment_d_results.json](file:///e:/GrievAI/research/results/experiment_d_results.json)
- **Scope Disclaimer:** Ran over `127.0.0.1` loopback against a single Uvicorn process and isolated SQLite WAL DB (`RATE_LIMIT_ENABLED=false`, external Ollama bypassed). **Does NOT represent physical campus Wi-Fi network testing.**

| Concurrent Synthetic Users | Total Requests | Throughput (req/s) | Median Latency | P95 Latency | Error Rate |
|---:|---:|---:|---:|---:|---:|
| `10` users | 40 | **29.97 req/s** | `175.26 ms` | `691.45 ms` | **0.0%** (`0/40`) |
| `25` users | 100 | `2.46 req/s` | `2,913.87 ms` | `30,031.48 ms` | `25.0%` (`25/100` timeouts) |
| `50` users | 200 | `1.65 req/s` | `30,209.72 ms` | `30,446.49 ms` | `100.0%` (`200/200` timeouts) |

**Engineering Takeaway:** SQLite WAL handles `~10` simultaneous loopback writers comfortably (`0%` error), whereas `>= 25` concurrent read+write + background task bursts saturate the single-process SQLite writer lock — justifying PostgreSQL + decoupled worker deployment for campus scale.

---

## Experiment E — User Satisfaction Survey Reporting

- **Script:** [run_experiment_e.py](file:///e:/GrievAI/research/scripts/run_experiment_e.py)
- **Output:** [experiment_e_results.json](file:///e:/GrievAI/research/results/experiment_e_results.json)
- **Measured Result:** `response_count = 0` (`NO_HUMAN_RESPONSES_COLLECTED_YET`). All four 5-point dimensions (`ease_of_use_mean`, `accessibility_mean`, `perceived_response_time_mean`, `overall_satisfaction_mean`) return `null` until real participants submit feedback via `/student/rate/:id`.
