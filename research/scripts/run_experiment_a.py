"""
Experiment A — Multilingual Priority Consistency (25 EN-Hinglish pairs = 50 messages)
Evaluates:
  1. Initial rule-based priority (category=None)
  2. Category-assisted priority (category=reference_category)
  3. Live AI-assisted priority (Ollama llama3 -> score_priority MCDM)
  4. English vs Hinglish cross-lingual agreement & safety-critical recall
  5. Confusion matrices and metrics against reference labels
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
from experiments.metrics import binary_metrics, multiclass_metrics

LABELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]


def _evaluate_predictions(rows: List[Dict[str, Any]], pred_key: str) -> Dict[str, Any]:
    y_true = [r["reference_priority"] for r in rows]
    y_pred = [r[pred_key] for r in rows]
    y_true_safe = [bool(r["safety_flag"]) for r in rows]
    y_pred_safe = [p == "CRITICAL" for p in y_pred]

    by_lang: Dict[str, List[Dict[str, Any]]] = {"en": [], "hinglish": []}
    by_pair: Dict[str, Dict[str, str]] = {}
    for r in rows:
        by_lang[r["lang"]].append(r)
        by_pair.setdefault(r["pair_id"], {})[r["lang"]] = r[pred_key]

    agree_pairs = sum(1 for v in by_pair.values() if v.get("en") == v.get("hinglish"))
    total_pairs = len(by_pair)

    return {
        "overall": multiclass_metrics(y_true, y_pred, labels=LABELS),
        "english": multiclass_metrics(
            [r["reference_priority"] for r in by_lang["en"]],
            [r[pred_key] for r in by_lang["en"]],
            labels=LABELS,
        ),
        "hinglish": multiclass_metrics(
            [r["reference_priority"] for r in by_lang["hinglish"]],
            [r[pred_key] for r in by_lang["hinglish"]],
            labels=LABELS,
        ),
        "safety_detection": binary_metrics(y_true_safe, y_pred_safe),
        "en_hinglish_pair_agreement": {
            "agreeing_pairs": agree_pairs,
            "total_pairs": total_pairs,
            "agreement_rate": round(agree_pairs / total_pairs, 4) if total_pairs else None,
        },
    }


async def run_experiment_a(live_llm: bool) -> Dict[str, Any]:
    dataset_path = REPO_ROOT / "research" / "datasets" / "multilingual_priority_25_pairs.json"
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    pairs = dataset["pairs"]

    rows: List[Dict[str, Any]] = []
    client = OllamaClient() if live_llm else None
    llm_failures = 0

    for p in pairs:
        for lang in ("en", "hinglish"):
            text = p[lang]
            r_no_cat = evaluate_deterministic_mcdm(text, category_name=None)
            r_with_cat = evaluate_deterministic_mcdm(text, category_name=p["reference_category"])

            ai_prio = None
            ai_cat = None
            ai_fallback = None
            if live_llm and client is not None:
                nlu = await client.analyze_grievance(text)
                ai_fallback = bool(nlu.get("fallback"))
                ai_cat = nlu.get("category")
                if ai_fallback:
                    llm_failures += 1
                    ai_prio = evaluate_deterministic_mcdm(text).priority.value
                else:
                    sc = score_priority(
                        severity=nlu.get("severity_score"),
                        urgency=nlu.get("urgency_score"),
                        impact=nlu.get("impact_score"),
                        safety_risk=nlu.get("safety_risk_score"),
                        text=text,
                        safety_signal=bool(nlu.get("safety_signal", False)),
                    )
                    ai_prio = sc.priority.value

            rows.append({
                "pair_id": p["pair_id"],
                "lang": lang,
                "reference_category": p["reference_category"],
                "reference_priority": p["reference_priority"],
                "safety_flag": bool(p["safety_flag"]),
                "pred_rule_no_cat": r_no_cat.priority.value,
                "pred_rule_with_cat": r_with_cat.priority.value,
                "pred_ai_assisted": ai_prio,
                "ai_category": ai_cat,
                "ai_fallback": ai_fallback,
            })

    modes: Dict[str, Any] = {
        "rule_initial_no_category": _evaluate_predictions(rows, "pred_rule_no_cat"),
        "rule_category_assisted": _evaluate_predictions(rows, "pred_rule_with_cat"),
    }
    if live_llm:
        modes["ai_assisted_llama3_mcdm"] = {
            "status": "UNAVAILABLE" if llm_failures == len(rows) else "COMPLETED",
            "fallback_count": llm_failures,
            **_evaluate_predictions(rows, "pred_ai_assisted"),
        }
    else:
        modes["ai_assisted_llama3_mcdm"] = {"status": "SKIPPED (pass --live-llm to execute)"}

    return {
        "experiment": "Experiment A — Multilingual Priority Consistency",
        "dataset_version": dataset["dataset_version"],
        "pair_count": len(pairs),
        "message_count": len(rows),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "modes": modes,
        "per_message_predictions": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--live-llm", action="store_true")
    args = parser.parse_args()

    out = asyncio.run(run_experiment_a(live_llm=args.live_llm))
    out_path = REPO_ROOT / "research" / "results" / "experiment_a_results.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Saved Experiment A results to {out_path}")
    for mode_name, summary in out["modes"].items():
        if "overall" in summary:
            print(
                f"  {mode_name}: acc={summary['overall']['accuracy']:.4f}, "
                f"macro_f1={summary['overall']['macro_f1']:.4f}, "
                f"pair_agree={summary['en_hinglish_pair_agreement']['agreeing_pairs']}/"
                f"{summary['en_hinglish_pair_agreement']['total_pairs']}, "
                f"safety_recall={summary['safety_detection']['recall']}"
            )


if __name__ == "__main__":
    main()
