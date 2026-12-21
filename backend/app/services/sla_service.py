from datetime import datetime, timezone
from typing import Any, Dict, Optional
import uuid
from sqlalchemy.orm import Session

from app.models import (
    AuditLog,
    Escalation,
    Grievance,
    Notification,
    Role,
    SLABreach,
    StatusHistory,
    User,
)
from app.rules.sla import is_sla_breached, resolve_sla_policy
from app.rules.state_machine import ALLOWED_TRANSITIONS
from app.schemas.enums import GrievanceStatus

TERMINAL_STATUSES = {
    GrievanceStatus.CLOSED.value,
    GrievanceStatus.RESOLVED.value,
    GrievanceStatus.REJECTED.value,
}


def _to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _emit_deduped_notification(
    db: Session,
    *,
    user_id: uuid.UUID,
    grievance_id: uuid.UUID,
    event_type: str,
    clock_kind: str,
    cycle: int,
    message: str,
) -> bool:
    dedupe_key = f"{grievance_id}:{cycle}:{event_type}:{clock_kind}:{user_id}"
    exists = db.query(Notification).filter(Notification.dedupe_key == dedupe_key).first()
    if exists is not None:
        return False
    db.add(
        Notification(
            user_id=user_id,
            grievance_id=grievance_id,
            event_type=event_type,
            message=message,
            dedupe_key=dedupe_key,
            delivery_status="DELIVERED",
            is_read=False,
        )
    )
    return True


def _resolve_system_actor_id(db: Session, fallback_user_id: uuid.UUID) -> uuid.UUID:
    """Resolve an active admin user as system actor; never attribute automatic breach to the student."""
    admin_role = db.query(Role).filter(Role.name == "admin").first()
    if admin_role:
        admin_user = db.query(User).filter(User.role_id == admin_role.id, User.is_active == True).first()
        if admin_user:
            return admin_user.id
    return fallback_user_id


def _resolve_escalation_recipient(db: Session, grievance: Grievance) -> Optional[User]:
    """Find an active admin or department authority recipient for escalation handoff."""
    admin_role = db.query(Role).filter(Role.name == "admin").first()
    if admin_role:
        admin_user = db.query(User).filter(User.role_id == admin_role.id, User.is_active == True).first()
        if admin_user:
            return admin_user
    if grievance.assigned_department_id:
        auth_role = db.query(Role).filter(Role.name == "authority").first()
        if auth_role:
            return db.query(User).filter(
                User.role_id == auth_role.id,
                User.department_id == grievance.assigned_department_id,
                User.is_active == True,
                User.id != grievance.assigned_authority_id,
            ).first()
    return None


def scan_sla_deadlines(db: Session, *, now: Optional[datetime] = None) -> Dict[str, int]:
    """
    Scan both FIRST_RESPONSE and RESOLUTION SLA clocks independently.
    - Equality at the deadline is on-time (strictly > deadline is breached).
    - Detects late completion even if completed between scans.
    - Respects auto_escalate_on_breach policy and state-machine transitions.
    - Deduplicates breaches and notifications by (grievance, cycle, event, clock, recipient).
    """
    scan_time = _to_utc(now) or datetime.now(timezone.utc)
    grievances = db.query(Grievance).all()

    breaches_recorded = 0
    escalations_triggered = 0
    action_required_count = 0
    notifications_sent = 0

    for g in grievances:
        cycle = getattr(g, "sla_cycle", 1) or 1
        policy = g.sla_policy_snapshot or resolve_sla_policy(db, g.priority or "MEDIUM", department_id=g.assigned_department_id)
        auto_escalate_enabled = bool(policy.get("auto_escalate_on_breach", True))
        policy_version = str(policy.get("policy_version") or "sla-v1.0")

        clocks = [
            ("FIRST_RESPONSE", g.first_response_deadline, g.first_responded_at),
            ("RESOLUTION", g.sla_deadline, g.resolved_at),
        ]

        for clock_kind, deadline, completed_at in clocks:
            if deadline is None:
                continue

            eval_time = _to_utc(completed_at) if completed_at is not None else scan_time
            if not is_sla_breached(deadline, now=eval_time):
                continue

            existing_breach = (
                db.query(SLABreach)
                .filter(
                    SLABreach.grievance_id == g.id,
                    SLABreach.clock_kind == clock_kind,
                    SLABreach.lifecycle_cycle == cycle,
                )
                .first()
            )
            if existing_breach is not None:
                continue

            # Determine handoff outcome
            is_terminal_or_completed = (g.status in TERMINAL_STATUSES) or (completed_at is not None)
            recipient = _resolve_escalation_recipient(db, g)
            can_transition_to_escalated = GrievanceStatus.ESCALATED.value in ALLOWED_TRANSITIONS.get(g.status, [])

            if is_terminal_or_completed:
                handoff_status = "COMPLETED_LATE"
                auto_escalated = False
                notes = f"{clock_kind} completed late after deadline; no escalation on ended obligation."
            elif not auto_escalate_enabled:
                handoff_status = "DISABLED"
                auto_escalated = False
                notes = f"{clock_kind} SLA breached while auto-escalation is disabled."
            elif recipient is None:
                handoff_status = "ACTION_REQUIRED"
                auto_escalated = False
                action_required_count += 1
                notes = f"{clock_kind} SLA breached; no active escalation recipient available."
            elif not can_transition_to_escalated:
                handoff_status = "ACTION_REQUIRED"
                auto_escalated = False
                action_required_count += 1
                notes = f"{clock_kind} SLA breached while status '{g.status}' cannot transition directly to ESCALATED."
            else:
                handoff_status = "ESCALATED"
                auto_escalated = True
                notes = f"{clock_kind} SLA breached; automatically escalated."

            breach = SLABreach(
                grievance_id=g.id,
                clock_kind=clock_kind,
                lifecycle_cycle=cycle,
                deadline_at=_to_utc(deadline),
                detected_at=scan_time,
                policy_version=policy_version,
                auto_escalated=auto_escalated,
                handoff_status=handoff_status,
                notes=notes,
            )
            db.add(breach)
            breaches_recorded += 1

            system_actor_id = _resolve_system_actor_id(
                db, recipient.id if recipient else (g.assigned_authority_id or g.student_id)
            )

            if auto_escalated and g.status != GrievanceStatus.ESCALATED.value:
                old_status = g.status
                g.status = GrievanceStatus.ESCALATED.value
                db.add(
                    StatusHistory(
                        grievance_id=g.id,
                        actor_id=system_actor_id,
                        previous_status=old_status,
                        new_status=GrievanceStatus.ESCALATED.value,
                        reason=f"System SLA escalation ({clock_kind} deadline missed).",
                    )
                )
                db.add(
                    Escalation(
                        grievance_id=g.id,
                        escalated_from=g.assigned_authority_id,
                        escalated_to=recipient.id if recipient else None,
                        trigger_reason=f"{clock_kind} SLA deadline breached for priority {g.priority}",
                    )
                )
                from app.services.audit_service import record_audit_log
                record_audit_log(
                    db,
                    actor_id=system_actor_id,
                    action="SLA_AUTO_ESCALATED",
                    entity_type="grievance",
                    entity_id=g.id,
                    metadata_json={"clock_kind": clock_kind, "cycle": cycle, "policy_version": policy_version},
                )
                escalations_triggered += 1

            # Emit deduplicated notifications
            if _emit_deduped_notification(
                db,
                user_id=g.student_id,
                grievance_id=g.id,
                event_type="SLA_BREACH",
                clock_kind=clock_kind,
                cycle=cycle,
                message=f"SLA notice for {g.grievance_code}: {clock_kind.replace('_', ' ').lower()} window exceeded.",
            ):
                notifications_sent += 1

            if recipient is not None and _emit_deduped_notification(
                db,
                user_id=recipient.id,
                grievance_id=g.id,
                event_type="SLA_ESCALATION" if auto_escalated else "SLA_ACTION_REQUIRED",
                clock_kind=clock_kind,
                cycle=cycle,
                message=f"{g.grievance_code} ({clock_kind}): {notes}",
            ):
                notifications_sent += 1

    if breaches_recorded > 0:
        db.commit()

    return {
        "breaches_recorded": breaches_recorded,
        "escalations_triggered": escalations_triggered,
        "action_required": action_required_count,
        "notifications_sent": notifications_sent,
    }


def check_escalations(db_session: Session) -> int:
    """Compatibility wrapper returning number of escalations triggered."""
    summary = scan_sla_deadlines(db_session)
    return summary["escalations_triggered"]
