"""
Experiment E — User Satisfaction Survey Reporting (Non-Fabricated)
Queries the live application database's `feedback` table to compute real 5-point survey
aggregates (ease_of_use, accessibility_rating, response_time_rating, overall_satisfaction).
Never synthesizes or presents simulated responses as real user data.
"""

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
from typing import Any, Dict, List, Optional

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import SessionLocal
from app.models import Feedback


def _mean_or_none(vals: List[int]) -> Optional[float]:
    return round(sum(vals) / len(vals), 2) if vals else None


def collect_real_survey_summary() -> Dict[str, Any]:
    db = SessionLocal()
    try:
        rows = db.query(Feedback).all()
        overall = [int(r.satisfaction_rating) for r in rows if r.satisfaction_rating is not None]
        ease = [int(r.ease_of_use) for r in rows if getattr(r, "ease_of_use", None) is not None]
        access = [int(r.accessibility_rating) for r in rows if getattr(r, "accessibility_rating", None) is not None]
        resp_t = [int(r.response_time_rating) for r in rows if getattr(r, "response_time_rating", None) is not None]

        return {
            "experiment": "Experiment E — User Satisfaction Survey Summary",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "data_source": "Live database table `feedback` (unsimulated)",
            "response_count": len(rows),
            "dimensions_5_point_scale": {
                "ease_of_use_mean": _mean_or_none(ease),
                "accessibility_mean": _mean_or_none(access),
                "perceived_response_time_mean": _mean_or_none(resp_t),
                "overall_satisfaction_mean": _mean_or_none(overall),
            },
            "status": "COLLECTED" if len(rows) > 0 else "NO_HUMAN_RESPONSES_COLLECTED_YET",
            "note": (
                "Zero human participant survey responses exist in the local database; "
                "all averages are null until students submit real evaluations via /student/rate/:id."
                if len(rows) == 0
                else "Computed directly from stored user Feedback records."
            ),
        }
    finally:
        db.close()


def main() -> None:
    out = collect_real_survey_summary()
    out_path = REPO_ROOT / "research" / "results" / "experiment_e_results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved Experiment E results to {out_path}")
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()

