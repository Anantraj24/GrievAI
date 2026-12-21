# GrievAI Presentation & Script Corrections Guide

Use this sheet to update your Semester V slides and speaking notes so every technical and experimental statement matches the verified repository code.

| Slide / Claim Area | Old PPT Claim (Risky / Outdated) | Corrected Statement Supported by Code & Evidence |
|---|---|---|
| **Low-Priority SLA Deadline** | `Low: 120 hours` (previously mismatched `96h` in code / `48–72h` in UI) | **Now fixed and aligned!** Keep **`12h` (Critical), `24h` (High), `48h` (Medium), `120h` (Low)** resolution deadlines, and optionally present the **proposed first-response targets (`2h / 6h / 12h / 24h`)**. |
| **Priority Scoring (MCDM)** | Mentioning $P = 0.30S + 0.25U + 0.20I + 0.25R$ as theory | State: *"MCDM formula runs at both initial intake (`evaluate_deterministic_mcdm`), AI offline fallback, and post-submission Ollama triage (`score_priority`), with mandatory $R^* \ge 0.90$ safety override."* |
| **Live Triage Preview** | "Real-time AI analyzes while student types" | State: *"As the student types, the form shows a debounced **preliminary rule-based MCDM suggestion**, plus an optional **Live Ollama (`llama3`) Preview** button; full LLM + BGE-M3 embedding runs asynchronously after submit."* |
| **Audit-Log Security** | "Tamper-proof audit logging" | State: *"**Tamper-evident** audit logging using monotonic `chain_seq`, SHA-256 hash chaining, and `AUDIT_HMAC_KEY` HMAC-SHA256 verification (`/admin/audit-logs/verify`). Limitation: detects DB tampering/deletion/reordering unless host root keys + DB tail are compromised simultaneously."* |
| **Admin Analytics** | "Shows daily intake and avg time by dept" (previously missing) | **Now implemented!** Show live DB-queried **daily submitted vs resolved trends**, **per-department average resolution hours**, pending/overdue counts, resolution rate, and clusters. |
| **PostgreSQL + pgvector** | "Deployed and tested on pgvector" | State: *"SQLAlchemy dialect abstraction, `vector` extension, and HNSW cosine index migration (`20261222_04`) are implemented; **local Windows verification runs on SQLite WAL** (`TEST_POSTGRES_URL` unavailable locally)."* |
| **Experiment A (50 msgs / 25 pairs)** | "`16/25` matching pairs & `9` lower-priority Hinglish" | Present actual verified results: *"On 25 EN–Hinglish pairs (50 messages), rule-based MCDM achieved **`96%` accuracy and `25/25` EN–Hinglish agreement with `100%` safety recall**; uncalibrated `llama3` numeric scores achieved `40%` priority accuracy (`100%` safety recall), proving the value of deterministic MCDM floors."* |
| **Experiment B (5 water pairs)** | "`2/5` without category -> `5/5` with Hostel category" | Present actual verified results: *"Evaluated 5 EN–Hinglish water severity pairs (`MEDIUM` tap leak to `CRITICAL` electrical burst): deterministic pipeline achieved **`9/10` accuracy**, distinguishing Hinglish leaking taps (`MEDIUM`) from outages (`HIGH`) and elevating electrical-water bursts to `CRITICAL` across all modes."* |
| **Network Load Testing** | "Tested on campus Wi-Fi network" | State honestly: *"Executed **simulated localhost loopback load tests** (`C=10, 25, 50` users; `29.97 req/s` with `0%` errors at `C=10`; SQLite writer contention observed at `C >= 25`). Campus Wi-Fi testing remains future work."* |
| **User Satisfaction Survey** | Citing `4.75 / 5.0` or fabricated student ratings | State honestly: *"5-point multi-dimension survey UI (`Ease of Use`, `Accessibility`, `Perceived Response Time`, `Overall Satisfaction`) and real DB aggregation are implemented; **no human survey responses (`0`) have been collected yet**."* |

---

## Tough Panel Questions — Prepared Honest Answers

1. **Q: Why did raw `llama3` score lower than your deterministic rules in Experiment A?**
   *A: Small 8B open-weights LLMs are strong at semantic summarization, language identification, and safety flagging (`100%` safety recall in Exp A), but poorly calibrated on arbitrary `[0, 10]` numeric scales—often under-scoring high urgency utility outages as `4` or `5`. That empirical result validates GrievAI's hybrid architecture: Llama 3 extracts structured signals while deterministic MCDM floors protect essential services and safety hazards.*
2. **Q: Why did your simulated load test drop at 25–50 concurrent users?**
   *A: Our benchmark ran locally against single-file SQLite WAL and a single Uvicorn process (`locustfile.py` + `run_experiment_d.py`). While `C=10` sustained `~30 req/s` with `0%` errors, SQLite allows only one active writer at a time, causing lock waits at `C=25+`. That is why GrievAI abstracts SQLAlchemy toward PostgreSQL + pgvector for production concurrency.*
3. **Q: Can an admin with DB write access bypass your audit chain?**
   *A: Our chain is tamper-evident, not hardware-immutable: if someone edits, reorders, or deletes historical rows in SQLite/Postgres—or even recalculates SHA-256 hashes without `AUDIT_HMAC_KEY`—`/admin/audit-logs/verify` flags the exact broken sequence or HMAC mismatch. Only an attacker holding both DB write access and the host secret key `AUDIT_HMAC_KEY` could rewrite the chain tail without an external witness.*
