import uuid
from typing import Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.api.deps import assert_grievance_access
from app.models import Grievance, User, StatusHistory, AuditLog
from app.rules.state_machine import validate_transition

def transition_grievance_status(
    db: Session,
    grievance_id: uuid.UUID,
    new_status: str,
    current_user: User,
    reason: Optional[str] = None
) -> Grievance:
    """
    Executes a status transition adhering strictly to state machine validation,
    enforcing object-level authorization and role-based permissions, and recording
    an immutable StatusHistory record.
    """
    grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
    if not grievance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Grievance not found"
        )

    assert_grievance_access(
        grievance,
        current_user,
        student_detail="Students can only modify the status of their own grievances.",
    )

    old_status = grievance.status
    role_name = current_user.role.name if current_user.role else "student"
    is_owner = (grievance.student_id == current_user.id)

    try:
        validate_transition(
            old_status=old_status,
            new_status=new_status,
            actor_role=role_name,
            is_owner=is_owner
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    # 1. Update Grievance Status & Lifecycle Timestamps
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    new_norm = new_status.upper().strip()
    grievance.status = new_norm
    if new_norm == "RESOLVED":
        if grievance.resolved_at is None:
            grievance.resolved_at = now
        if grievance.first_responded_at is None:
            grievance.first_responded_at = now
    elif new_norm == "REOPENED":
        grievance.reopened_at = now
        grievance.sla_cycle = (getattr(grievance, "sla_cycle", 1) or 1) + 1

    # 2. Record Immutable Status History
    history_entry = StatusHistory(
        grievance_id=grievance.id,
        actor_id=current_user.id,
        previous_status=old_status,
        new_status=grievance.status,
        reason=reason
    )
    db.add(history_entry)

    # 3. Emit deduplicated student notification on key lifecycle events
    if new_norm in {"NEEDS_INFORMATION", "RESOLVED", "REOPENED", "ASSIGNED", "IN_PROGRESS"}:
        from app.services.sla_service import _emit_deduped_notification
        _emit_deduped_notification(
            db,
            user_id=grievance.student_id,
            grievance_id=grievance.id,
            event_type=f"STATUS_{new_norm}",
            clock_kind="LIFECYCLE",
            cycle=getattr(grievance, "sla_cycle", 1) or 1,
            message=f"Grievance {grievance.grievance_code} status updated to {new_norm}." + (f" ({reason})" if reason else ""),
        )

    # 3. Create Tamper-Evident Audit Log
    from app.services.audit_service import record_audit_log
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="GRIEVANCE_STATUS_CHANGED",
        entity_type="grievance",
        entity_id=grievance.id,
        metadata_json={
            "old_status": old_status,
            "new_status": grievance.status,
            "reason": reason
        },
    )

    db.commit()
    db.refresh(grievance)
    return grievance
