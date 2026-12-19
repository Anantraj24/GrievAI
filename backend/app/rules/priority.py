from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
import math
from typing import Any, Dict, List, Optional, Tuple
from app.schemas.enums import PriorityLevel

CRITICAL_KEYWORDS = [
    "ragging", "harass", "harassment", "molest", "assault", "suicide", "threat",
    "violence", "physical abuse", "gas leak", "electric shock", "fire outbreak",
    "short circuit", "dark zone", "stalking", "weapon", "poison"
]

HIGH_KEYWORDS = [
    "exam", "admit card", "timetable clash", "registration deadline", "fee penalty",
    "food poisoning", "contaminated water", "no water", "water outage", "blackout",
    "wifi outage", "lan down", "server down", "erp bug", "scholarship delay",
    "medical emergency", "infestation", "hospital"
]

MEDIUM_KEYWORDS = [
    "air conditioner", "ac not working", "fan broken", "plumbing", "leaking tap",
    "door lock", "window broken", "projector", "chair broken", "room cleaning",
    "garbage", "light bulb", "drainage"
]

PRIORITY_RUBRIC: Dict[str, Dict[str, Any]] = {
    "severity": {
        "description": "Harm, malfunction, or lost operational capability.",
        "scale": [0, 10],
        "anchors": {0: "Confirmed no harm or loss of function", 5: "Material disruption", 10: "Severe/total loss or harm"},
    },
    "urgency": {
        "description": "Time sensitivity and escalation pressure.",
        "scale": [0, 10],
        "anchors": {0: "Confirmed non-urgent", 5: "Needs attention within 24-48h", 10: "Immediate action required"},
    },
    "impact": {
        "description": "Breadth of affected students, staff, or facilities.",
        "scale": [0, 10],
        "anchors": {0: "Confirmed zero external impact", 5: "Single floor/lab/class affected", 10: "Campus-wide or multi-hostel impact"},
    },
    "safety_risk": {
        "description": "Physical safety, health, harassment, or hazard danger.",
        "scale": [0, 10],
        "anchors": {0: "Confirmed no safety hazard", 5: "Moderate hazard risk", 10: "Immediate life/safety danger"},
    },
}


@dataclass(frozen=True)
class PriorityPolicy:
    version: str = "priority-v1.0"
    weight_severity: Decimal = Decimal("0.30")
    weight_urgency: Decimal = Decimal("0.25")
    weight_impact: Decimal = Decimal("0.20")
    weight_safety_risk: Decimal = Decimal("0.25")
    x_min: Decimal = Decimal("0")
    x_max: Decimal = Decimal("10")
    safety_override_normalized: Decimal = Decimal("0.90")
    cutoff_medium: Decimal = Decimal("0.35")
    cutoff_high: Decimal = Decimal("0.60")
    cutoff_critical: Decimal = Decimal("0.80")

    def __post_init__(self) -> None:
        weights = [
            self.weight_severity,
            self.weight_urgency,
            self.weight_impact,
            self.weight_safety_risk,
        ]
        for w in weights:
            if not isinstance(w, Decimal) or not w.is_finite() or w < Decimal("0"):
                raise ValueError("All policy weights must be finite nonnegative Decimals.")
        weight_sum = sum(weights, Decimal("0"))
        if abs(weight_sum - Decimal("1")) > Decimal("0.000001"):
            raise ValueError(f"Policy weights must sum to 1.0 within tolerance, got {weight_sum}.")
        if not (self.x_min.is_finite() and self.x_max.is_finite() and self.x_max > self.x_min):
            raise ValueError("Normalization range must satisfy x_max > x_min with finite bounds.")
        cutoffs = [self.cutoff_medium, self.cutoff_high, self.cutoff_critical]
        if any(not c.is_finite() for c in cutoffs):
            raise ValueError("Policy cutoffs must be finite.")
        if not (Decimal("0") < self.cutoff_medium < self.cutoff_high < self.cutoff_critical <= Decimal("1")):
            raise ValueError("Policy cutoffs must be strictly ordered: 0 < medium < high < critical <= 1.")
        if not (Decimal("0") <= self.safety_override_normalized <= Decimal("1")):
            raise ValueError("safety_override_normalized must be in [0, 1].")


DEFAULT_PRIORITY_POLICY = PriorityPolicy()


@dataclass
class PriorityScoreResult:
    priority: PriorityLevel
    p_score: Decimal
    p_prime: Decimal
    raw_inputs: Dict[str, Optional[float]]
    normalized_inputs: Dict[str, float]
    weighted_contributions: Dict[str, float]
    missing_dimensions: List[str] = field(default_factory=list)
    override_source: Optional[str] = None
    policy_version: str = DEFAULT_PRIORITY_POLICY.version
    reasons: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "priority": self.priority.value,
            "p_score": float(round(self.p_score, 4)),
            "p_prime": float(round(self.p_prime, 4)),
            "raw_inputs": self.raw_inputs,
            "normalized_inputs": self.normalized_inputs,
            "weighted_contributions": self.weighted_contributions,
            "missing_dimensions": self.missing_dimensions,
            "override_source": self.override_source,
            "policy_version": self.policy_version,
            "reasons": self.reasons,
        }


def _to_decimal_in_bounds(value: Any, name: str, x_min: Decimal, x_max: Decimal) -> Decimal:
    if isinstance(value, bool):
        raise ValueError(f"{name} must be numeric, not bool.")
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError(f"{name} must be finite.")
    try:
        dec = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError(f"{name} must be a valid finite number.") from exc
    if not dec.is_finite():
        raise ValueError(f"{name} must be finite.")
    if dec < x_min or dec > x_max:
        raise ValueError(f"{name} ({dec}) must be within [{x_min}, {x_max}].")
    return dec


def _classify_p_prime(p_prime: Decimal, policy: PriorityPolicy) -> PriorityLevel:
    if p_prime >= policy.cutoff_critical:
        return PriorityLevel.CRITICAL
    if p_prime >= policy.cutoff_high:
        return PriorityLevel.HIGH
    if p_prime >= policy.cutoff_medium:
        return PriorityLevel.MEDIUM
    return PriorityLevel.LOW


def score_priority(
    severity: Optional[float] = None,
    urgency: Optional[float] = None,
    impact: Optional[float] = None,
    safety_risk: Optional[float] = None,
    *,
    text: str = "",
    safety_signal: bool = False,
    policy: PriorityPolicy = DEFAULT_PRIORITY_POLICY,
) -> PriorityScoreResult:
    """
    Pure report-aligned priority scoring engine (Figure 3, pages 21-24).
    Uses exact Decimal arithmetic for boundary-safe comparisons.
    """
    dims = {
        "severity": severity,
        "urgency": urgency,
        "impact": impact,
        "safety_risk": safety_risk,
    }
    raw_inputs: Dict[str, Optional[float]] = {}
    dec_inputs: Dict[str, Decimal] = {}
    missing_dimensions: List[str] = []

    for key, val in dims.items():
        if val is None:
            raw_inputs[key] = None
            dec_inputs[key] = policy.x_min
            missing_dimensions.append(key)
        else:
            dec_val = _to_decimal_in_bounds(val, key, policy.x_min, policy.x_max)
            raw_inputs[key] = float(dec_val)
            dec_inputs[key] = dec_val

    span = policy.x_max - policy.x_min
    s_star = (dec_inputs["severity"] - policy.x_min) / span
    u_star = (dec_inputs["urgency"] - policy.x_min) / span
    i_star = (dec_inputs["impact"] - policy.x_min) / span
    r_star = (dec_inputs["safety_risk"] - policy.x_min) / span

    w_s = policy.weight_severity * s_star
    w_u = policy.weight_urgency * u_star
    w_i = policy.weight_impact * i_star
    w_r = policy.weight_safety_risk * r_star

    p_score = w_s + w_u + w_i + w_r
    reasons: List[str] = []
    override_source: Optional[str] = None

    # Check immediate emergency safeguard (distinct from numerical R* >= 0.90 override)
    text_lower = (text or "").lower()
    matched_critical_kw = next((kw for kw in CRITICAL_KEYWORDS if kw in text_lower), None)

    if r_star >= policy.safety_override_normalized:
        p_prime = Decimal("1.00")
        override_source = "safety_risk_threshold"
        reasons.append(f"Safety risk normalized score R*={float(r_star):.2f} >= 0.90 triggers P'=1.00.")
    elif safety_signal or matched_critical_kw:
        p_prime = Decimal("1.00")
        override_source = "emergency_safeguard"
        if safety_signal:
            reasons.append("Emergency safeguard activated by explicit safety_signal flag.")
        if matched_critical_kw:
            reasons.append(f"Emergency safeguard activated by critical keyword: '{matched_critical_kw}'.")
    else:
        p_prime = p_score

    if missing_dimensions:
        reasons.append(f"Missing evidence for dimensions: {', '.join(missing_dimensions)} (treated as 0).")

    level = _classify_p_prime(p_prime, policy)

    return PriorityScoreResult(
        priority=level,
        p_score=p_score,
        p_prime=p_prime,
        raw_inputs=raw_inputs,
        normalized_inputs={
            "S*": float(s_star),
            "U*": float(u_star),
            "I*": float(i_star),
            "R*": float(r_star),
        },
        weighted_contributions={
            "S": float(w_s),
            "U": float(w_u),
            "I": float(w_i),
            "R": float(w_r),
        },
        missing_dimensions=missing_dimensions,
        override_source=override_source,
        policy_version=policy.version,
        reasons=reasons,
    )


def calculate_priority(
    text: str,
    category_name: Optional[str] = None,
    safety_signal: bool = False,
    essential_service_signal: bool = False,
    affected_scope: Optional[str] = "Individual",
    duration_days: int = 1
) -> Tuple[PriorityLevel, List[str]]:
    """
    Compatibility wrapper for deterministic rule-based priority triage.
    Retains legacy keyword/category/duration rules when numerical rubric scores are absent.
    Returns (PriorityLevel, List[reasons])
    """
    text_lower = text.lower()
    reasons: List[str] = []

    # 1. Check Safety Critical Signals
    if safety_signal:
        reasons.append("AI triage identified an active safety/harassment risk flag.")
        return PriorityLevel.CRITICAL, reasons

    for kw in CRITICAL_KEYWORDS:
        if kw in text_lower:
            reasons.append(f"Contains critical safety-related keyword: '{kw}'.")
            return PriorityLevel.CRITICAL, reasons

    # 2. Check High Urgency / Essential Service Signals
    is_high = False
    if essential_service_signal:
        reasons.append("Affects an essential campus lifeline/service (water/electricity/exam).")
        is_high = True

    for kw in HIGH_KEYWORDS:
        if kw in text_lower:
            reasons.append(f"Urgent operational keyword identified: '{kw}'.")
            is_high = True
            break

    if affected_scope and affected_scope.lower() in ["hostel", "floor", "department", "campus"]:
        reasons.append(f"Broad impact scope reported: '{affected_scope}'.")
        is_high = True

    if is_high:
        return PriorityLevel.HIGH, reasons

    # 3. Category taxonomy policy check takes precedence
    if category_name:
        cat_lower = category_name.lower()
        if any(k in cat_lower for k in ["harassment", "ragging", "safety"]):
            reasons.append(f"Mandatory critical priority for {category_name} cases.")
            return PriorityLevel.CRITICAL, reasons
        if any(k in cat_lower for k in ["hostel", "mess", "sanitation", "academic"]):
            reasons.append(f"High priority policy for {category_name} cases.")
            return PriorityLevel.HIGH, reasons

    # 4. Check Medium Keywords
    for kw in MEDIUM_KEYWORDS:
        if kw in text_lower:
            reasons.append(f"Standard maintenance infrastructure keyword matched: '{kw}'.")
            break

    # 5. Escalate if issue has persisted (only escalates, never demotes)
    if duration_days is not None:
        if duration_days >= 7:
            reasons.append(f"Issue has persisted for {duration_days} days without resolution.")
            return PriorityLevel.HIGH, reasons
        elif duration_days >= 3:
            reasons.append(f"Issue ongoing for {duration_days} days.")
            return PriorityLevel.MEDIUM, reasons

    if not reasons:
        reasons.append("Standard grievance policy triage.")

    return PriorityLevel.MEDIUM, reasons
