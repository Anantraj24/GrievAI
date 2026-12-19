import math
from typing import Any, List, Optional, Sequence

BGE_M3_DIM = 1024


def coerce_vector(raw: Any) -> Optional[List[float]]:
    """
    Explicitly convert a PostgreSQL vector/array, tuple, or JSON list to List[float]
    without using boolean truth-value checks on array objects.
    """
    if raw is None or isinstance(raw, (str, bytes, dict)):
        return None
    try:
        items = list(raw)
    except TypeError:
        return None
    if len(items) == 0:
        return None
    out: List[float] = []
    for x in items:
        if isinstance(x, bool):
            return None
        try:
            f = float(x)
        except (TypeError, ValueError):
            return None
        if not math.isfinite(f):
            return None
        out.append(f)
    return out


def validate_bge_m3_embedding(raw: Any, expected_dim: int = BGE_M3_DIM) -> Optional[List[float]]:
    """Validate exactly `expected_dim` finite values and a nonzero Euclidean norm."""
    vec = coerce_vector(raw)
    if vec is None or len(vec) != expected_dim:
        return None
    norm_sq = sum(v * v for v in vec)
    if not math.isfinite(norm_sq) or norm_sq <= 0.0:
        return None
    return vec


def cosine_similarity(v1: Any, v2: Any) -> Optional[float]:
    """
    Compute signed cosine similarity in [-1.0, 1.0]:
        cos(A, B) = sum(a_i * b_i) / (sqrt(sum(a_i^2)) * sqrt(sum(b_i^2)))
    Returns None when either vector is missing, non-finite, mismatched in length, or zero-norm.
    """
    a = coerce_vector(v1)
    b = coerce_vector(v2)
    if a is None or b is None or len(a) != len(b):
        return None
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a <= 0.0 or norm_b <= 0.0 or not (math.isfinite(dot) and math.isfinite(norm_a) and math.isfinite(norm_b)):
        return None
    sim = dot / (norm_a * norm_b)
    return max(-1.0, min(1.0, sim))
