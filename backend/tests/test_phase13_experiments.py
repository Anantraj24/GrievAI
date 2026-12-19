from pathlib import Path
import pytest

from experiments.metrics import binary_metrics, multiclass_metrics, pairwise_clustering_metrics
from experiments.run_all_experiments import score_saved_predictions


def test_binary_metrics_known_example():
    # TP=3, FP=1, FN=2, TN=4 -> acc=0.70, prec=0.75, rec=0.60, f1=0.6667
    y_true = [True, True, True, True, True, False, False, False, False, False]
    y_pred = [True, True, True, False, False, True, False, False, False, False]
    m = binary_metrics(y_true, y_pred)
    assert m["tp"] == 3
    assert m["fp"] == 1
    assert m["fn"] == 2
    assert m["tn"] == 4
    assert m["accuracy"] == pytest.approx(0.70)
    assert m["precision"] == pytest.approx(0.75)
    assert m["recall"] == pytest.approx(0.60)
    assert m["f1"] == pytest.approx(2 * 3 / (2 * 3 + 1 + 2))

    # Deliberately wrong prediction lowers accuracy
    y_wrong = [False] * 10
    m_wrong = binary_metrics(y_true, y_wrong)
    assert m_wrong["accuracy"] < m["accuracy"]
    assert m_wrong["precision"] is None  # 0 / 0 -> unavailable


def test_noise_points_never_cluster_together():
    true_groups = ["g1", "g1", "g2", "g3"]
    pred_labels = [0, 0, -1, -1]  # Two noise points (-1) must NOT match each other
    m = pairwise_clustering_metrics(true_groups, pred_labels)
    assert m["tp"] == 1
    assert m["fp"] == 0
    assert m["precision"] == pytest.approx(1.0)


def test_reproduce_metrics_from_saved_predictions():
    results_path = Path(__file__).resolve().parents[1] / "experiments" / "results_v1.json"
    assert results_path.exists(), "Run `python -m experiments.run_all_experiments` first"
    repro = score_saved_predictions(results_path)
    assert repro["priority_accuracy"] is not None
    assert repro["routing_accuracy_percent"] is not None
