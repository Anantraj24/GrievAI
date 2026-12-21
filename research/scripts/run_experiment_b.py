"""
Experiment B — Category-Based Priority Evaluation (5 EN-Hinglish water pairs = 10 messages)
Compares priority classification under:
  1. Without category input
  2. With "Hostel & Residence" category input
  3. With live Ollama llama3 contextual interpretation + score_priority()
Verifies whether leaking tap (MEDIUM) vs complete water outage (HIGH) vs electrical burst (CRITICAL)
are cleanly distinguished.
"""

import argparse
import asyncio
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
from typing import Any, Dict, List

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))

from app.ai.ai_service import OllamaClient
from app.rules.priority import evaluate_deterministic_mcdm, score_priority


async def run_experiment_b(live_llm: bool) -> Dict[str, Any]:
    dataset_path = REPO_ROOT / "research" / "datasets" / "water_priority_5_pairs.json"
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    pairs = dataset["pairs"]
    client = OllamaClient() if live_llm else None

    records: List[Dict[str, Any]] = []
    for p in pairs:
        for lang in ("en", "hinglish"):
            text = p[lang]
            no_cat = evaluate_deterministic_mcdm(text, category_name=None)
            with_hostel = evaluate_deterministic_mcdm(text, category_name="Hostel & Residence")

            ai_res: Dict[str, Any] = {"status": "SKIPPED"}
            if live_llm and client is not None:
                nlu = await client.analyze_grievance(text)
                if nlu.get("fallback"):
                    det = evaluate_deterministic_mcdm(text, category_name="Hostel & Residence")
                    ai_res = {
                        "status": "FALLBACK",
                        "priority": det.priority.value,
                        "p_prime": float(det.p_prime),
                        "predicted_category": "Other",
                    }
                else:
                    sc = score_priority(
                        severity=nlu.get("severity_score"),
                        urgency=nlu.get("urgency_score"),
                        impact=nlu.get("impact_score"),
                        safety_risk=nlu.get("safety_risk_score"),
                        text=text,
                        safety_signal=bool(nlu.get("safety_signal", False)),
                    )
                    ai_res = {
                        "status": "COMPLETED",
                        "priority": sc.priority.value,
                        "p_prime": float(sc.p_prime),
                        "predicted_category": nlu.get("category"),
                    }

            records.append({
                "pair_id": p["pair_id"],
                "severity_tier": p["severity_tier"],
                "lang": lang,
                "reference_priority": p["reference_priority"],
                "without_category": {"priority": no_cat.priority.value, "p_prime": float(no_cat.p_prime)},
                "with_hostel_category": {"priority": with_hostel.priority.value, "p_prime": float(with_hostel.p_prime)},
                "ai_contextual": ai_res,
            })

    # Summary checks
    def _matches(mode_key: str) -> int:
        return sum(
            1 for r in records
            if r[mode_key].get("priority") == r["reference_priority"]
        )

    tap_vs_outage = {}
    for lang in ("en", "hinglish"):
        tap = next(r for r in records if r["pair_id"] == "WP-01" and r["lang"] == lang)
        outage = next(r for r in records if r["pair_id"] == "WP-03" and r["lang"] == lang)
        tap_vs_outage[lang] = {
            "tap_hostel": tap["with_hostel_category"]["priority"],
            "outage_hostel": outage["with_hostel_category"]["priority"],
            "distinguished": tap["with_hostel_category"]["priority"] != outage["with_hostel_category"]["priority"],
        }

    return {
        "experiment": "Experiment B — Category-Based Water Priority Evaluation",
        "dataset_version": dataset["dataset_version"],
        "pair_count": len(pairs),
        "message_count": len(records),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "accuracy_counts_out_of_10": {
            "without_category": _matches("without_category"),
            "with_hostel_category": _matches("with_hostel_category"),
            "ai_contextual": _matches("ai_contextual") if live_llm else None,
        },
        "leaking_tap_vs_outage_check": tap_vs_outage,
        "records": records,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--live-llm", action="store_true")
    args = parser.parse_args()

    out = asyncio.run(run_experiment_b(live_llm=args.live_llm))
    out_path = REPO_ROOT / "research" / "results" / "experiment_b_results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved Experiment B results to {out_path}")
    print("  Accuracy /10:", out["accuracy_counts_out_of_10"])
    print("  Tap vs Outage:", out["leaking_tap_vs_outage_check"])


if __name__ == "__main__":
    main()

