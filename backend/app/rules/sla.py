from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
import uuid
from sqlalchemy.orm import Session

SLA_POLICY_VERSION = "sla-v2.0"

# Single authoritative SLA policy dictionary imported across seeds, API endpoints,
# deterministic triage, and test suites.
# Distinguishes enforced presentation resolution deadlines (12h/24h/48h/120h)
# from proposed first-response targets (2h/6h/12h/24h).
AUTHORITATIVE_SLA_CONFIG: Dict[str, Dict[str, Any]] = {
    "CRITICAL": {
        "resolution_hours": 12,
        "proposed_response_hours": 2,
        "auto_escalate_on_breach": True,
        "label": "Emergency safety, harassment, or active hazard",
    },
    "HIGH": {
        "resolution_hours": 24,
        "proposed_response_hours": 6,
        "auto_escalate_on_breach": True,
        "label": "Essential utilities, exams, or urgent disruption",
    },
    "MEDIUM": {
        "resolution_hours": 48,
        "proposed_response_hours": 12,
        "auto_escalate_on_breach": True,
        "label": "Standard campus maintenance or facility issue",
    },
    "LOW": {
        "resolution_hours": 120,
        "proposed_response_hours": 24,
        "auto_escalate_on_breach": True,
        "label": "Minor cosmetic issue or general inquiry",
    },
}

DEFAULT_RESPONSE_HOURS: Dict[str, int] = {
    level: int(cfg["proposed_response_hours"]) for level, cfg in AUTHORITATIVE_SLA_CONFIG.items()
}

DEFAULT_SLA_HOURS: Dict[str, int] = {
    level: int(cfg["resolution_hours"]) for level, cfg in AUTHORITATIVE_SLA_CONFIG.items()
}


def get_response_hours(priority: str) -> int:
    norm = priority.upper().strip() if priority else "MEDIUM"
    return DEFAULT_RESPONSE_HOURS.get(norm, 12)


def get_sla_hours(priority: str) -> int:
    norm = priority.upper().strip() if priority else "MEDIUM"
    return DEFAULT_SLA_HOURS.get(norm, 48)


def get_authoritative_sla_catalog(db: Optional[Session] = None) -> Dict[str, Any]:
    """Return authoritative SLA policies separating resolution deadlines vs proposed response targets."""
    tiers = []
    for level in ("CRITICAL", "HIGH", "MEDIUM", "LOW"):
        resolved = resolve_sla_policy(db, level)
        tiers.append({
            "priority": level,
            "resolution_hours": resolved["resolution_hours"],
            "enforced_resolution_hours": resolved["resolution_hours"],
            "proposed_response_hours": resolved["first_response_hours"],
            "first_response_hours": resolved["first_response_hours"],
            "auto_escalate_on_breach": resolved["auto_escalate_on_breach"],
            "policy_version": resolved["policy_version"],
            "source": resolved["source"],
            "description": AUTHORITATIVE_SLA_CONFIG[level]["label"],
        })
    return {
        "policy_version": SLA_POLICY_VERSION,
        "tiers": tiers,
    }


def resolve_sla_policy(
    db: Optional[Session],
    priority: str,
    department_id: Optional[uuid.UUID] = None,
) -> Dict[str, Any]:
    """
    Resolve SLA policy in documented precedence order:
    1. Department-specific policy (DepartmentSLAPolicy)
    2. Global priority policy (SLARule)
    3. Centralized AUTHORITATIVE_SLA_CONFIG defaults (12h/24h/48h/120h resolution, 2h/6h/12h/24h proposed response)
    """
    norm = priority.upper().strip() if priority else "MEDIUM"
    if db is not None:
        from app.models import DepartmentSLAPolicy, SLARule

        if department_id is not None:
            dept_rule = (
                db.query(DepartmentSLAPolicy)
                .filter(
                    DepartmentSLAPolicy.department_id == department_id,
                    DepartmentSLAPolicy.priority == norm,
                )
                .first()
            )
            if dept_rule is not None:
                return {
                    "priority": norm,
                    "first_response_hours": int(dept_rule.first_response_hours),
                    "proposed_response_hours": int(dept_rule.first_response_hours),
                    "resolution_hours": int(dept_rule.resolution_hours),
                    "enforced_resolution_hours": int(dept_rule.resolution_hours),
                    "auto_escalate_on_breach": bool(dept_rule.auto_escalate_on_breach),
                    "policy_version": dept_rule.policy_version or SLA_POLICY_VERSION,
                    "source": "department_policy",
                }

        global_rule = db.query(SLARule).filter(SLARule.priority == norm).first()
        if global_rule is not None:
            resp_h = getattr(global_rule, "first_response_hours", None) or get_response_hours(norm)
            res_h = int(global_rule.hours)
            if resp_h > res_h:
                resp_h = min(get_response_hours(norm), res_h)
            return {
                "priority": norm,
                "first_response_hours": int(resp_h),
                "proposed_response_hours": int(resp_h),
                "resolution_hours": res_h,
                "enforced_resolution_hours": res_h,
                "auto_escalate_on_breach": bool(getattr(global_rule, "auto_escalate_on_breach", True)),
                "policy_version": getattr(global_rule, "policy_version", SLA_POLICY_VERSION) or SLA_POLICY_VERSION,
                "source": "global_policy",
            }

    return {
        "priority": norm,
        "first_response_hours": get_response_hours(norm),
        "proposed_response_hours": get_response_hours(norm),
        "resolution_hours": get_sla_hours(norm),
        "enforced_resolution_hours": get_sla_hours(norm),
        "auto_escalate_on_breach": True,
        "policy_version": SLA_POLICY_VERSION,
        "source": "authoritative_default",
    }


def calculate_two_sla_deadlines(
    created_at: Optional[datetime] = None,
    priority: str = "MEDIUM",
    *,
    db: Optional[Session] = None,
    department_id: Optional[uuid.UUID] = None,
) -> Tuple[datetime, datetime, Dict[str, Any]]:
    """
    Calculate both response and resolution deadlines from the same UTC submission time:
        t_response   = t_submitted + Delta_response
        t_resolution = t_submitted + Delta_resolution
    """
    base_time = created_at or datetime.now(timezone.utc)
    if base_time.tzinfo is None:
        base_time = base_time.replace(tzinfo=timezone.utc)
    else:
        base_time = base_time.astimezone(timezone.utc)

    policy = resolve_sla_policy(db, priority, department_id=department_id)
    t_response = base_time + timedelta(hours=policy["first_response_hours"])
    t_resolution = base_time + timedelta(hours=policy["resolution_hours"])
    return t_response, t_resolution, policy


def calculate_sla_deadline(
    created_at: Optional[datetime] = None,
    priority: str = "MEDIUM",
    custom_hours: Optional[int] = None,
) -> datetime:
    """Transitional alias returning resolution deadline."""
    base_time = created_at or datetime.now(timezone.utc)
    if base_time.tzinfo is None:
        base_time = base_time.replace(tzinfo=timezone.utc)
    else:
        base_time = base_time.astimezone(timezone.utc)
    hours = custom_hours if custom_hours is not None else get_sla_hours(priority)
    return base_time + timedelta(hours=hours)


def is_sla_breached(
    deadline: Optional[datetime],
    now: Optional[datetime] = None,
) -> bool:
    """Equality at the deadline is on time; strictly current_time > deadline is breached."""
    if not deadline:
        return False
    current_time = now or datetime.now(timezone.utc)
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    return current_time > deadline


def hours_remaining(
    deadline: Optional[datetime],
    now: Optional[datetime] = None,
) -> float:
    if not deadline:
        return 0.0
    current_time = now or datetime.now(timezone.utc)
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    delta = deadline - current_time
    return delta.total_seconds() / 3600.0
