import argparse
import asyncio
from datetime import datetime, timedelta, timezone
import logging
import time
from typing import Any, Callable, Dict, Tuple

from app.core.database import SessionLocal
from app.models import WorkerRun
from app.services.institutional_service import discover_recurring_issues

logger = logging.getLogger(__name__)


def _acquire_worker_lock(db, job_name: str, stale_minutes: int = 10) -> Tuple[bool, WorkerRun | None]:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=stale_minutes)
    active = (
        db.query(WorkerRun)
        .filter(
            WorkerRun.job_name == job_name,
            WorkerRun.status == "RUNNING",
            WorkerRun.started_at >= cutoff,
        )
        .first()
    )
    if active is not None:
        return False, None

    run = WorkerRun(
        job_name=job_name,
        status="RUNNING",
        started_at=datetime.now(timezone.utc),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return True, run


async def run_worker_cycle(
    db_factory: Callable = SessionLocal,
    jobs: Tuple[str, ...] = ("clustering",),
    *,
    now: datetime | None = None,
) -> Dict[str, Any]:
    """
    Execute one scheduled worker cycle with DB-backed locking and durable WorkerRun records.
    """
    results: Dict[str, Any] = {}
    for job_name in jobs:
        db = db_factory()
        try:
            acquired, run = _acquire_worker_lock(db, job_name)
            if not acquired or run is None:
                results[job_name] = {"status": "SKIPPED_LOCKED"}
                continue

            try:
                if job_name == "clustering":
                    summary = await discover_recurring_issues(db, window_end=now)
                elif job_name == "sla_scan":
                    from app.services.sla_service import scan_sla_deadlines
                    summary = scan_sla_deadlines(db, now=now)
                else:
                    summary = {"note": f"Unknown job {job_name}"}

                run.status = "SUCCESS"
                run.finished_at = datetime.now(timezone.utc)
                run.summary_json = summary
                db.commit()
                results[job_name] = {"status": "SUCCESS", "summary": summary}
            except Exception as exc:
                db.rollback()
                run.status = "FAILED"
                run.finished_at = datetime.now(timezone.utc)
                run.error_message = str(exc)[:500]
                db.commit()
                logger.error(f"Worker job '{job_name}' failed: {exc}")
                results[job_name] = {"status": "FAILED", "error": str(exc)}
        finally:
            db.close()
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description="GrievAI background worker (clustering & SLA scans)")
    parser.add_argument("--once", action="store_true", help="Run a single cycle and exit")
    parser.add_argument("--interval-minutes", type=float, default=15.0, help="Polling interval in minutes (default 15)")
    parser.add_argument("--jobs", default="clustering,sla_scan", help="Comma-separated jobs to run")
    args = parser.parse_args()

    jobs = tuple(j.strip() for j in args.jobs.split(",") if j.strip())
    if args.once:
        asyncio.run(run_worker_cycle(jobs=jobs))
        return

    interval_sec = max(5.0, args.interval_minutes * 60.0)
    while True:
        asyncio.run(run_worker_cycle(jobs=jobs))
        time.sleep(interval_sec)


if __name__ == "__main__":
    main()
