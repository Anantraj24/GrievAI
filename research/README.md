# GrievAI Reproducible Research & Evaluation Suite

This directory contains all datasets, evaluation scripts, load-test definitions, and measured outputs for Experiments A through E. All tests operate strictly on synthetic inputs and isolated temporary databases unless explicitly inspecting the database state in Experiment E.

## Directory Layout

- `datasets/`
  - `multilingual_priority_25_pairs.json`: 25 equivalent English–Hinglish complaint pairs (50 messages total).
  - `water_priority_5_pairs.json`: 5 equivalent English–Hinglish water complaint pairs (10 messages) spanning tap leaks, cooler defects, complete outages, contamination, and electrical-water hazards.
- `scripts/`
  - `run_experiment_a.py`: Experiment A — Multilingual priority consistency across rule-based, category-assisted, and live Ollama `llama3` MCDM modes.
  - `run_experiment_b.py`: Experiment B — Category-based priority evaluation for water complaints.
  - `run_experiment_c.py`: Experiment C — Performance benchmarking (cosine scan vs numpy/filtered search, API latencies, live Ollama `llama3`/`bge-m3`, concurrent submission throughput).
  - `run_experiment_d.py`: Experiment D — Simulated local loopback HTTP load test (10, 25, 50 concurrent synthetic users) against an isolated FastAPI/SQLite instance.
  - `run_experiment_e.py`: Experiment E — Database query reporting genuine 5-point survey responses (`feedback` table), distinguishing empty/live counts from synthetic tests.
- `load/locustfile.py`: Standard Locust load script for external execution (`locust -f research/load/locustfile.py --host http://127.0.0.1:8000`).
- `results/`: JSON outputs produced by running the scripts above.

## Reproducibility Commands (from `e:\GrievAI`)

```powershell
# Experiment A (pass --live-llm to include live Ollama llama3 evaluation)
e:\GrievAI\venv\Scripts\python.exe research/scripts/run_experiment_a.py --live-llm

# Experiment B (pass --live-llm to include live Ollama contextual evaluation)
e:\GrievAI\venv\Scripts\python.exe research/scripts/run_experiment_b.py --live-llm

# Experiment C (API, cosine vector scan vs numpy, concurrency, and --live-llm latency)
e:\GrievAI\venv\Scripts\python.exe research/scripts/run_experiment_c.py --live-llm

# Experiment D (Isolated loopback simulated load test across C=10, 25, 50 users)
e:\GrievAI\venv\Scripts\python.exe research/scripts/run_experiment_d.py

# Experiment E (Query real survey responses in configured DB)
e:\GrievAI\venv\Scripts\python.exe research/scripts/run_experiment_e.py
```

## Scope & Honest Limitations

- **Synthetic Datasets:** Experiments A and B use carefully authored synthetic English–Hinglish pairs rather than real student submissions.
- **Simulated Load vs Campus Wi-Fi:** Experiment D runs over localhost loopback against SQLite WAL; it does **not** measure multi-hop campus Wi-Fi RF congestion, NAT traversal, or external PostgreSQL pool exhaustion.
- **PostgreSQL / pgvector Index:** `psql` and Docker are absent in this environment, so Experiment C compares Python exact cosine loops against vectorized `numpy` / category-partitioned scans rather than pgvector HNSW SQL indexes.
- **User Survey (Experiment E):** Synthetic survey rows are never presented as human study results; unless real users submit ratings through `RateExperience`, `response_count` remains `0`.
