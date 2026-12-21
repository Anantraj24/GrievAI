import uuid
from datetime import datetime
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query, BackgroundTasks
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc
from sqlalchemy.exc import IntegrityError

from app.api import deps
from app.core.rate_limit import enforce_rate_limit, escape_like_pattern
from app.models import (
    User,
    Grievance,
    StatusHistory,
    Comment,
    Feedback,
    GrievanceAssignment,
    Category,
    Subcategory,
    Department,
    AIAnalysis,
)
from app.api.ai import build_ai_analysis_result
from app.schemas.enums import RoleEnum, GrievanceStatus
from app.schemas.grievance import (
    GrievanceCreate,
    GrievanceResponse,
    GrievanceListResponse,
    TriagePreviewRequest,
    TriagePreviewResponse,
    StatusUpdate,
    AssignmentUpdate,
    TriageCorrectionRequest,
    CommentCreate,
    CommentResponse,
    FeedbackCreate,
    FeedbackResponse,
    EvidenceResponse,
    StatusHistoryResponse,
    AIAnalysisResult
)
from app.rules.priority import evaluate_deterministic_mcdm, score_priority
from app.rules.sla import calculate_two_sla_deadlines, get_authoritative_sla_catalog, is_sla_breached
from app.rules.routing import resolve_department_routing
from app.services.grievance_service import transition_grievance_status
from app.services.ai_tasks import process_grievance_ai_sync

router = APIRouter()

def generate_grievance_code(db: Session) -> str:
    """Generates a sequential human-readable code: GRV-YYYY-XXXX"""
    year = datetime.now().year
    count = db.query(Grievance).count() + 1
    while True:
        code = f"GRV-{year}-{count:04d}"
        if not db.query(Grievance).filter(Grievance.grievance_code == code).first():
            return code
        count += 1

def _map_ai_result(g: Grievance) -> Optional[AIAnalysisResult]:
    if not g.ai_analyses:
        return None
    return build_ai_analysis_result(g.ai_analyses[-1], g)


def map_grievance_to_response(g: Grievance, current_user: User) -> GrievanceResponse:
    """Helper to convert SQLAlchemy Grievance to Pydantic GrievanceResponse with access controls"""
    is_staff = deps.get_user_role(current_user) in {RoleEnum.AUTHORITY.value, RoleEnum.ADMIN.value}
    
    # Filter internal comments for students
    filtered_comments = []
    for c in g.comments:
        if not c.is_internal or is_staff:
            filtered_comments.append(CommentResponse(
                id=c.id,
                author_id=c.author_id,
                author_name=c.author.full_name if c.author else "Staff",
                author_role=c.author.role.name if c.author and c.author.role else None,
                content=c.body,
                is_internal_only=c.is_internal,
                created_at=c.created_at
            ))

    filtered_evidence = [
        EvidenceResponse(
            id=e.id,
            original_filename=e.original_filename,
            mime_type=e.mime_type,
            file_size_bytes=e.file_size_bytes,
            storage_key=e.storage_key,
            is_resolution_evidence=e.is_resolution_evidence,
            created_at=e.created_at
        ) for e in g.evidence
    ]

    history_list = [
        StatusHistoryResponse(
            id=h.id,
            actor_id=h.actor_id,
            actor_name=h.actor.full_name if h.actor else "System",
            previous_status=h.previous_status,
            new_status=h.new_status,
            reason=h.reason,
            created_at=h.created_at
        ) for h in g.status_history
    ]

    ai_result = _map_ai_result(g)

    feedback_data = None
    if g.feedback:
        feedback_data = FeedbackResponse(
            id=g.feedback.id,
            rating=g.feedback.satisfaction_rating,
            tags=None,
            feedback_text=g.feedback.comment,
            submitted_at=g.feedback.created_at
        )

    # Anonymity masking for students if anonymous
    student_name = "Anonymous Student" if (g.is_anonymous and not is_staff) else (g.student.full_name if g.student else "Student")
    student_email = "anonymous@hidden.edu" if (g.is_anonymous and not is_staff) else (g.student.email if g.student else "")

    return GrievanceResponse(
        id=g.id,
        grievance_code=g.grievance_code,
        student_id=g.student_id,
        student_name=student_name,
        student_email=student_email,
        title=g.title,
        description=g.description,
        location=g.location,
        incident_date=g.incident_date,
        is_anonymous=g.is_anonymous,
        status=g.status,
        priority=g.priority,
        priority_reasons=g.priority_reasons,
        category_id=g.category_id,
        category_name=g.category.name if g.category else None,
        subcategory_id=g.subcategory_id,
        subcategory_name=g.subcategory.name if g.subcategory else None,
        assigned_department_id=g.assigned_department_id,
        assigned_department_name=g.assigned_department.name if g.assigned_department else None,
        assigned_authority_id=g.assigned_authority_id,
        assigned_authority_name=g.assigned_authority.full_name if g.assigned_authority else None,
        routing_decision=g.routing_decision,
        routing_reason=g.routing_reason,
        first_response_deadline=g.first_response_deadline,
        first_responded_at=g.first_responded_at,
        resolved_at=g.resolved_at,
        sla_policy_snapshot=g.sla_policy_snapshot,
        sla_cycle=getattr(g, "sla_cycle", 1) or 1,
        sla_deadline=g.sla_deadline,
        sla_breached=is_sla_breached(g.sla_deadline),
        ai_analysis=ai_result,
        comments=filtered_comments,
        evidence=filtered_evidence,
        status_history=history_list,
        feedback=feedback_data,
        created_at=g.created_at,
        updated_at=g.updated_at
    )


@router.post(
    "",
    response_model=GrievanceResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_rate_limit("grievance_create", limit=100, window_seconds=60))],
)
def create_grievance(
    grievance_in: GrievanceCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user)
) -> Any:
    """
    Submit a new student grievance, computing initial priority and triggering AI triage.
    """
    # 1. Resolve and validate category/subcategory references
    cat_name = None
    if grievance_in.category_id:
        cat_obj = db.query(Category).filter(Category.id == grievance_in.category_id).first()
        if not cat_obj:
            raise HTTPException(status_code=404, detail="Specified category not found.")
        cat_name = cat_obj.name

    if grievance_in.subcategory_id:
        sub_obj = db.query(Subcategory).filter(Subcategory.id == grievance_in.subcategory_id).first()
        if not sub_obj:
            raise HTTPException(status_code=404, detail="Specified subcategory not found.")
        if grievance_in.category_id and sub_obj.category_id != grievance_in.category_id:
            raise HTTPException(status_code=400, detail="Subcategory does not belong to specified category.")

    # 2. Initial Deterministic MCDM Priority Calculation (P = 0.30S + 0.25U + 0.20I + 0.25R)
    initial_mcdm = evaluate_deterministic_mcdm(
        text=f"{grievance_in.title or ''} {grievance_in.description}",
        category_name=cat_name,
    )
    initial_priority, reasons = initial_mcdm.priority, initial_mcdm.reasons

    # 3. Resolve Department Routing & Initial Two-Clock SLA Calculation
    dept_id = resolve_department_routing(
        db=db,
        category_id=grievance_in.category_id,
        subcategory_id=grievance_in.subcategory_id,
        category_name=cat_name
    )
    from datetime import timezone
    submitted_at = datetime.now(timezone.utc)
    first_resp_dl, res_dl, sla_snapshot = calculate_two_sla_deadlines(
        created_at=submitted_at,
        priority=initial_priority.value,
        db=db,
        department_id=dept_id,
    )

    # Generate code + insert with retry: concurrent submissions may compute the
    # same sequential code; the UNIQUE(grievance_code) constraint resolves it.
    grievance = None
    for _ in range(10):
        code = generate_grievance_code(db)
        grievance = Grievance(
            grievance_code=code,
            student_id=current_user.id,
            title=grievance_in.title,
            description=grievance_in.description,
            location=grievance_in.location,
            incident_date=grievance_in.incident_date,
            is_anonymous=grievance_in.is_anonymous,
            status=GrievanceStatus.SUBMITTED.value,
            priority=initial_priority.value,
            priority_reasons=reasons,
            category_id=grievance_in.category_id,
            subcategory_id=grievance_in.subcategory_id,
            assigned_department_id=dept_id,
            first_response_deadline=first_resp_dl,
            sla_deadline=res_dl,
            sla_policy_snapshot=sla_snapshot,
            sla_cycle=1,
            created_at=submitted_at,
        )
        db.add(grievance)
        try:
            db.flush()
            break
        except IntegrityError:
            db.rollback()
            grievance = None
    if grievance is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not allocate a unique grievance code. Please retry."
        )

    # Initial status history entry + recoverable PENDING AIAnalysis + AuditLog in one transaction
    history = StatusHistory(
        grievance_id=grievance.id,
        actor_id=current_user.id,
        previous_status=None,
        new_status=GrievanceStatus.SUBMITTED.value,
        reason="Grievance filed by student."
    )
    pending_ai = AIAnalysis(
        grievance_id=grievance.id,
        model_name="pending",
        model_version="unknown",
        provider="pending",
        input_revision=grievance.input_revision or 1,
        stage="PENDING",
        extracted_json={},
        scoring_breakdown=initial_mcdm.to_dict(),
        classification_confidence=0.0,
        status="PENDING",
    )
    from app.services.audit_service import record_audit_log
    db.add(history)
    db.add(pending_ai)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="GRIEVANCE_SUBMITTED",
        entity_type="grievance",
        entity_id=grievance.id,
        metadata_json={
            "grievance_code": grievance.grievance_code,
            "priority": grievance.priority,
            "is_anonymous": grievance.is_anonymous,
        },
    )
    db.commit()
    db.refresh(grievance)

    # Enqueue background AI triage
    background_tasks.add_task(process_grievance_ai_sync, grievance.id)

    return map_grievance_to_response(grievance, current_user)


@router.get("", response_model=GrievanceListResponse)
def list_grievances(
    status_filter: Optional[str] = Query(None, alias="status", max_length=40),
    priority_filter: Optional[str] = Query(None, alias="priority", max_length=40),
    department_id: Optional[uuid.UUID] = Query(None),
    category_id: Optional[uuid.UUID] = Query(None),
    search: Optional[str] = Query(None, max_length=200),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user)
) -> Any:
    """
    List grievances with role-based visibility scoping, search, and filters.
    """
    query = db.query(Grievance)
    role = current_user.role.name.lower() if current_user.role else "student"

    # Object-level access scoping
    if role == RoleEnum.STUDENT.value:
        query = query.filter(Grievance.student_id == current_user.id)
    elif role == RoleEnum.AUTHORITY.value:
        if current_user.department_id:
            query = query.filter(
                or_(
                    Grievance.assigned_department_id == current_user.department_id,
                    Grievance.assigned_authority_id == current_user.id,
                    (Grievance.assigned_department_id.is_(None) & Grievance.assigned_authority_id.is_(None)),
                )
            )
        else:
            query = query.filter(
                or_(
                    Grievance.assigned_authority_id == current_user.id,
                    (Grievance.assigned_department_id.is_(None) & Grievance.assigned_authority_id.is_(None)),
                )
            )

    # Filters
    if status_filter:
        query = query.filter(Grievance.status == status_filter.upper().strip())
    if priority_filter:
        query = query.filter(Grievance.priority == priority_filter.upper().strip())
    if department_id:
        query = query.filter(Grievance.assigned_department_id == department_id)
    if category_id:
        query = query.filter(Grievance.category_id == category_id)
    if search and search.strip():
        escaped = escape_like_pattern(search.strip())
        search_fmt = f"%{escaped}%"
        query = query.filter(
            or_(
                Grievance.title.ilike(search_fmt, escape="\\"),
                Grievance.description.ilike(search_fmt, escape="\\"),
                Grievance.grievance_code.ilike(search_fmt, escape="\\")
            )
        )

    total = query.count()
    items = query.order_by(desc(Grievance.created_at)).offset((page - 1) * page_size).limit(page_size).all()

    return GrievanceListResponse(
        total=total,
        items=[map_grievance_to_response(g, current_user) for g in items],
        page=page,
        page_size=page_size
    )


@router.get("/sla-policy")
def get_sla_policy_catalog(
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """Return centralized SLA tiers distinguishing resolution deadlines vs proposed response targets."""
    return get_authoritative_sla_catalog(db)


@router.post(
    "/triage-preview",
    response_model=TriagePreviewResponse,
    dependencies=[Depends(enforce_rate_limit("triage_preview", limit=15, window_seconds=60))],
)
async def preview_grievance_triage(
    payload: TriagePreviewRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """
    Honest draft triage preview endpoint:
    - use_ai=False returns deterministic rule-based MCDM suggestions immediately.
    - use_ai=True invokes Ollama llama3 with graceful rule fallback if offline.
    """
    from app.ai.ai_service import ai_client, sanitize_text_input
    from app.rules.routing import resolve_department_routing_detailed

    cat_name = None
    if payload.category_id:
        cat_obj = db.query(Category).filter(Category.id == payload.category_id).first()
        if cat_obj:
            cat_name = cat_obj.name

    combined_text = f"{payload.title or ''} {payload.description}".strip()
    det_mcdm = evaluate_deterministic_mcdm(text=combined_text, category_name=cat_name)

    def _dept_name(dept_id) -> str:
        if not dept_id:
            return "Human Triage Review Queue"
        d = db.query(Department).filter(Department.id == dept_id).first()
        return d.name if d else "Assigned Department"

    if not payload.use_ai:
        dept_id, _, route_reason = resolve_department_routing_detailed(
            db=db,
            category_id=payload.category_id,
            category_name=cat_name or "Estate & Campus Facilities",
        )
        return TriagePreviewResponse(
            mode="rule_based_preliminary",
            is_real_ai=False,
            provider="deterministic_rules",
            model_name=None,
            fallback=False,
            category=cat_name or "Pending AI Classification",
            subcategory=None,
            recommended_department=_dept_name(dept_id),
            routing_reason=f"Preliminary rule-based suggestion ({route_reason}). Full AI triage runs after submission.",
            priority=det_mcdm.priority.value,
            priority_reasons=det_mcdm.reasons,
            scoring_breakdown=det_mcdm.to_dict(),
            confidence=0.0,
            issue_summary=sanitize_text_input(payload.description, max_length=160),
            safety_signal=det_mcdm.priority.value == "CRITICAL",
        )

    nlu = await ai_client.analyze_grievance(text=combined_text, location=payload.location)
    is_fallback = bool(nlu.get("fallback"))
    if is_fallback:
        dept_id, _, route_reason = resolve_department_routing_detailed(
            db=db,
            category_id=payload.category_id,
            category_name=cat_name,
        )
        return TriagePreviewResponse(
            mode="rule_fallback",
            is_real_ai=False,
            provider=str(nlu.get("provider") or "unavailable"),
            model_name=nlu.get("model_name"),
            fallback=True,
            fallback_reason=str(nlu.get("fallback_reason") or "model_unavailable"),
            category=cat_name or "Other",
            subcategory=None,
            recommended_department=_dept_name(dept_id),
            routing_reason=f"AI preview unavailable; preliminary rule suggestion applied ({route_reason}).",
            priority=det_mcdm.priority.value,
            priority_reasons=det_mcdm.reasons,
            scoring_breakdown=det_mcdm.to_dict(),
            confidence=0.0,
            issue_summary=sanitize_text_input(payload.description, max_length=160),
            safety_signal=det_mcdm.priority.value == "CRITICAL",
        )

    has_numeric = any(
        nlu.get(k) is not None
        for k in ("severity_score", "urgency_score", "impact_score", "safety_risk_score")
    )
    if has_numeric:
        scored = score_priority(
            severity=nlu.get("severity_score"),
            urgency=nlu.get("urgency_score"),
            impact=nlu.get("impact_score"),
            safety_risk=nlu.get("safety_risk_score"),
            text=combined_text,
            safety_signal=bool(nlu.get("safety_signal", False)),
        )
    else:
        scored = det_mcdm

    resolved_cat = cat_name or str(nlu.get("category") or "Other")
    dept_id, _, route_reason = resolve_department_routing_detailed(
        db=db,
        category_id=payload.category_id,
        category_name=resolved_cat,
    )
    return TriagePreviewResponse(
        mode="ollama_live",
        is_real_ai=True,
        provider=str(nlu.get("provider") or "ollama"),
        model_name=str(nlu.get("model_name") or "llama3"),
        fallback=False,
        category=resolved_cat,
        subcategory=nlu.get("subcategory"),
        recommended_department=_dept_name(dept_id),
        routing_reason=route_reason,
        priority=scored.priority.value,
        priority_reasons=scored.reasons,
        scoring_breakdown=scored.to_dict(),
        confidence=float(nlu.get("confidence") or 0.0),
        issue_summary=str(nlu.get("issue_summary") or sanitize_text_input(payload.description, max_length=160)),
        safety_signal=bool(nlu.get("safety_signal", False)) or scored.priority.value == "CRITICAL",
    )


@router.get("/{id}", response_model=GrievanceResponse)
def get_grievance_by_id(
    id: uuid.UUID,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user)
) -> Any:
    """
    Fetch complete grievance details with object-level authorization checks.
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(
        grievance,
        current_user,
        student_detail="You are not authorized to view this grievance.",
    )

    return map_grievance_to_response(grievance, current_user)


@router.post("/{id}/status", response_model=GrievanceResponse)
def update_grievance_status(
    id: uuid.UUID,
    status_in: StatusUpdate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user)
) -> Any:
    """
    Execute a verified state machine status transition with reason logging.
    """
    grievance = transition_grievance_status(
        db=db,
        grievance_id=id,
        new_status=status_in.status.value,
        current_user=current_user,
        reason=status_in.reason
    )
    return map_grievance_to_response(grievance, current_user)


@router.post("/{id}/assign", response_model=GrievanceResponse)
def assign_grievance(
    id: uuid.UUID,
    assign_in: AssignmentUpdate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"]))
) -> Any:
    """
    Assign grievance to a specific authority user and department.
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(grievance, current_user)

    assignee = db.query(User).filter(User.id == assign_in.assigned_to_user_id).first()
    if not assignee or not assignee.is_active:
        raise HTTPException(status_code=404, detail="Assigned user not found.")

    assignee_role = assignee.role.name.lower() if assignee.role else ""
    if assignee_role not in {RoleEnum.AUTHORITY.value, RoleEnum.ADMIN.value}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Grievances can only be assigned to active authority or admin users.",
        )

    final_dept_id = assign_in.department_id or grievance.assigned_department_id or assignee.department_id
    if final_dept_id:
        target_dept = db.query(Department).filter(Department.id == final_dept_id, Department.is_active == True).first()
        if not target_dept:
            raise HTTPException(status_code=404, detail="Target department not found or inactive.")
        if assignee.department_id and assignee.department_id != final_dept_id and assignee_role != RoleEnum.ADMIN.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assigned user does not belong to the target department.",
            )
        caller_role = deps.get_user_role(current_user)
        if caller_role == RoleEnum.AUTHORITY.value and current_user.department_id and final_dept_id != current_user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Authorities cannot transfer cases to another department.",
            )

    grievance.assigned_authority_id = assignee.id
    if final_dept_id:
        grievance.assigned_department_id = final_dept_id

    old_status = grievance.status
    # Auto-transition from SUBMITTED / PENDING_REVIEW to ASSIGNED
    if old_status in [GrievanceStatus.SUBMITTED.value, GrievanceStatus.PENDING_REVIEW.value]:
        grievance.status = GrievanceStatus.ASSIGNED.value
        history_entry = StatusHistory(
            grievance_id=grievance.id,
            actor_id=current_user.id,
            previous_status=old_status,
            new_status=GrievanceStatus.ASSIGNED.value,
            reason=f"Assigned to {assignee.full_name}" + (f": {assign_in.notes}" if assign_in.notes else "")
        )
        db.add(history_entry)

    # Record assignment & audit in one transaction
    assignment = GrievanceAssignment(
        grievance_id=grievance.id,
        assigned_to=assignee.id,
        assigned_by=current_user.id,
        reason=assign_in.notes
    )
    db.add(assignment)
    from app.services.audit_service import record_audit_log
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="GRIEVANCE_ASSIGNED",
        entity_type="grievance",
        entity_id=grievance.id,
        metadata_json={
            "assigned_to": str(assignee.id),
            "department_id": str(final_dept_id) if final_dept_id else None,
            "notes": assign_in.notes,
        },
    )
    db.commit()
    db.refresh(grievance)

    return map_grievance_to_response(grievance, current_user)


@router.patch("/{id}/triage-correction", response_model=GrievanceResponse)
def apply_triage_correction(
    id: uuid.UUID,
    payload: TriageCorrectionRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Role-restricted staff correction of category, subcategory, priority, department, and assignee.
    Records human_reviewed_at, increments input_revision, and prevents background AI overwrites.
    """
    from datetime import timezone
    from app.models import AuditLog

    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(grievance, current_user)

    if payload.expected_revision is not None and (grievance.input_revision or 1) != payload.expected_revision:
        raise HTTPException(status_code=409, detail="Grievance was modified concurrently; refresh and retry.")

    changed_fields = {}
    if payload.category_id is not None:
        cat = db.query(Category).filter(Category.id == payload.category_id, Category.is_active == True).first()
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found or inactive.")
        changed_fields["category_id"] = {"old": str(grievance.category_id), "new": str(cat.id)}
        grievance.category_id = cat.id

    if payload.subcategory_id is not None:
        sub = db.query(Subcategory).filter(Subcategory.id == payload.subcategory_id).first()
        if not sub:
            raise HTTPException(status_code=404, detail="Subcategory not found.")
        eff_cat = payload.category_id or grievance.category_id
        if eff_cat and sub.category_id != eff_cat:
            raise HTTPException(status_code=400, detail="Subcategory does not belong to target category.")
        changed_fields["subcategory_id"] = {"old": str(grievance.subcategory_id), "new": str(sub.id)}
        grievance.subcategory_id = sub.id

    if payload.priority is not None and payload.priority != grievance.priority:
        changed_fields["priority"] = {"old": grievance.priority, "new": payload.priority}
        grievance.priority = payload.priority
        grievance.priority_reasons = [f"Officer correction: {payload.reason.strip()}"]
        t_resp, t_res, snap = calculate_two_sla_deadlines(
            created_at=grievance.created_at,
            priority=grievance.priority,
            db=db,
            department_id=payload.assigned_department_id or grievance.assigned_department_id,
        )
        grievance.first_response_deadline = t_resp
        grievance.sla_deadline = t_res
        grievance.sla_policy_snapshot = snap

    final_dept_id = payload.assigned_department_id or grievance.assigned_department_id
    if payload.assigned_department_id is not None:
        dept = db.query(Department).filter(Department.id == payload.assigned_department_id, Department.is_active == True).first()
        if not dept:
            raise HTTPException(status_code=404, detail="Department not found or inactive.")
        changed_fields["assigned_department_id"] = {"old": str(grievance.assigned_department_id), "new": str(dept.id)}
        grievance.assigned_department_id = dept.id

    if payload.assigned_to_user_id is not None:
        assignee = db.query(User).filter(User.id == payload.assigned_to_user_id, User.is_active == True).first()
        if not assignee:
            raise HTTPException(status_code=404, detail="Assigned user not found or inactive.")
        assignee_role = deps.get_user_role(assignee, default="")
        if assignee_role not in {RoleEnum.AUTHORITY.value, RoleEnum.ADMIN.value}:
            raise HTTPException(status_code=400, detail="Assignee must be an active authority or admin user.")
        if final_dept_id and assignee.department_id and assignee.department_id != final_dept_id and assignee_role != RoleEnum.ADMIN.value:
            raise HTTPException(status_code=400, detail="Assignee does not belong to the target department.")
        changed_fields["assigned_authority_id"] = {"old": str(grievance.assigned_authority_id), "new": str(assignee.id)}
        grievance.assigned_authority_id = assignee.id

    grievance.human_reviewed_at = datetime.now(timezone.utc)
    grievance.human_reviewed_by = current_user.id
    grievance.input_revision = (grievance.input_revision or 1) + 1
    grievance.routing_decision = "HUMAN_OVERRIDDEN"
    grievance.routing_reason = payload.reason.strip()

    from app.services.audit_service import record_audit_log
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="GRIEVANCE_TRIAGE_CORRECTED",
        entity_type="grievance",
        entity_id=grievance.id,
        metadata_json={"changes": changed_fields, "reason": payload.reason.strip()},
    )
    db.commit()
    db.refresh(grievance)
    return map_grievance_to_response(grievance, current_user)


@router.post("/{id}/comments", response_model=CommentResponse)
def add_comment(
    id: uuid.UUID,
    comment_in: CommentCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user)
) -> Any:
    """
    Add a comment or internal note to the grievance communication thread.
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(
        grievance,
        current_user,
        student_detail="Unauthorized.",
    )

    role = current_user.role.name.lower() if current_user.role else "student"
    if role == RoleEnum.STUDENT.value and comment_in.is_internal_only:
        raise HTTPException(status_code=400, detail="Students cannot post internal-only notes.")

    comment = Comment(
        grievance_id=grievance.id,
        author_id=current_user.id,
        body=comment_in.content,
        is_internal=comment_in.is_internal_only
    )
    db.add(comment)
    # Record official first response timestamp on first student-visible staff reply
    if role in {RoleEnum.AUTHORITY.value, RoleEnum.ADMIN.value} and not comment_in.is_internal_only:
        if grievance.first_responded_at is None:
            from datetime import timezone
            grievance.first_responded_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(comment)

    return CommentResponse(
        id=comment.id,
        author_id=current_user.id,
        author_name=current_user.full_name,
        author_role=role,
        content=comment.body,
        is_internal_only=comment.is_internal,
        created_at=comment.created_at
    )


@router.post("/{id}/feedback", response_model=FeedbackResponse)
def submit_feedback(
    id: uuid.UUID,
    feedback_in: FeedbackCreate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user)
) -> Any:
    """
    Submit student satisfaction rating (1-5) and feedback for a resolved grievance.
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    if grievance.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the grievance filer can submit feedback.")

    existing_feedback = db.query(Feedback).filter(Feedback.grievance_id == grievance.id).first()
    if existing_feedback:
        raise HTTPException(status_code=400, detail="Feedback has already been submitted for this grievance.")

    feedback = Feedback(
        grievance_id=grievance.id,
        student_id=current_user.id,
        satisfaction_rating=feedback_in.rating,
        ease_of_use=feedback_in.ease_of_use,
        accessibility_rating=feedback_in.accessibility_rating,
        response_time_rating=feedback_in.response_time_rating,
        comment=feedback_in.feedback_text
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)

    return FeedbackResponse(
        id=feedback.id,
        rating=feedback.satisfaction_rating,
        ease_of_use=feedback.ease_of_use,
        accessibility_rating=feedback.accessibility_rating,
        response_time_rating=feedback.response_time_rating,
        tags=feedback_in.tags,
        feedback_text=feedback.comment,
        submitted_at=feedback.created_at
    )
