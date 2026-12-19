from itertools import combinations
from typing import Any, Dict, List, Optional, Sequence


def _safe_div(num: float, den: float) -> Optional[float]:
    if den == 0:
        return None
    return num / den


def binary_metrics(y_true: Sequence[bool], y_pred: Sequence[bool]) -> Dict[str, Any]:
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have equal length.")
    tp = sum(1 for t, p in zip(y_true, y_pred) if t and p)
    tn = sum(1 for t, p in zip(y_true, y_pred) if not t and not p)
    fp = sum(1 for t, p in zip(y_true, y_pred) if not t and p)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t and not p)

    total = tp + tn + fp + fn
    return {
        "tp": tp,
        "tn": tn,
        "fp": fp,
        "fn": fn,
        "support_pos": tp + fn,
        "support_neg": tn + fp,
        "accuracy": _safe_div(tp + tn, total),
        "precision": _safe_div(tp, tp + fp),
        "recall": _safe_div(tp, tp + fn),
        "f1": _safe_div(2 * tp, 2 * tp + fp + fn),
        "fpr": _safe_div(fp, fp + tn),
        "fnr": _safe_div(fn, fn + tp),
    }


def multiclass_metrics(
    y_true: Sequence[str],
    y_pred: Sequence[str],
    labels: Optional[Sequence[str]] = None,
) -> Dict[str, Any]:
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have equal length.")
    all_labels = list(labels) if labels is not None else sorted(set(y_true) | set(y_pred))
    per_class: Dict[str, Dict[str, Any]] = {}
    f1_values: List[float] = []

    for lbl in all_labels:
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == lbl and p == lbl)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != lbl and p == lbl)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == lbl and p != lbl)
        support = tp + fn
        prec = _safe_div(tp, tp + fp)
        rec = _safe_div(tp, tp + fn)
        f1 = _safe_div(2 * tp, 2 * tp + fp + fn)
        per_class[lbl] = {
            "support": support,
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "precision": prec,
            "recall": rec,
            "f1": f1,
        }
        # Zero-support convention: include classes with support > 0 in macro-F1 (0.0 if F1 undefined)
        if support > 0:
            f1_values.append(f1 if f1 is not None else 0.0)

    confusion = {
        t_lbl: {
            p_lbl: sum(1 for t, p in zip(y_true, y_pred) if t == t_lbl and p == p_lbl)
            for p_lbl in all_labels
        }
        for t_lbl in all_labels
    }

    total = len(y_true)
    correct = sum(1 for t, p in zip(y_true, y_pred) if t == p)
    return {
        "total": total,
        "correct": correct,
        "accuracy": _safe_div(correct, total),
        "macro_f1": _safe_div(sum(f1_values), len(f1_values)) if f1_values else None,
        "macro_f1_classes_count": len(f1_values),
        "per_class": per_class,
        "confusion_matrix": confusion,
    }


def routing_metrics(records: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Evaluate routing outcomes by automatic, reviewed, unresolved, and incorrect cases.
    Each record: {expected_department, predicted_department, mode: 'AUTOMATIC'|'REVIEW'|'UNRESOLVED'}
    """
    total = len(records)
    if total == 0:
        return {
            "eligible": 0,
            "routing_accuracy_percent": None,
            "automated_coverage_percent": None,
            "human_review_rate_percent": None,
            "automatic_count": 0,
            "reviewed_count": 0,
            "unresolved_count": 0,
            "incorrect_count": 0,
        }

    automatic = [r for r in records if r.get("mode") == "AUTOMATIC"]
    reviewed = [r for r in records if r.get("mode") == "REVIEW"]
    unresolved = [r for r in records if r.get("mode") == "UNRESOLVED"]
    correct = sum(
        1
        for r in records
        if r.get("predicted_department") is not None
        and r.get("predicted_department") == r.get("expected_department")
    )
    incorrect = sum(
        1
        for r in records
        if r.get("predicted_department") is not None
        and r.get("predicted_department") != r.get("expected_department")
    )
    return {
        "eligible": total,
        "routing_accuracy_percent": round((100.0 * correct) / total, 2),
        "automated_coverage_percent": round((100.0 * len(automatic)) / total, 2),
        "human_review_rate_percent": round((100.0 * len(reviewed)) / total, 2),
        "automatic_count": len(automatic),
        "reviewed_count": len(reviewed),
        "unresolved_count": len(unresolved),
        "incorrect_count": incorrect,
    }


def pairwise_clustering_metrics(true_groups: Sequence[str], pred_labels: Sequence[int]) -> Dict[str, Any]:
    """
    Pairwise precision, recall, and F1 for clustering.
    Noise points (label == -1) are singletons and NEVER form a shared cluster.
    """
    if len(true_groups) != len(pred_labels):
        raise ValueError("true_groups and pred_labels must have equal length.")
    n = len(true_groups)
    if n < 2:
        return {"tp": 0, "fp": 0, "fn": 0, "tn": 0, "precision": None, "recall": None, "f1": None}

    tp = fp = fn = tn = 0
    for i, j in combinations(range(n), 2):
        same_true = true_groups[i] == true_groups[j]
        # Noise (-1) never clusters with any other point
        same_pred = (pred_labels[i] != -1) and (pred_labels[j] != -1) and (pred_labels[i] == pred_labels[j])
        if same_true and same_pred:
            tp += 1
        elif not same_true and same_pred:
            fp += 1
        elif same_true and not same_pred:
            fn += 1
        else:
            tn += 1

    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "precision": _safe_div(tp, tp + fp),
        "recall": _safe_div(tp, tp + fn),
        "f1": _safe_div(2 * tp, 2 * tp + fp + fn),
    }
