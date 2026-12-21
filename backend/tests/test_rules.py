from decimal import Decimal
import math
import pytest
from datetime import datetime, timezone, timedelta
from app.rules.priority import (
    calculate_priority,
    score_priority,
    PriorityPolicy,
    DEFAULT_PRIORITY_POLICY,
)
from app.rules.sla import calculate_sla_deadline, is_sla_breached, get_sla_hours, hours_remaining
from app.schemas.enums import PriorityLevel

def test_priority_critical_safety_keywords():
    priority, reasons = calculate_priority("Someone is ragging students near hostel gate")
    assert priority == PriorityLevel.CRITICAL
    assert any("ragging" in r.lower() for r in reasons)

def test_priority_critical_safety_flag():
    priority, reasons = calculate_priority("Dark pathway issue", safety_signal=True)
    assert priority == PriorityLevel.CRITICAL
    assert any("safety" in r.lower() for r in reasons)

def test_priority_high_urgent_keywords():
    priority, reasons = calculate_priority("Water outage in hostel block B for past 2 days")
    assert priority == PriorityLevel.HIGH
    assert any("water" in r.lower() for r in reasons)

def test_priority_medium_standard_maintenance():
    priority, reasons = calculate_priority("The ceiling fan in room 204 is making squeaking noise")
    assert priority == PriorityLevel.MEDIUM

def test_priority_duration_escalation():
    priority, reasons = calculate_priority(
        "Ceiling fan broken",
        duration_days=8
    )
    assert priority == PriorityLevel.HIGH
    assert any("persisted" in r.lower() for r in reasons)

def test_priority_sensitive_category_not_demoted_by_duration():
    # Bug #1: Harassment / safety category with duration_days >= 3 must remain CRITICAL
    priority, reasons = calculate_priority(
        "Hostel ragging incident",
        category_name="Campus Safety & Harassment",
        duration_days=4
    )
    assert priority == PriorityLevel.CRITICAL
    assert any("critical" in r.lower() or "safety" in r.lower() or "harassment" in r.lower() for r in reasons)

def test_routing_safety_fallback_keyword(db_session):
    # Bug #2: Campus Safety & Harassment without category_id routes to Estate & Campus Facilities
    from app.rules.routing import resolve_department_routing
    from app.models import Department
    dept = db_session.query(Department).filter(Department.name.ilike("%facilities%")).first()
    assert dept is not None
    routed_id = resolve_department_routing(db_session, category_id=None, category_name="Campus Safety & Harassment")
    assert routed_id == dept.id

def test_sla_hours_and_deadlines():
    assert get_sla_hours("CRITICAL") == 12
    assert get_sla_hours("HIGH") == 24
    assert get_sla_hours("MEDIUM") == 48
    assert get_sla_hours("LOW") == 120  # Aligned presentation LOW resolution SLA (120h)

    now = datetime(2026, 9, 1, 12, 0, 0, tzinfo=timezone.utc)
    deadline = calculate_sla_deadline(created_at=now, priority="CRITICAL")
    assert deadline == now + timedelta(hours=12)
    low_deadline = calculate_sla_deadline(created_at=now, priority="LOW")
    assert low_deadline == now + timedelta(hours=120)

def test_sla_breach_detection():
    now = datetime.now(timezone.utc)
    past_deadline = now - timedelta(hours=2)
    future_deadline = now + timedelta(hours=5)

    assert is_sla_breached(past_deadline, now=now) is True
    assert is_sla_breached(future_deadline, now=now) is False
    assert hours_remaining(future_deadline, now=now) > 4.5


@pytest.mark.parametrize(
    "s,u,i,r,expected_p,expected_pp,expected_level,expected_override",
    [
        (2, 2, 2, 2, Decimal("0.20"), Decimal("0.20"), PriorityLevel.LOW, None),
        (6, 8, 6, 4, Decimal("0.60"), Decimal("0.60"), PriorityLevel.HIGH, None),
        (8, 8, 5, 8, Decimal("0.74"), Decimal("0.74"), PriorityLevel.HIGH, None),
        (6, 7, 2, 9, Decimal("0.62"), Decimal("1.00"), PriorityLevel.CRITICAL, "safety_risk_threshold"),
    ],
)
def test_score_priority_constructed_fixtures(
    s, u, i, r, expected_p, expected_pp, expected_level, expected_override
):
    res = score_priority(severity=s, urgency=u, impact=i, safety_risk=r)
    assert res.p_score == expected_p
    assert res.p_prime == expected_pp
    assert res.priority == expected_level
    assert res.override_source == expected_override
    assert res.policy_version == DEFAULT_PRIORITY_POLICY.version


def test_score_priority_boundaries_and_extremes():
    # All zeroes -> LOW
    z = score_priority(0, 0, 0, 0)
    assert z.p_score == Decimal("0")
    assert z.p_prime == Decimal("0")
    assert z.priority == PriorityLevel.LOW
    assert z.missing_dimensions == []

    # All tens -> CRITICAL via R* >= 0.90
    t = score_priority(10, 10, 10, 10)
    assert t.p_score == Decimal("1.00")
    assert t.p_prime == Decimal("1.00")
    assert t.priority == PriorityLevel.CRITICAL

    # Boundary 0.35 (Medium): S=3.5, U=3.5, I=3.5, R=3.5 -> 0.35
    assert score_priority(3.49, 3.49, 3.49, 3.49).priority == PriorityLevel.LOW
    assert score_priority(3.5, 3.5, 3.5, 3.5).priority == PriorityLevel.MEDIUM
    assert score_priority(3.51, 3.51, 3.51, 3.51).priority == PriorityLevel.MEDIUM

    # Boundary 0.60 (High)
    assert score_priority(5.99, 5.99, 5.99, 5.99).priority == PriorityLevel.MEDIUM
    assert score_priority(6.0, 6.0, 6.0, 6.0).priority == PriorityLevel.HIGH
    assert score_priority(6.01, 6.01, 6.01, 6.01).priority == PriorityLevel.HIGH

    # Boundary 0.80 (Critical) without R* >= 0.90 (use R=8.0 -> R*=0.80 < 0.90)
    assert score_priority(7.99, 7.99, 7.99, 7.99).priority == PriorityLevel.HIGH
    assert score_priority(8.0, 8.0, 8.0, 8.0).priority == PriorityLevel.CRITICAL
    assert score_priority(8.01, 8.01, 8.01, 8.01).priority == PriorityLevel.CRITICAL

    # Risk 0.90 boundary (R=8.99 vs R=9.0)
    no_ov = score_priority(1, 1, 1, 8.99)
    assert no_ov.override_source is None
    assert no_ov.p_prime < Decimal("1.00")
    with_ov = score_priority(1, 1, 1, 9.0)
    assert with_ov.override_source == "safety_risk_threshold"
    assert with_ov.p_prime == Decimal("1.00")
    assert with_ov.priority == PriorityLevel.CRITICAL


def test_score_priority_unknown_vs_zero_and_emergency_safeguard():
    # Unknown evidence is tracked separately from known zero
    unk = score_priority(severity=5, urgency=None, impact=None, safety_risk=0)
    assert unk.raw_inputs["urgency"] is None
    assert unk.raw_inputs["safety_risk"] == 0.0
    assert set(unk.missing_dimensions) == {"urgency", "impact"}

    # Emergency safeguard activates even when numerical AI scores are missing/outage
    emerg = score_priority(text="Gas leak in chemistry lab")
    assert emerg.priority == PriorityLevel.CRITICAL
    assert emerg.override_source == "emergency_safeguard"


def test_score_priority_invalid_inputs_and_policy_validation():
    for bad in [-0.1, 10.1, math.nan, math.inf, -math.inf, True]:
        with pytest.raises(ValueError):
            score_priority(severity=bad, urgency=2, impact=2, safety_risk=2)

    with pytest.raises(ValueError):
        PriorityPolicy(weight_severity=Decimal("0.50"))  # sum != 1
    with pytest.raises(ValueError):
        PriorityPolicy(x_min=Decimal("10"), x_max=Decimal("10"))  # span == 0
    with pytest.raises(ValueError):
        PriorityPolicy(cutoff_medium=Decimal("0.60"), cutoff_high=Decimal("0.60"))  # not strictly ordered
