from dataclasses import dataclass, field
from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional, Tuple
import uuid

DUPLICATE_POLICY_VERSION = "duplicate-v1.0"
RELATED_THRESHOLD = 0.75
STRONG_THRESHOLD = 0.85
TERMINAL_OR_INACTIVE_STATUSES = {"RESOLVED", "CLOSED", "REJECTED"}

_BLOCK_RE = re.compile(
    r"\b(?:hostel\s+block|block|hostel|building|wing|sector)\s*[-:#]?\s*([a-z0-9]+)\b",
    re.IGNORECASE,
)
_FLOOR_RE = re.compile(r"\b(?:floor|flr)\s*[-:#]?\s*([a-z0-9]+)\b", re.IGNORECASE)
_ROOM_RE = re.compile(r"\b(?:room|rm|lab)\s*[-:#]?\s*([a-z0-9-]+)\b", re.IGNORECASE)


def canonical_pair(id_a: uuid.UUID, id_b: uuid.UUID) -> Tuple[uuid.UUID, uuid.UUID]:
    """Return canonical unordered pair (min_id, max_id) for DB pair uniqueness."""
    if str(id_a) <= str(id_b):
        return id_a, id_b
    return id_b, id_a


def normalize_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_location_parts(location: Optional[str]) -> Dict[str, Optional[str]]:
    """Extract structured campus/block/floor/room identifiers when present; preserve None."""
    if not location or not location.strip():
        return {"raw": None, "block": None, "floor": None, "room": None}
    text = location.strip()
    block_m = _BLOCK_RE.search(text)
    floor_m = _FLOOR_RE.search(text)
    room_m = _ROOM_RE.search(text)
    return {
        "raw": text.lower(),
        "block": block_m.group(1).lower() if block_m else None,
        "floor": floor_m.group(1).lower() if floor_m else None,
        "room": room_m.group(1).lower() if room_m else None,
    }


def _compare_locations(loc_a: Optional[str], loc_b: Optional[str]) -> Tuple[Optional[bool], List[str], List[str]]:
    pa = parse_location_parts(loc_a)
    pb = parse_location_parts(loc_b)
    missing: List[str] = []
    conflicts: List[str] = []

    if pa["raw"] is None or pb["raw"] is None:
        missing.append("location")
        return None, missing, conflicts

    for part in ("block", "floor", "room"):
        if pa[part] and pb[part] and pa[part] != pb[part]:
            conflicts.append(f"location_{part}_mismatch")

    if conflicts:
        return False, missing, conflicts

    if pa["block"] and pb["block"] and pa["block"] == pb["block"]:
        return True, missing, conflicts
    if pa["raw"] == pb["raw"]:
        return True, missing, conflicts
    # Distinct non-empty strings without matching block
    conflicts.append("location_mismatch")
    return False, missing, conflicts


@dataclass
class DuplicateDecision:
    similarity_score: Optional[float]
    category_match: Optional[bool]
    location_match: Optional[bool]
    time_match: Optional[bool]
    time_source: str
    status_compatible: bool
    missing_inputs: List[str] = field(default_factory=list)
    conflicts: List[str] = field(default_factory=list)
    explanation: str = ""
    policy_version: str = DUPLICATE_POLICY_VERSION
    proposed_relation: Optional[str] = None  # POTENTIAL_DUPLICATE | RELATED | None
    outcome: str = "NO_CANDIDATE"  # UNAVAILABLE | NO_CANDIDATE | RELATED | POTENTIAL_DUPLICATE

    def to_dict(self) -> Dict[str, Any]:
        return {
            "similarity_score": round(self.similarity_score, 4) if self.similarity_score is not None else None,
            "category_match": self.category_match,
            "location_match": self.location_match,
            "time_match": self.time_match,
            "time_source": self.time_source,
            "status_compatible": self.status_compatible,
            "missing_inputs": self.missing_inputs,
            "conflicts": self.conflicts,
            "explanation": self.explanation,
            "policy_version": self.policy_version,
            "proposed_relation": self.proposed_relation,
            "outcome": self.outcome,
        }


def evaluate_duplicate_candidate(
    grievance_a: Any,
    grievance_b: Any,
    similarity_score: Optional[float],
    *,
    time_window_hours: float = 48.0,
) -> DuplicateDecision:
    """
    Shared contextual duplicate decision function:
        DuplicateDecision = f(similarity, category, location, time, status)
    Used on both write (background AI) and read (API/UI) paths.
    """
    missing_inputs: List[str] = []
    conflicts: List[str] = []

    if similarity_score is None:
        return DuplicateDecision(
            similarity_score=None,
            category_match=None,
            location_match=None,
            time_match=None,
            time_source="unavailable",
            status_compatible=False,
            missing_inputs=["similarity_vector"],
            conflicts=[],
            explanation="Similarity unavailable (missing or invalid embedding vector); manual review allowed.",
            proposed_relation=None,
            outcome="UNAVAILABLE",
        )

    if similarity_score < RELATED_THRESHOLD:
        return DuplicateDecision(
            similarity_score=similarity_score,
            category_match=None,
            location_match=None,
            time_match=None,
            time_source="not_evaluated",
            status_compatible=True,
            explanation=f"Similarity {similarity_score:.3f} is below {RELATED_THRESHOLD:.2f}; no automatic candidate.",
            proposed_relation=None,
            outcome="NO_CANDIDATE",
        )

    # Category comparison
    cat_a = getattr(grievance_a, "category_id", None)
    cat_b = getattr(grievance_b, "category_id", None)
    if cat_a is None or cat_b is None:
        category_match: Optional[bool] = None
        missing_inputs.append("category")
    elif cat_a == cat_b:
        category_match = True
    else:
        category_match = False
        conflicts.append("category_mismatch")

    # Location comparison
    location_match, loc_missing, loc_conflicts = _compare_locations(
        getattr(grievance_a, "location", None),
        getattr(grievance_b, "location", None),
    )
    missing_inputs.extend(loc_missing)
    conflicts.extend(loc_conflicts)

    # Time comparison (prefer incident_date, fallback to created_at with explicit label)
    inc_a = normalize_utc(getattr(grievance_a, "incident_date", None))
    inc_b = normalize_utc(getattr(grievance_b, "incident_date", None))
    if inc_a is not None and inc_b is not None:
        time_source = "incident_date"
        dt_a, dt_b = inc_a, inc_b
    else:
        time_source = "created_at"
        dt_a = inc_a or normalize_utc(getattr(grievance_a, "created_at", None))
        dt_b = inc_b or normalize_utc(getattr(grievance_b, "created_at", None))
        if inc_a is None or inc_b is None:
            missing_inputs.append("incident_date")

    if dt_a is None or dt_b is None:
        time_match: Optional[bool] = None
        missing_inputs.append("timestamp")
    else:
        diff_hours = abs((dt_a - dt_b).total_seconds()) / 3600.0
        time_match = diff_hours <= time_window_hours
        if not time_match:
            conflicts.append(f"time_gap_exceeds_{int(time_window_hours)}h")

    # Status compatibility (both must be active for POTENTIAL_DUPLICATE)
    status_a = str(getattr(grievance_a, "status", "") or "").upper()
    status_b = str(getattr(grievance_b, "status", "") or "").upper()
    status_compatible = (status_a not in TERMINAL_OR_INACTIVE_STATUSES) and (status_b not in TERMINAL_OR_INACTIVE_STATUSES)
    if not status_compatible:
        conflicts.append("inactive_or_closed_status")

    if similarity_score >= STRONG_THRESHOLD and not conflicts and category_match is True and location_match is True and time_match is True and status_compatible:
        return DuplicateDecision(
            similarity_score=similarity_score,
            category_match=category_match,
            location_match=location_match,
            time_match=time_match,
            time_source=time_source,
            status_compatible=status_compatible,
            missing_inputs=missing_inputs,
            conflicts=[],
            explanation=f"High similarity ({similarity_score:.3f}) with compatible category, location, {time_source} window, and active status; pending human review.",
            proposed_relation="POTENTIAL_DUPLICATE",
            outcome="POTENTIAL_DUPLICATE",
        )

    reasons_list = conflicts + ([f"missing:{m}" for m in missing_inputs] if missing_inputs else [])
    detail = "; ".join(reasons_list) if reasons_list else "compatible context"
    return DuplicateDecision(
        similarity_score=similarity_score,
        category_match=category_match,
        location_match=location_match,
        time_match=time_match,
        time_source=time_source,
        status_compatible=status_compatible,
        missing_inputs=missing_inputs,
        conflicts=conflicts,
        explanation=f"Classified as RELATED (similarity {similarity_score:.3f}; {detail}).",
        proposed_relation="RELATED",
        outcome="RELATED",
    )
