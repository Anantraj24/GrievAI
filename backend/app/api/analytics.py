from datetime import datetime, timezone
from typing import Any, Dict, Optional
import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from . import deps
from .. import models

router = APIRouter()


def _to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


@router.get("/dashboard", response_model=Dict[str, Any])
def get_dashboard_analytics(
    *,
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    department_id: Optional[uuid.UUID] = Query(None),
    db: Session = Depends(deps.get_db),
    current_user: models.User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Server-side event-based analytics for the full authorized population and optional date range.
    """
    role_name = deps.get_user_role(current_user, default="authority")

    base_query = db.query(models.Grievance)
    if role_name == "authority" and current_user.department_id:
        base_query = base_query.filter(models.Grievance.assigned_department_id == current_user.department_id)
    elif department_id is not None:
        base_query = base_query.filter(models.Grievance.assigned_department_id == department_id)

    if start_date is not None:
        base_query = base_query.filter(models.Grievance.created_at >= _to_utc(start_date))
    if end_date is not None:
        base_query = base_query.filter(models.Grievance.created_at <= _to_utc(end_date))

    grievances = base_query.all()
    grievance_ids = [g.id for g in grievances]
    total_count = len(grievances)

    status_breakdown: Dict[str, int] = {}
    priority_breakdown: Dict[str, int] = {}
    for g in grievances:
        status_breakdown[g.status] = status_breakdown.get(g.status, 0) + 1
        pkey = g.priority or "Unassigned"
        priority_breakdown[pkey] = priority_breakdown.get(pkey, 0) + 1

    # Eligible resolutions: must have resolved_at (distinct from administrative closure/cancellation)
    eligible_resolutions = [
        g for g in grievances
        if g.resolved_at is not None and g.created_at is not None and g.status in {"RESOLVED", "CLOSED"}
    ]
    res_durations_hours = []
    sla_on_time = 0
    sla_eligible_count = 0
    for g in eligible_resolutions:
        c_at = _to_utc(g.created_at)
        r_at = _to_utc(g.resolved_at)
        if c_at and r_at and r_at >= c_at:
            res_durations_hours.append((r_at - c_at).total_seconds() / 3600.0)
        if g.sla_deadline is not None and r_at is not None:
            sla_eligible_count += 1
            if r_at <= _to_utc(g.sla_deadline):
                sla_on_time += 1

    mean_resolution_hours: Optional[float] = (
        round(sum(res_durations_hours) / len(res_durations_hours), 2)
        if res_durations_hours
        else None
    )
    resolution_sla_compliance: Optional[float] = (
        round((100.0 * sla_on_time) / sla_eligible_count, 2)
        if sla_eligible_count > 0
        else None
    )

    # Breaches & Escalations
    breaches_count = 0
    unresolved_handoffs = 0
    escalated_case_ids = set()
    escalation_delays_hours = []

    if grievance_ids:
        breaches = db.query(models.SLABreach).filter(models.SLABreach.grievance_id.in_(grievance_ids)).all()
        breaches_count = len(breaches)
        unresolved_handoffs = sum(1 for b in breaches if b.handoff_status == "ACTION_REQUIRED")

        escalations = db.query(models.Escalation).filter(models.Escalation.grievance_id.in_(grievance_ids)).all()
        for esc in escalations:
            escalated_case_ids.add(esc.grievance_id)
        for g in grievances:
            if g.status == "ESCALATED":
                escalated_case_ids.add(g.id)

        breach_by_gid = {}
        for b in breaches:
            if b.grievance_id not in breach_by_gid:
                breach_by_gid[b.grievance_id] = b
        for esc in escalations:
            b = breach_by_gid.get(esc.grievance_id)
            if b and b.deadline_at and esc.created_at:
                delay_h = (_to_utc(esc.created_at) - _to_utc(b.deadline_at)).total_seconds() / 3600.0
                if delay_h >= 0:
                    escalation_delays_hours.append(delay_h)

    mean_escalation_delay: Optional[float] = (
        round(sum(escalation_delays_hours) / len(escalation_delays_hours), 2)
        if escalation_delays_hours
        else None
    )

    # Notification delivery rate
    notif_query = db.query(models.Notification)
    if grievance_ids:
        notif_query = notif_query.filter(models.Notification.grievance_id.in_(grievance_ids))
        notifs = notif_query.all()
    else:
        notifs = []
    notif_attempted = len(notifs)
    notif_delivered = sum(1 for n in notifs if getattr(n, "delivery_status", "DELIVERED") == "DELIVERED")
    notification_delivery_rate: Optional[float] = (
        round((100.0 * notif_delivered) / notif_attempted, 2)
        if notif_attempted > 0
        else None
    )

    # CSAT from Feedback
    csat_ratings = []
    if grievance_ids:
        feedbacks = db.query(models.Feedback).filter(models.Feedback.grievance_id.in_(grievance_ids)).all()
        csat_ratings = [float(f.satisfaction_rating) for f in feedbacks if f.satisfaction_rating is not None]
    csat_mean: Optional[float] = (
        round(sum(csat_ratings) / len(csat_ratings), 2)
        if csat_ratings
        else None
    )

    recent_grievances = sorted(
        grievances,
        key=lambda g: _to_utc(g.created_at) or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )[:5]
    recent = [
        {
            "id": str(g.id),
            "grievance_code": g.grievance_code,
            "title": g.title,
            "status": g.status,
            "priority": g.priority,
            "created_at": g.created_at.isoformat() if g.created_at else None,
        }
        for g in recent_grievances
    ]

    return {
        "total": total_count,
        "sample_size": total_count,
        "status_breakdown": status_breakdown,
        "priority_breakdown": priority_breakdown,
        "sla_breaches": breaches_count,
        "breaches_count": breaches_count,
        "escalated_cases_count": len(escalated_case_ids),
        "unresolved_handoffs_count": unresolved_handoffs,
        "mean_escalation_delay_hours": mean_escalation_delay,
        "resolution_sla_compliance_percent": resolution_sla_compliance,
        "sla_eligible_resolutions_count": sla_eligible_count,
        "mean_resolution_time_hours": mean_resolution_hours,
        "avg_resolution_time_hours": mean_resolution_hours if mean_resolution_hours is not None else 0.0,
        "avg_resolution_hours": mean_resolution_hours if mean_resolution_hours is not None else 0.0,
        "notification_delivery_rate_percent": notification_delivery_rate,
        "notification_attempted_count": notif_attempted,
        "csat_mean": csat_mean,
        "csat_count": len(csat_ratings),
        "recent_activity": recent,
        "time_window": {
            "start_date": start_date.isoformat() if start_date else None,
            "end_date": end_date.isoformat() if end_date else None,
        },
    }
