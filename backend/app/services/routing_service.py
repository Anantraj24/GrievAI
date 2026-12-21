import uuid
from sqlalchemy.orm import Session
from app.models import (
    AIAnalysis,
    Category,
    Grievance,
    Notification,
    Role,
    StatusHistory,
    SystemSetting,
    User,
)
from app.rules.priority import evaluate_deterministic_mcdm, score_priority
from app.rules.sla import calculate_two_sla_deadlines
from app.rules.routing import resolve_department_routing_detailed
from app.schemas.enums import GrievanceStatus

TERMINAL_STATUSES = {"RESOLVED", "CLOSED", "REJECTED"}
DEFAULT_ROUTING_CONFIDENCE_THRESHOLD = 0.80


def get_routing_confidence_threshold(db: Session) -> float:
    setting = db.query(SystemSetting).filter(SystemSetting.key == "routing_confidence_threshold").first()
    if setting and isinstance(setting.value_json, dict):
        try:
            val = float(setting.value_json.get("threshold", DEFAULT_ROUTING_CONFIDENCE_THRESHOLD))
            return max(0.0, min(1.0, val))
        except (TypeError, ValueError):
            pass
    return DEFAULT_ROUTING_CONFIDENCE_THRESHOLD


def _emit_safety_alert_notifications(db: Session, grievance: Grievance) -> None:
    """Ensure active admin/safety staff receive an immediate alert for CRITICAL safety cases."""
    admin_role = db.query(Role).filter(Role.name == "admin").first()
    if not admin_role:
        return
    admins = db.query(User).filter(User.role_id == admin_role.id, User.is_active == True).all()
    for admin_user in admins:
        exists = db.query(Notification).filter(
            Notification.user_id == admin_user.id,
            Notification.grievance_id == grievance.id,
            Notification.event_type == "SAFETY_ALERT",
        ).first()
        if not exists:
            db.add(
                Notification(
                    user_id=admin_user.id,
                    grievance_id=grievance.id,
                    event_type="SAFETY_ALERT",
                    message=f"Safety Alert ({grievance.grievance_code}): Critical safety grievance '{grievance.title or grievance.grievance_code}' requires immediate attention.",
                    is_read=False,
                )
            )


def apply_routing(db: Session, grievance_id: uuid.UUID):
    """
    Applies deterministic priority scoring, SLA computation, and confidence-aware
    department routing based on AI analysis signals and configured routing rules.
    Preserves human decisions, verified safety escalations, and terminal statuses.
    """
    grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
    if not grievance or grievance.status in TERMINAL_STATUSES:
        return

    ai_analysis = db.query(AIAnalysis).filter(
        AIAnalysis.grievance_id == grievance_id
    ).order_by(AIAnalysis.created_at.desc()).first()

    signals = ai_analysis.priority_signals if ai_analysis else {}
    extracted = ai_analysis.extracted_json if ai_analysis else {}

    cat_name = None
    if grievance.category:
        cat_name = grievance.category.name
    elif extracted.get("category"):
        cat_name = extracted.get("category")

    full_text = f"{grievance.title or ''} {grievance.description}".strip()

    # 1. Deterministic Priority Calculation
    has_numeric_scores = any(
        extracted.get(k) is not None
        for k in ("severity_score", "urgency_score", "impact_score", "safety_risk_score")
    )
    if has_numeric_scores:
        score_result = score_priority(
            severity=extracted.get("severity_score"),
            urgency=extracted.get("urgency_score"),
            impact=extracted.get("impact_score"),
            safety_risk=extracted.get("safety_risk_score"),
            text=full_text,
            safety_signal=bool(signals.get("safety_signal", False)),
        )
        priority_level = score_result.priority
        reasons = score_result.reasons
        if ai_analysis:
            ai_analysis.scoring_breakdown = score_result.to_dict()
    else:
        score_result = evaluate_deterministic_mcdm(
            text=full_text,
            category_name=cat_name,
            safety_signal=bool(signals.get("safety_signal", False)),
            essential_service_signal=bool(signals.get("essential_service_signal", False)),
            affected_scope=signals.get("affected_scope", "Individual"),
            duration_days=extracted.get("duration_days", 1),
        )
        priority_level = score_result.priority
        reasons = score_result.reasons
        if ai_analysis:
            ai_analysis.scoring_breakdown = score_result.to_dict()

    is_human_locked = grievance.human_reviewed_at is not None
    is_verified_safety_critical = (
        grievance.priority == "CRITICAL"
        and any("safety" in str(r).lower() or "critical" in str(r).lower() for r in (grievance.priority_reasons or []))
    )

    if not is_human_locked and not (is_verified_safety_critical and priority_level.value != "CRITICAL"):
        grievance.priority = priority_level.value
        grievance.priority_reasons = reasons
        t_resp, t_res, snap = calculate_two_sla_deadlines(
            created_at=grievance.created_at,
            priority=grievance.priority,
            db=db,
            department_id=grievance.assigned_department_id,
        )
        grievance.first_response_deadline = t_resp
        grievance.sla_deadline = t_res
        grievance.sla_policy_snapshot = snap

    if not grievance.sla_deadline or not grievance.first_response_deadline:
        t_resp, t_res, snap = calculate_two_sla_deadlines(
            created_at=grievance.created_at,
            priority=grievance.priority or "MEDIUM",
            db=db,
            department_id=grievance.assigned_department_id,
        )
        grievance.first_response_deadline = grievance.first_response_deadline or t_resp
        grievance.sla_deadline = grievance.sla_deadline or t_res
        grievance.sla_policy_snapshot = grievance.sla_policy_snapshot or snap

    # 2. Deterministic Category resolution if not set by student and not human-locked
    if not is_human_locked and not grievance.category_id and extracted.get("category"):
        matched_cat = db.query(Category).filter(Category.name.ilike(f"%{extracted.get('category').strip()}%")).first()
        if matched_cat:
            grievance.category_id = matched_cat.id
            cat_name = matched_cat.name

    # 3. Recommendation vs Binding Assignment (Confidence Gate)
    recommended_dept_id, decision_path, route_reason = resolve_department_routing_detailed(
        db=db,
        category_id=grievance.category_id,
        subcategory_id=grievance.subcategory_id,
        category_name=cat_name,
    )
    if ai_analysis:
        ai_analysis.recommended_department_id = recommended_dept_id

    threshold = get_routing_confidence_threshold(db)
    confidence = float(ai_analysis.classification_confidence or 0.0) if ai_analysis else 0.0
    is_fallback = bool(extracted.get("fallback")) or (ai_analysis is None) or (ai_analysis.status in {"LOW_CONFIDENCE", "PENDING"})
    raw_impact = extracted.get("impact_score")
    try:
        high_impact_score = raw_impact is not None and float(raw_impact) >= 8.0
    except (TypeError, ValueError):
        high_impact_score = False
    broad_scope = str(extracted.get("affected_scope") or signals.get("affected_scope") or "").lower() in {
        "department",
        "campus",
    }
    is_high_impact = bool(extracted.get("is_high_impact", False)) or high_impact_score or broad_scope

    if not is_human_locked and not grievance.assigned_department_id:
        can_auto_route = (
            not is_fallback
            and confidence >= threshold
            and recommended_dept_id is not None
            and not is_high_impact
            and decision_path not in {"unmapped", "ambiguous"}
        )
        if can_auto_route:
            grievance.assigned_department_id = recommended_dept_id
            grievance.routing_decision = "AUTO_ROUTED"
            grievance.routing_reason = f"{route_reason} (confidence {confidence:.2f} >= {threshold:.2f})"
        else:
            if is_fallback:
                grievance.routing_decision = "FALLBACK_REVIEW"
                grievance.routing_reason = "AI inference unavailable or fallback active; routed to human review queue."
            elif decision_path in {"unmapped", "ambiguous"} or recommended_dept_id is None:
                grievance.routing_decision = "PENDING_REVIEW"
                grievance.routing_reason = route_reason
            elif is_high_impact:
                grievance.routing_decision = "PENDING_REVIEW"
                grievance.routing_reason = "High-impact grievance requires human review before binding department assignment."
            else:
                grievance.routing_decision = "PENDING_REVIEW"
                grievance.routing_reason = f"Confidence {confidence:.2f} below threshold {threshold:.2f}; queued for human review."

            if grievance.status == GrievanceStatus.SUBMITTED.value:
                grievance.status = GrievanceStatus.PENDING_REVIEW.value
                db.add(
                    StatusHistory(
                        grievance_id=grievance.id,
                        actor_id=grievance.student_id,
                        previous_status=GrievanceStatus.SUBMITTED.value,
                        new_status=GrievanceStatus.PENDING_REVIEW.value,
                        reason=grievance.routing_reason,
                    )
                )

    # 4. Immediate safety alert even when review remains pending
    if grievance.priority == "CRITICAL" or bool(signals.get("safety_signal")):
        _emit_safety_alert_notifications(db, grievance)

    db.commit()
