from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
import uuid
from sqlalchemy.orm import Session

SLA_POLICY_VERSION = "sla-v1.0"

DEFAULT_RESPONSE_HOURS: Dict[str, int] = {
    "CRITICAL": 2,
    "HIGH": 6,
    "MEDIUM": 12,
    "LOW": 24,
}

DEFAULT_SLA_HOURS: Dict[str, int] = {
    "CRITICAL": 12,
    "HIGH": 24,
    "MEDIUM": 48,
    "LOW": 96,
}


def get_response_hours(priority: str) -> int:
    norm = priority.upper().strip() if priority else "MEDIUM"
    return DEFAULT_RESPONSE_HOURS.get(norm, 12)


def get_sla_hours(priority: str) -> int:
    norm = priority.upper().strip() if priority else "MEDIUM"
    return DEFAULT_SLA_HOURS.get(norm, 48)


def resolve_sla_policy(
    db: Optional[Session],
    priority: str,
    department_id: Optional[uuid.UUID] = None,
) -> Dict[str, Any]:
    """
    Resolve SLA policy in documented precedence order:
    1. Department-specific policy (DepartmentSLAPolicy)
    2. Global priority policy (SLARule)
    3. Documented Figure 16 defaults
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
                    "resolution_hours": int(dept_rule.resolution_hours),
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
                "resolution_hours": res_h,
                "auto_escalate_on_breach": bool(getattr(global_rule, "auto_escalate_on_breach", True)),
                "policy_version": getattr(global_rule, "policy_version", SLA_POLICY_VERSION) or SLA_POLICY_VERSION,
                "source": "global_policy",
            }

    return {
        "priority": norm,
        "first_response_hours": get_response_hours(norm),
        "resolution_hours": get_sla_hours(norm),
        "auto_escalate_on_breach": True,
        "policy_version": SLA_POLICY_VERSION,
        "source": "default_figure_16",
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
