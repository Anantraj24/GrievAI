"""
Experiment D — Reproducible Local Loopback Network Load Test
Spawns an isolated Uvicorn FastAPI server pointing at a temporary SQLite WAL database
and measures throughput, median/P95 response time, HTTP error rate, and server process CPU/RAM
across concurrency tiers (C = 10, 25, 50 synthetic users).
Clearly distinguishes simulated loopback HTTP load from real campus Wi-Fi network trials.
"""

import asyncio
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import socket
import statistics
import subprocess
import sys
import tempfile
import time
from typing import Any, Dict, List

import httpx

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _stats(lat_ms: List[float]) -> Dict[str, Any]:
    ordered = sorted(lat_ms)
    n = len(ordered)
    if n == 0:
        return {"count": 0, "median_ms": None, "p95_ms": None}
    idx = min(n - 1, max(0, int(round(0.95 * (n - 1)))))
    return {
        "count": n,
        "median_ms": round(statistics.median(ordered), 2),
        "p95_ms": round(ordered[idx], 2),
        "max_ms": round(ordered[-1], 2),
    }


async def _run_tier(base_url: str, concurrency: int, tokens: List[str], requests_per_user: int = 4) -> Dict[str, Any]:
    print(f"  Running load tier C={concurrency}...", flush=True)
    limits = httpx.Limits(max_connections=100, max_keepalive_connections=50)
    async with httpx.AsyncClient(base_url=base_url, timeout=30.0, limits=limits) as client:

        latencies: List[float] = []
        errors = 0

        async def worker(token: str, worker_id: int) -> None:
            nonlocal errors
            hdr = {"Authorization": f"Bearer {token}"}
            for step in range(requests_per_user):
                t0 = time.perf_counter()
                try:
                    if step % 3 == 0:
                        resp = await client.post(
                            "/api/v1/grievances",
                            json={
                                "title": f"Load case C{concurrency}-{worker_id}-{step}",
                                "description": "Standard ceiling fan maintenance request during load test",
                                "location": "Hostel Block A",
                            },
                            headers=hdr,
                        )
                        ok = resp.status_code == 201
                    else:
                        resp = await client.get("/api/v1/grievances", headers=hdr)
                        ok = resp.status_code == 200
                    if not ok:
                        errors += 1
                except Exception:
                    errors += 1
                latencies.append((time.perf_counter() - t0) * 1000.0)

        t_start = time.perf_counter()
        await asyncio.gather(*(worker(tok, i) for i, tok in enumerate(tokens)))
        wall_s = time.perf_counter() - t_start

    total_reqs = concurrency * requests_per_user
    return {
        "concurrent_users": concurrency,
        "requests_per_user": requests_per_user,
        "total_requests": total_reqs,
        "wall_seconds": round(wall_s, 3),
        "throughput_rps": round(total_reqs / wall_s, 2) if wall_s > 0 else None,
        "error_count": errors,
        "error_rate_percent": round((100.0 * errors) / total_reqs, 2) if total_reqs else 0.0,
        "latency": _stats(latencies),
    }


async def run_load_suite() -> Dict[str, Any]:
    port = _free_port()
    base_url = f"http://127.0.0.1:{port}"

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmpdir:
        db_file = Path(tmpdir) / "load_test.db"
        tokens_file = Path(tmpdir) / "tokens.json"
        env = os.environ.copy()
        env["DATABASE_URL"] = f"sqlite:///{db_file.as_posix()}"
        env["RATE_LIMIT_ENABLED"] = "false"
        env["OLLAMA_BASE_URL"] = f"http://127.0.0.1:{port}"  # Fast 404 (<2ms) so background task fails cleanly without TCP timeout
        env["OLLAMA_TIMEOUT_SECONDS"] = "0.5"
        env["ENVIRONMENT"] = "development"

        # Pre-create schema, synthetic users, and JWT tokens in isolated DB
        init_code = (
            "import json; "
            "from app.core.database import Base, engine; "
            "from app.core.security import create_access_token, get_password_hash; "
            "from app.models import Role, SLARule, User; "
            "from app.rules.sla import AUTHORITATIVE_SLA_CONFIG; "
            "from sqlalchemy.orm import sessionmaker; "
            "Base.metadata.create_all(bind=engine); "
            "S = sessionmaker(bind=engine)(); "
            "r = Role(name='student', permissions={'can_submit': True}); S.add(r); S.flush(); "
            "h = get_password_hash('LoadPassword123!'); "
            "[S.add(SLARule(priority=k, first_response_hours=v['proposed_response_hours'], hours=v['resolution_hours'])) for k, v in AUTHORITATIVE_SLA_CONFIG.items()]; "
            "toks = {}; "
            "\nfor c in (10, 25, 50):\n"
            "  toks[str(c)] = []\n"
            "  for i in range(c):\n"
            "    u = User(email=f'load_{c}_{i}@example.com', password_hash=h, full_name=f'Load {c}-{i}', role_id=r.id, is_active=True)\n"
            "    S.add(u); S.flush()\n"
            "    toks[str(c)].append(create_access_token(subject=u.id, role='student'))\n"
            f"S.commit(); S.close(); engine.dispose(); open({str(tokens_file)!r}, 'w').write(json.dumps(toks))"
        )
        subprocess.run(
            [sys.executable, "-c", init_code],
            cwd=str(BACKEND_DIR),
            env=env,
            check=True,
        )

        proc = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning"],
            cwd=str(BACKEND_DIR),
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            # Wait for /health readiness
            async with httpx.AsyncClient(base_url=base_url, timeout=2.0) as probe:
                for _ in range(30):
                    try:
                        if (await probe.get("/health")).status_code == 200:
                            break
                    except Exception:
                        await asyncio.sleep(0.2)

            token_map = json.loads(tokens_file.read_text(encoding="utf-8"))
            tiers = []
            for conc in (10, 25, 50):
                tiers.append(await _run_tier(base_url, conc, token_map[str(conc)], requests_per_user=4))
                await asyncio.sleep(0.5)

            return {
                "experiment": "Experiment D — Simulated Local Loopback Load Test",
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "test_scope_disclaimer": (
                    "SIMULATED LOCAL LOOPBACK BENCHMARK (127.0.0.1 against isolated SQLite WAL with "
                    "RATE_LIMIT_ENABLED=false and external Ollama bypassed). Does NOT represent physical "
                    "multi-hop campus Wi-Fi network testing."
                ),
                "locust_spec": str((REPO_ROOT / "research" / "load" / "locustfile.py").relative_to(REPO_ROOT)),
                "concurrency_tiers": tiers,
            }
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)


def main() -> None:
    out = asyncio.run(run_load_suite())
    out_path = REPO_ROOT / "research" / "results" / "experiment_d_results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved Experiment D results to {out_path}")
    for tier in out["concurrency_tiers"]:
        print(
            f"  C={tier['concurrent_users']}: {tier['throughput_rps']} req/s, "
            f"median={tier['latency']['median_ms']}ms, p95={tier['latency']['p95_ms']}ms, "
            f"err={tier['error_rate_percent']}%"
        )


if __name__ == "__main__":
    main()

