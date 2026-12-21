"""
Experiment C — Performance Benchmarking
Benchmarks in isolated environments (never touching production/offline DB):
  1. Full Python cosine vector scan vs vectorized NumPy / pre-filtered scan (N=500, 2000, dim=1024)
  2. API response latencies (/health, POST /grievances, GET /grievances, GET /analytics/dashboard, GET /admin/audit-logs/verify)
  3. Live Ollama inference latencies (llama3 triage + bge-m3 1024-dim embedding, warm-up excluded)
  4. Concurrent submission throughput across worker threads on SQLite WAL
"""

import argparse
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import platform
import statistics
import sys
import tempfile
import time
from typing import Any, Dict, List

import numpy as np
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))

from app.ai.ai_service import OllamaClient
from app.ai.embeddings import cosine_similarity
from app.core.database import Base, get_db
from app.core.rate_limit import rate_limiter
from app.core.security import get_password_hash
from app.main import app
from app.models import Department, Role, SLARule, User
from app.rules.sla import AUTHORITATIVE_SLA_CONFIG


def _stats(samples_ms: List[float]) -> Dict[str, Any]:
    ordered = sorted(samples_ms)
    n = len(ordered)
    if n == 0:
        return {"count": 0, "median_ms": None, "p95_ms": None}
    p95_idx = min(n - 1, max(0, int(round(0.95 * (n - 1)))))
    return {
        "count": n,
        "min_ms": round(ordered[0], 3),
        "median_ms": round(statistics.median(ordered), 3),
        "p95_ms": round(ordered[p95_idx], 3),
        "max_ms": round(ordered[-1], 3),
    }


def _bench_vector_search(n_vectors: int, dim: int = 1024, trials: int = 10) -> Dict[str, Any]:
    rng = np.random.default_rng(42)
    mat = rng.normal(size=(n_vectors, dim)).astype(np.float32)
    norms = np.linalg.norm(mat, axis=1, keepdims=True)
    mat = mat / norms
    py_vecs = mat.tolist()
    query_np = mat[0]
    query_py = py_vecs[0]

    # Pre-filtered partition (1/5 subset simulating category/department pre-filter)
    part_mat = mat[: max(1, n_vectors // 5)]

    full_py_ms = []
    vec_np_ms = []
    prefilt_np_ms = []

    # Warm-up
    _ = cosine_similarity(query_py, py_vecs[0])
    _ = mat @ query_np

    for _ in range(trials):
        t0 = time.perf_counter()
        _ = [cosine_similarity(query_py, v) for v in py_vecs]
        full_py_ms.append((time.perf_counter() - t0) * 1000.0)

        t0 = time.perf_counter()
        _ = mat @ query_np
        vec_np_ms.append((time.perf_counter() - t0) * 1000.0)

        t0 = time.perf_counter()
        _ = part_mat @ query_np
        prefilt_np_ms.append((time.perf_counter() - t0) * 1000.0)

    return {
        "dataset_size": n_vectors,
        "dim": dim,
        "note": "SQLite Python cosine scan vs NumPy BLAS & 20% category-partitioned index approximation (PostgreSQL pgvector HNSW unavailable locally).",
        "full_python_cosine_scan": _stats(full_py_ms),
        "indexed_numpy_full": _stats(vec_np_ms),
        "partitioned_indexed_scan": _stats(prefilt_np_ms),
    }


def _bench_api_and_concurrency() -> Dict[str, Any]:
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "bench_exp_c.db"
        engine = create_engine(
            f"sqlite:///{db_path.as_posix()}",
            connect_args={"check_same_thread": False, "timeout": 30},
        )
        # WAL pragma for realistic concurrent submission test
        with engine.connect() as conn:
            conn.exec_driver_sql("PRAGMA journal_mode=WAL")
            conn.exec_driver_sql("PRAGMA busy_timeout=30000")
        Base.metadata.create_all(bind=engine)
        SessionIso = sessionmaker(autocommit=False, autoflush=False, bind=engine)

        with SessionIso() as db:
            r_stu = Role(name="student", permissions={"can_submit": True})
            r_adm = Role(name="admin", permissions={"is_superadmin": True})
            dept = Department(name="Estate & Campus Facilities", description="Estate", is_active=True)
            db.add_all([r_stu, r_adm, dept])
            db.flush()
            for lvl, cfg in AUTHORITATIVE_SLA_CONFIG.items():
                db.add(SLARule(priority=lvl, first_response_hours=cfg["proposed_response_hours"], hours=cfg["resolution_hours"]))
            db.add(User(email="bench_s@example.com", password_hash=get_password_hash("password123"), full_name="Bench Student", role_id=r_stu.id, is_active=True))
            db.add(User(email="bench_a@example.com", password_hash=get_password_hash("password123"), full_name="Bench Admin", role_id=r_adm.id, is_active=True))
            db.commit()

        def override_get_db():
            s = SessionIso()
            try:
                yield s
            finally:
                s.close()

        prev_override = app.dependency_overrides.get(get_db)
        prev_rl = rate_limiter._enabled if hasattr(rate_limiter, "_enabled") else True
        app.dependency_overrides[get_db] = override_get_db
        from app.api import grievances as grievances_api
        orig_bg = grievances_api.process_grievance_ai_sync
        grievances_api.process_grievance_ai_sync = lambda _gid: None  # Isolate API + DB latency from async Ollama

        try:
            with TestClient(app) as client:
                s_tok = client.post("/api/v1/auth/login", json={"email": "bench_s@example.com", "password": "password123"}).json()["access_token"]
                a_tok = client.post("/api/v1/auth/login", json={"email": "bench_a@example.com", "password": "password123"}).json()["access_token"]
                s_hdr = {"Authorization": f"Bearer {s_tok}"}
                a_hdr = {"Authorization": f"Bearer {a_tok}"}

                # Warm-up 1 call per route
                client.get("/api/v1/health")
                client.get("/api/v1/grievances", headers=s_hdr)
                client.get("/api/v1/analytics/dashboard", headers=a_hdr)
                client.get("/api/v1/admin/audit-logs/verify", headers=a_hdr)

                timings: Dict[str, List[float]] = {
                    "get_health": [],
                    "post_grievance": [],
                    "get_grievances": [],
                    "get_analytics": [],
                    "get_audit_verify": [],
                }
                for i in range(15):
                    t0 = time.perf_counter()
                    assert client.get("/api/v1/health").status_code == 200
                    timings["get_health"].append((time.perf_counter() - t0) * 1000.0)

                    t0 = time.perf_counter()
                    res = client.post("/api/v1/grievances", json={"title": f"Bench {i}", "description": "Water outage in Hostel Block A"}, headers=s_hdr)
                    assert res.status_code == 201
                    timings["post_grievance"].append((time.perf_counter() - t0) * 1000.0)

                    t0 = time.perf_counter()
                    assert client.get("/api/v1/grievances", headers=s_hdr).status_code == 200
                    timings["get_grievances"].append((time.perf_counter() - t0) * 1000.0)

                    t0 = time.perf_counter()
                    assert client.get("/api/v1/analytics/dashboard", headers=a_hdr).status_code == 200
                    timings["get_analytics"].append((time.perf_counter() - t0) * 1000.0)

                    t0 = time.perf_counter()
                    assert client.get("/api/v1/admin/audit-logs/verify", headers=a_hdr).status_code == 200
                    timings["get_audit_verify"].append((time.perf_counter() - t0) * 1000.0)

                # Concurrent submission throughput (24 requests across 6 threads)
                rate_limiter.reset()
                def submit_one(idx: int) -> float:
                    t_start = time.perf_counter()
                    resp = client.post(
                        "/api/v1/grievances",
                        json={"title": f"Concurrent {idx}", "description": "Ceiling fan squeaking in Room 101"},
                        headers=s_hdr,
                    )
                    assert resp.status_code == 201
                    return (time.perf_counter() - t_start) * 1000.0

                t_batch_0 = time.perf_counter()
                with ThreadPoolExecutor(max_workers=6) as pool:
                    conc_latencies = list(pool.map(submit_one, range(24)))
                total_wall_s = time.perf_counter() - t_batch_0

                return {
                    "api_latencies": {k: _stats(v) for k, v in timings.items()},
                    "concurrent_submissions": {
                        "requests": 24,
                        "workers": 6,
                        "total_wall_seconds": round(total_wall_s, 3),
                        "throughput_rps": round(24 / total_wall_s, 2),
                        "latency": _stats(conc_latencies),
                    },
                }
        finally:
            grievances_api.process_grievance_ai_sync = orig_bg
            if prev_override is not None:
                app.dependency_overrides[get_db] = prev_override
            else:
                app.dependency_overrides.pop(get_db, None)
            engine.dispose()


async def _bench_ollama() -> Dict[str, Any]:
    client = OllamaClient()
    samples = [
        "No water supply in Hostel Block A since morning.",
        "Hostel Block A mein subah se paani nahi aa raha.",
        "Senior chhatra ragging aur dhamki de rahe hain.",
        "Ceiling fan broken in Room 204.",
        "Minor paint peel near notice board.",
    ]
    # 1 warm-up call to load weights into VRAM/RAM
    t_warm0 = time.perf_counter()
    warm_nlu = await client.analyze_grievance(samples[0])
    warm_emb = await client.generate_embedding(samples[0])
    warm_ms = (time.perf_counter() - t_warm0) * 1000.0

    if warm_nlu.get("fallback") or warm_emb is None:
        return {"status": "UNAVAILABLE", "cold_probe_ms": round(warm_ms, 2)}

    nlu_ms: List[float] = []
    emb_ms: List[float] = []
    for txt in samples:
        t0 = time.perf_counter()
        res = await client.analyze_grievance(txt)
        nlu_ms.append((time.perf_counter() - t0) * 1000.0)
        assert not res.get("fallback")

        t0 = time.perf_counter()
        vec = await client.generate_embedding(txt)
        emb_ms.append((time.perf_counter() - t0) * 1000.0)
        assert vec is not None and len(vec) == 1024

    return {
        "status": "COMPLETED",
        "llm_model": client.model,
        "embed_model": client.embed_model,
        "warmup_cold_combined_ms": round(warm_ms, 2),
        "warm_llm_triage_latency": _stats(nlu_ms),
        "warm_bge_m3_embedding_latency": _stats(emb_ms),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--live-llm", action="store_true")
    args = parser.parse_args()

    out = {
        "experiment": "Experiment C — Computational Performance Benchmarks",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "environment": {
            "os": platform.platform(),
            "python": platform.python_version(),
            "processor": platform.processor(),
            "cpu_count": os.cpu_count(),
            "database": "Isolated SQLite WAL (pgvector unavailable locally)",
        },
        "vector_search_benchmarks": [
            _bench_vector_search(500, dim=1024, trials=10),
            _bench_vector_search(2000, dim=1024, trials=8),
        ],
        "api_and_concurrency": _bench_api_and_concurrency(),
        "ai_inference_latency": (
            asyncio.run(_bench_ollama())
            if args.live_llm
            else {"status": "SKIPPED (pass --live-llm to execute)"}
        ),
    }

    out_path = REPO_ROOT / "research" / "results" / "experiment_c_results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved Experiment C results to {out_path}")


if __name__ == "__main__":
    main()

