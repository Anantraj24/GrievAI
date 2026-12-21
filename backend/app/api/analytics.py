from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc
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
    period: Optional[str] = Query(None, pattern="^(7d|30d|90d|1y|weekly|monthly|all)$"),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    department_id: Optional[uuid.UUID] = Query(None),
    db: Session = Depends(deps.get_db),
    current_user: models.User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Server-side event-based analytics for the full authorized population and optional window.
    Provides daily submitted vs resolved counts, department average resolution time & workload,
    pending/overdue counts, resolution rate, category breakdown, and recurring clusters.
    """
    role_name = deps.get_user_role(current_user, default="authority")
    now_utc = datetime.now(timezone.utc)

    effective_start = _to_utc(start_date)
    if effective_start is None and period and period != "all":
        days_map = {"7d": 7, "weekly": 7, "30d": 30, "monthly": 30, "90d": 90, "1y": 365}
        if period in days_map:
            effective_start = now_utc - timedelta(days=days_map[period])

    base_query = db.query(models.Grievance)
    if role_name == "authority" and current_user.department_id:
        base_query = base_query.filter(models.Grievance.assigned_department_id == current_user.department_id)
    elif department_id is not None:
        base_query = base_query.filter(models.Grievance.assigned_department_id == department_id)

    if effective_start is not None:
        base_query = base_query.filter(models.Grievance.created_at >= effective_start)
    if end_date is not None:
        base_query = base_query.filter(models.Grievance.created_at <= _to_utc(end_date))

    grievances = base_query.all()
    grievance_ids = [g.id for g in grievances]
    total_count = len(grievances)

    terminal_statuses = {"RESOLVED", "CLOSED", "REJECTED"}
    resolved_statuses = {"RESOLVED", "CLOSED"}

    status_breakdown: Dict[str, int] = {}
    priority_breakdown: Dict[str, int] = {}
    category_breakdown: Dict[str, int] = {}
    daily_buckets: Dict[str, Dict[str, int]] = {}
    monthly_buckets: Dict[str, Dict[str, int]] = {}

    pending_count = 0
    overdue_count = 0
    resolved_total_count = 0

    for g in grievances:
        status_key = g.status or "SUBMITTED"
        status_breakdown[status_key] = status_breakdown.get(status_key, 0) + 1
        pkey = g.priority or "Unassigned"
        priority_breakdown[pkey] = priority_breakdown.get(pkey, 0) + 1
        cat_name = g.category.name if g.category else "Uncategorized"
        category_breakdown[cat_name] = category_breakdown.get(cat_name, 0) + 1

        c_at = _to_utc(g.created_at)
        r_at = _to_utc(g.resolved_at)
        dl_at = _to_utc(g.sla_deadline)

        if status_key not in terminal_statuses:
            pending_count += 1
            if dl_at is not None and now_utc > dl_at:
                overdue_count += 1
        if status_key in resolved_statuses:
            resolved_total_count += 1

        if c_at is not None:
            d_key = c_at.strftime("%Y-%m-%d")
            daily_buckets.setdefault(d_key, {"submitted": 0, "resolved": 0})["submitted"] += 1
            m_key = c_at.strftime("%Y-%m")
            monthly_buckets.setdefault(m_key, {"submitted": 0, "resolved": 0})["submitted"] += 1
        if r_at is not None and status_key in resolved_statuses:
            rd_key = r_at.strftime("%Y-%m-%d")
            daily_buckets.setdefault(rd_key, {"submitted": 0, "resolved": 0})["resolved"] += 1
            rm_key = r_at.strftime("%Y-%m")
            monthly_buckets.setdefault(rm_key, {"submitted": 0, "resolved": 0})["resolved"] += 1

    # Fill continuous dates when a bounded period (7d/30d) is selected
    if period in {"7d", "weekly", "30d", "monthly"} and effective_start is not None:
        span_days = 7 if period in {"7d", "weekly"} else 30
        for offset in range(span_days + 1):
            day_str = (now_utc - timedelta(days=offset)).strftime("%Y-%m-%d")
            daily_buckets.setdefault(day_str, {"submitted": 0, "resolved": 0})

    daily_series: List[Dict[str, Any]] = [
        {"date": d_key, "submitted": vals["submitted"], "resolved": vals["resolved"]}
        for d_key, vals in sorted(daily_buckets.items())
    ]
    monthly_series: List[Dict[str, Any]] = [
        {"month": m_key, "submitted": vals["submitted"], "resolved": vals["resolved"]}
        for m_key, vals in sorted(monthly_buckets.items())
    ]

    # Eligible resolutions: must have resolved_at (distinct from administrative closure/cancellation)
    eligible_resolutions = [
        g for g in grievances
        if g.resolved_at is not None and g.created_at is not None and g.status in resolved_statuses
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
    resolution_rate_percent: Optional[float] = (
        round((100.0 * resolved_total_count) / total_count, 2)
        if total_count > 0
        else None
    )

    # Breaches & Escalations
    breaches_count = 0
    unresolved_handoffs = 0
    escalated_case_ids = set()
    breached_case_ids = set()
    escalation_delays_hours = []
    breaches = []
    escalations = []

    if grievance_ids:
        breaches = db.query(models.SLABreach).filter(models.SLABreach.grievance_id.in_(grievance_ids)).all()
        breaches_count = len(breaches)
        breached_case_ids = {b.grievance_id for b in breaches}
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

    # Department workload & average resolution time by department
    dept_rows = db.query(models.Department).filter(models.Department.is_active == True).all()
    dept_name_by_id: Dict[str, str] = {str(d.id): d.name for d in dept_rows}
    dept_stats: Dict[str, Dict[str, Any]] = {}
    if role_name == "admin" and department_id is None:
        for d in dept_rows:
            dept_stats[str(d.id)] = {
                "department_id": str(d.id),
                "department": d.name,
                "total_count": 0,
                "pending_count": 0,
                "overdue_count": 0,
                "resolved_count": 0,
                "sla_on_time_count": 0,
                "sla_breached_count": 0,
                "_res_hours": [],
            }

    for g in grievances:
        d_key = str(g.assigned_department_id) if g.assigned_department_id else "unassigned"
        d_name = dept_name_by_id.get(d_key, g.assigned_department.name if g.assigned_department else "Unassigned / Pending Review")
        bucket = dept_stats.setdefault(d_key, {
            "department_id": d_key if d_key != "unassigned" else None,
            "department": d_name,
            "total_count": 0,
            "pending_count": 0,
            "overdue_count": 0,
            "resolved_count": 0,
            "sla_on_time_count": 0,
            "sla_breached_count": 0,
            "_res_hours": [],
        })
        bucket["total_count"] += 1
        c_at = _to_utc(g.created_at)
        r_at = _to_utc(g.resolved_at)
        dl_at = _to_utc(g.sla_deadline)
        is_breached = (g.id in breached_case_ids) or (
            dl_at is not None and ((r_at > dl_at) if r_at else (g.status not in terminal_statuses and now_utc > dl_at))
        )
        if is_breached:
            bucket["sla_breached_count"] += 1
        else:
            bucket["sla_on_time_count"] += 1

        if g.status not in terminal_statuses:
            bucket["pending_count"] += 1
            if dl_at is not None and now_utc > dl_at:
                bucket["overdue_count"] += 1
        if g.status in resolved_statuses:
            bucket["resolved_count"] += 1
            if c_at and r_at and r_at >= c_at:
                bucket["_res_hours"].append((r_at - c_at).total_seconds() / 3600.0)

    department_metrics: List[Dict[str, Any]] = []
    for item in dept_stats.values():
        hrs_list = item.pop("_res_hours")
        item["avg_resolution_hours"] = round(sum(hrs_list) / len(hrs_list), 2) if hrs_list else None
        item["resolution_rate_percent"] = (
            round((100.0 * item["resolved_count"]) / item["total_count"], 2)
            if item["total_count"] > 0
            else None
        )
        department_metrics.append(item)
    department_metrics.sort(key=lambda x: (-x["total_count"], x["department"]))

    # Recurring institutional clusters from DB
    cluster_query = db.query(models.InstitutionalIssue)
    if effective_start is not None:
        cluster_query = cluster_query.filter(models.InstitutionalIssue.last_reported_at >= effective_start)
    cluster_rows = (
        cluster_query.order_by(desc(models.InstitutionalIssue.related_grievance_count), desc(models.InstitutionalIssue.last_reported_at))
        .limit(10)
        .all()
    )
    recurring_clusters = [
        {
            "id": str(c.id),
            "title": c.title,
            "status": c.status,
            "category": c.category.name if c.category else "Uncategorized",
            "related_grievance_count": c.related_grievance_count,
            "distinct_reporters_count": getattr(c, "distinct_reporters_count", 0) or 0,
            "affected_locations": c.affected_locations or [],
            "last_reported_at": c.last_reported_at.isoformat() if c.last_reported_at else None,
        }
        for c in cluster_rows
    ]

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

    # CSAT & 5-point Survey dimensions from Feedback
    def _mean_opt(vals: List[int]) -> Optional[float]:
        return round(sum(vals) / len(vals), 2) if vals else None

    csat_ratings = []
    ease_vals: List[int] = []
    access_vals: List[int] = []
    resp_vals: List[int] = []
    survey_response_count = 0
    if grievance_ids:
        feedbacks = db.query(models.Feedback).filter(models.Feedback.grievance_id.in_(grievance_ids)).all()
        survey_response_count = len(feedbacks)
        csat_ratings = [float(f.satisfaction_rating) for f in feedbacks if f.satisfaction_rating is not None]
        ease_vals = [int(f.ease_of_use) for f in feedbacks if getattr(f, "ease_of_use", None) is not None]
        access_vals = [int(f.accessibility_rating) for f in feedbacks if getattr(f, "accessibility_rating", None) is not None]
        resp_vals = [int(f.response_time_rating) for f in feedbacks if getattr(f, "response_time_rating", None) is not None]
    csat_mean: Optional[float] = (
        round(sum(csat_ratings) / len(csat_ratings), 2)
        if csat_ratings
        else None
    )
    survey_summary = {
        "response_count": survey_response_count,
        "overall_satisfaction_mean": csat_mean,
        "ease_of_use_mean": _mean_opt(ease_vals),
        "accessibility_mean": _mean_opt(access_vals),
        "perceived_response_time_mean": _mean_opt(resp_vals),
        "is_simulated": False,
    }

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
        "pending_count": pending_count,
        "overdue_count": overdue_count,
        "resolved_count": resolved_total_count,
        "resolution_rate_percent": resolution_rate_percent,
        "status_breakdown": status_breakdown,
        "priority_breakdown": priority_breakdown,
        "category_breakdown": category_breakdown,
        "daily_series": daily_series,
        "monthly_series": monthly_series,
        "department_metrics": department_metrics,
        "clusters_count": len(recurring_clusters),
        "recurring_clusters": recurring_clusters,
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
        "survey_summary": survey_summary,
        "recent_activity": recent,
        "time_window": {
            "period": period or "all",
            "start_date": effective_start.isoformat() if effective_start else None,
            "end_date": end_date.isoformat() if end_date else None,
        },
    }
