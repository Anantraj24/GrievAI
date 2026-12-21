import uuid
from typing import Any, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, or_

from app.api import deps
from app.core.rate_limit import escape_like_pattern
from app.models import (
    User,
    Role,
    Department,
    Category,
    Subcategory,
    SLARule,
    InstitutionalIssue,
)
from app.core import security
from app.schemas.enums import PriorityLevel
from app.schemas.auth import UserResponse, UserCreate, UserUpdate
from app.schemas.admin import (
    DepartmentCreate,
    DepartmentUpdate,
    DepartmentResponse,
    CategoryCreate,
    CategoryResponse,
    SubcategoryCreate,
    SubcategoryResponse,
    SLARuleUpdate,
    SLARuleResponse,
    InstitutionalIssueResponse,
    InstitutionalIssueMemberResponse
)

router = APIRouter(dependencies=[Depends(deps.require_role(["admin"]))])

# ----------------------------------------------------------------------
# 1. User Management
# ----------------------------------------------------------------------

@router.get("/users", response_model=List[UserResponse])
def list_users(
    role: Optional[str] = Query(None, max_length=32),
    department_id: Optional[uuid.UUID] = None,
    search: Optional[str] = Query(None, max_length=200),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(deps.get_db)
) -> Any:
    """List users with filtering, safe LIKE search, and bounded pagination."""
    query = db.query(User)
    if role:
        query = query.join(User.role).filter(Role.name.ilike(role.strip()))
    if department_id:
        query = query.filter(User.department_id == department_id)
    if search and search.strip():
        escaped = escape_like_pattern(search.strip())
        search_fmt = f"%{escaped}%"
        query = query.filter(
            or_(
                User.full_name.ilike(search_fmt, escape="\\"),
                User.email.ilike(search_fmt, escape="\\"),
            )
        )
    users = query.order_by(desc(User.created_at)).offset(offset).limit(limit).all()
    return [deps.build_user_response(u) for u in users]

@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    user_in: UserCreate,
    db: Session = Depends(deps.get_db)
) -> Any:
    """Create a new user (Staff/Authority/Student) via Admin Center."""
    norm_email = user_in.email.strip().lower()
    existing = db.query(User).filter(func.lower(User.email) == norm_email).first()
    if existing:
        raise HTTPException(status_code=400, detail="User with this email already exists.")

    role = None
    if user_in.role_id:
        role = db.query(Role).filter(Role.id == user_in.role_id).first()
    elif user_in.role:
        role = db.query(Role).filter(Role.name.ilike(user_in.role.strip())).first()
    if not role:
        raise HTTPException(status_code=404, detail="Specified role could not be resolved.")

    if user_in.department_id:
        dept = db.query(Department).filter(Department.id == user_in.department_id).first()
        if not dept:
            raise HTTPException(status_code=404, detail="Specified department not found.")

    user = User(
        email=norm_email,
        full_name=user_in.full_name.strip(),
        password_hash=security.get_password_hash(user_in.password),
        role_id=role.id,
        department_id=user_in.department_id,
        is_active=True
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return deps.build_user_response(user)

@router.put("/users/{id}", response_model=UserResponse)
def update_user(
    id: uuid.UUID,
    user_in: UserUpdate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["admin"])),
) -> Any:
    """Update user profile or status."""
    user = db.query(User).filter(User.id == id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if user_in.is_active is False and user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")

    if user_in.department_id is not None:
        dept = db.query(Department).filter(Department.id == user_in.department_id).first()
        if not dept:
            raise HTTPException(status_code=404, detail="Specified department not found.")
        user.department_id = user_in.department_id

    if user_in.full_name is not None:
        user.full_name = user_in.full_name.strip()
    if user_in.avatar_url is not None:
        user.avatar_url = user_in.avatar_url
    if user_in.is_active is not None:
        user.is_active = user_in.is_active

    db.commit()
    db.refresh(user)

    return deps.build_user_response(user)

@router.delete("/users/{id}", response_model=dict)
def deactivate_user(
    id: uuid.UUID,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["admin"])),
) -> Any:
    """Deactivate a user account."""
    if id == current_user.id:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")
    user = db.query(User).filter(User.id == id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.is_active = False
    db.commit()
    return {"message": "User deactivated successfully.", "id": str(id)}

# ----------------------------------------------------------------------
# 2. Department Management
# ----------------------------------------------------------------------

@router.get("/departments", response_model=List[DepartmentResponse])
def list_departments(db: Session = Depends(deps.get_db)) -> Any:
    """List all departments."""
    depts = db.query(Department).order_by(Department.name.asc()).all()
    return depts

@router.post("/departments", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
def create_department(
    dept_in: DepartmentCreate,
    db: Session = Depends(deps.get_db)
) -> Any:
    """Create a new department."""
    existing = db.query(Department).filter(Department.name == dept_in.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Department with this name already exists.")

    dept = Department(
        name=dept_in.name,
        description=dept_in.description,
        is_active=dept_in.is_active
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return dept

@router.put("/departments/{id}", response_model=DepartmentResponse)
def update_department(
    id: uuid.UUID,
    dept_in: DepartmentUpdate,
    db: Session = Depends(deps.get_db)
) -> Any:
    """Update department info."""
    dept = db.query(Department).filter(Department.id == id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found.")

    if dept_in.name is not None:
        dept.name = dept_in.name
    if dept_in.description is not None:
        dept.description = dept_in.description
    if dept_in.is_active is not None:
        dept.is_active = dept_in.is_active

    db.commit()
    db.refresh(dept)
    return dept

# ----------------------------------------------------------------------
# 3. Category & Taxonomy Management
# ----------------------------------------------------------------------

@router.get("/categories", response_model=List[CategoryResponse])
def list_categories(db: Session = Depends(deps.get_db)) -> Any:
    """List all categories and nested subcategories."""
    cats = db.query(Category).order_by(Category.name.asc()).all()
    return cats

@router.post("/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    cat_in: CategoryCreate,
    db: Session = Depends(deps.get_db)
) -> Any:
    """Create a new grievance category."""
    existing = db.query(Category).filter(Category.name == cat_in.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Category with this name already exists.")

    cat = Category(
        name=cat_in.name,
        default_priority_policy=cat_in.default_priority_policy,
        is_active=cat_in.is_active
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat

@router.post("/categories/{id}/subcategories", response_model=SubcategoryResponse, status_code=status.HTTP_201_CREATED)
def create_subcategory(
    id: uuid.UUID,
    sub_in: SubcategoryCreate,
    db: Session = Depends(deps.get_db)
) -> Any:
    """Add a subcategory under a category."""
    cat = db.query(Category).filter(Category.id == id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found.")

    existing = db.query(Subcategory).filter(
        Subcategory.category_id == id,
        Subcategory.name == sub_in.name
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Subcategory already exists in this category.")

    sub = Subcategory(category_id=id, name=sub_in.name)
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return sub

# ----------------------------------------------------------------------
# 4. SLA Rules Management
# ----------------------------------------------------------------------

@router.get("/sla-rules", response_model=List[SLARuleResponse])
def list_sla_rules(db: Session = Depends(deps.get_db)) -> Any:
    """List all SLA resolution policies."""
    return db.query(SLARule).order_by(SLARule.hours.asc()).all()

@router.put("/sla-rules/{priority}", response_model=SLARuleResponse)
def update_sla_rule(
    priority: str,
    rule_in: SLARuleUpdate,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """Update or create SLA response + resolution targets for a given priority level."""
    from app.services.audit_service import record_audit_log
    from app.rules.sla import get_response_hours

    norm_p = priority.upper().strip()
    valid_priorities = {p.value for p in PriorityLevel}
    if norm_p not in valid_priorities:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid priority '{priority}'. Allowed values: {sorted(valid_priorities)}.",
        )
    rule = db.query(SLARule).filter(SLARule.priority == norm_p).first()
    if not rule:
        resp_h = rule_in.first_response_hours if rule_in.first_response_hours is not None else min(get_response_hours(norm_p), rule_in.hours)
        rule = SLARule(
            priority=norm_p,
            first_response_hours=resp_h,
            hours=rule_in.hours,
            auto_escalate_on_breach=rule_in.auto_escalate_on_breach if rule_in.auto_escalate_on_breach is not None else True,
        )
        db.add(rule)
    else:
        if rule_in.first_response_hours is not None:
            rule.first_response_hours = rule_in.first_response_hours
        elif rule.first_response_hours > rule_in.hours:
            rule.first_response_hours = rule_in.hours
        rule.hours = rule_in.hours
        if rule_in.auto_escalate_on_breach is not None:
            rule.auto_escalate_on_breach = rule_in.auto_escalate_on_breach

    db.flush()
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="SLA_RULE_UPDATED",
        entity_type="sla_rule",
        entity_id=rule.id,
        metadata_json={
            "priority": norm_p,
            "first_response_hours": rule.first_response_hours,
            "resolution_hours": rule.hours,
            "auto_escalate_on_breach": rule.auto_escalate_on_breach,
        },
    )
    db.commit()
    db.refresh(rule)
    return rule

# ----------------------------------------------------------------------
# 5. Institutional Issues Management
# ----------------------------------------------------------------------

@router.get("/institutional-issues", response_model=List[InstitutionalIssueResponse])
def list_institutional_issues(db: Session = Depends(deps.get_db)) -> Any:
    """List all detected institutional clusters."""
    issues = db.query(InstitutionalIssue).order_by(desc(InstitutionalIssue.created_at)).all()
    results = []
    for issue in issues:
        members_data = []
        for m in issue.members:
            if m.grievance:
                members_data.append(InstitutionalIssueMemberResponse(
                    grievance_id=m.grievance.id,
                    grievance_code=m.grievance.grievance_code,
                    title=m.grievance.title,
                    status=m.grievance.status,
                    added_at=m.added_at
                ))
        results.append(InstitutionalIssueResponse(
            id=issue.id,
            title=issue.title,
            category_id=issue.category_id,
            category_name=issue.category.name if issue.category else None,
            status=issue.status,
            related_grievance_count=issue.related_grievance_count or len(members_data),
            distinct_reporters_count=getattr(issue, "distinct_reporters_count", 0) or 0,
            is_reviewed=bool(getattr(issue, "is_reviewed", False)),
            needs_review_flag=bool(getattr(issue, "needs_review_flag", False)),
            affected_locations=issue.affected_locations,
            first_reported_at=issue.first_reported_at,
            last_reported_at=issue.last_reported_at,
            members=members_data,
            created_at=issue.created_at,
            updated_at=issue.updated_at
        ))
    return results


@router.post("/institutional-issues/discover")
async def trigger_issue_discovery(
    lookback_days: int = 7,
    eps: float = 0.35,
    min_samples: int = 3,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """Run one-shot TF-IDF + DBSCAN recurring issue discovery."""
    from app.services.institutional_service import discover_recurring_issues
    summary = await discover_recurring_issues(
        db, lookback_days=lookback_days, eps=eps, min_samples=min_samples
    )
    return summary


@router.patch("/institutional-issues/{issue_id}/review")
def review_institutional_issue(
    issue_id: uuid.UUID,
    payload: dict,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """Officer/admin review of an institutional cluster while keeping linked tracking IDs distinct."""
    from app.services.audit_service import record_audit_log

    issue = db.query(InstitutionalIssue).filter(InstitutionalIssue.id == issue_id).first()
    if not issue:
        raise HTTPException(status_code=404, detail="Institutional cluster not found.")

    allowed_statuses = {"UNDER_INVESTIGATION", "MITIGATION_IN_PROGRESS", "RESOLVED", "DISMISSED"}
    raw_status = str(payload.get("status") or "MITIGATION_IN_PROGRESS").upper().strip()
    if raw_status not in allowed_statuses:
        raise HTTPException(status_code=422, detail=f"Invalid cluster status. Allowed: {sorted(allowed_statuses)}")

    issue.status = raw_status
    issue.is_reviewed = True
    issue.needs_review_flag = False
    db.flush()
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="INSTITUTIONAL_ISSUE_REVIEWED",
        entity_type="institutional_issue",
        entity_id=issue.id,
        metadata_json={"status": raw_status, "notes": str(payload.get("notes") or "")[:300]},
    )
    db.commit()
    db.refresh(issue)
    return {
        "id": str(issue.id),
        "status": issue.status,
        "is_reviewed": issue.is_reviewed,
        "needs_review_flag": issue.needs_review_flag,
        "related_grievance_count": issue.related_grievance_count,
    }


@router.get("/worker-runs")
def list_worker_runs(
    limit: int = 20,
    db: Session = Depends(deps.get_db),
) -> Any:
    """Return recent background worker runs with last-success time and failure details."""
    from app.models import WorkerRun
    runs = db.query(WorkerRun).order_by(desc(WorkerRun.started_at)).limit(limit).all()
    last_success = (
        db.query(WorkerRun)
        .filter(WorkerRun.status == "SUCCESS")
        .order_by(desc(WorkerRun.finished_at))
        .first()
    )
    return {
        "last_success_at": last_success.finished_at.isoformat() if last_success and last_success.finished_at else None,
        "runs": [
            {
                "id": str(r.id),
                "job_name": r.job_name,
                "status": r.status,
                "started_at": r.started_at.isoformat() if r.started_at else None,
                "finished_at": r.finished_at.isoformat() if r.finished_at else None,
                "summary": r.summary_json,
                "error_message": r.error_message,
            }
            for r in runs
        ],
    }


@router.get("/settings/routing-confidence")
def get_routing_confidence_setting(db: Session = Depends(deps.get_db)) -> Any:
    """Return the persisted AI routing confidence threshold (ratio 0..1 and percent 0..100)."""
    from app.services.routing_service import get_routing_confidence_threshold
    threshold = get_routing_confidence_threshold(db)
    return {
        "confidence_threshold": threshold,
        "threshold_percent": round(threshold * 100, 2),
    }


@router.put("/settings/routing-confidence")
def update_routing_confidence_setting(
    payload: dict,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """Persist AI routing confidence threshold; converts UI percentage to ratio once."""
    from datetime import datetime, timezone
    from app.models import AuditLog, SystemSetting

    if "threshold_percent" in payload and payload["threshold_percent"] is not None:
        raw_pct = float(payload["threshold_percent"])
        if raw_pct < 0.0 or raw_pct > 100.0:
            raise HTTPException(status_code=422, detail="threshold_percent must be between 0 and 100.")
        threshold = raw_pct / 100.0
    elif "confidence_threshold" in payload and payload["confidence_threshold"] is not None:
        threshold = float(payload["confidence_threshold"])
        if threshold < 0.0 or threshold > 1.0:
            raise HTTPException(status_code=422, detail="confidence_threshold must be between 0.0 and 1.0.")
    else:
        raise HTTPException(status_code=422, detail="Provide confidence_threshold or threshold_percent.")

    setting = db.query(SystemSetting).filter(SystemSetting.key == "routing_confidence_threshold").first()
    old_val = setting.value_json.get("threshold") if setting and isinstance(setting.value_json, dict) else 0.80
    if setting is None:
        setting = SystemSetting(
            key="routing_confidence_threshold",
            value_json={"threshold": round(threshold, 4)},
            updated_by=current_user.id,
            updated_at=datetime.now(timezone.utc),
        )
        db.add(setting)
    else:
        setting.value_json = {"threshold": round(threshold, 4)}
        setting.updated_by = current_user.id
        setting.updated_at = datetime.now(timezone.utc)

    from app.services.audit_service import record_audit_log
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="ROUTING_CONFIDENCE_UPDATED",
        entity_type="system_setting",
        entity_id=current_user.id,
        metadata_json={"old_threshold": old_val, "new_threshold": round(threshold, 4)},
    )
    db.commit()
    return {
        "confidence_threshold": round(threshold, 4),
        "threshold_percent": round(threshold * 100, 2),
    }


@router.get("/audit-logs/verify")
def verify_audit_log_integrity(db: Session = Depends(deps.get_db)) -> Any:
    """Verify SHA-256 hash chain and HMAC integrity across all stored audit entries."""
    from app.services.audit_service import verify_audit_chain
    return verify_audit_chain(db)


@router.get("/audit-logs")
def list_audit_logs(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    action: Optional[str] = Query(None, max_length=100),
    actor_role: Optional[str] = Query(None, max_length=40),
    search: Optional[str] = Query(None, max_length=120),
    db: Session = Depends(deps.get_db),
) -> Any:
    """Paginated server-side audit log history with actor and filter metadata."""
    from app.models import AuditLog

    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action == action.strip())

    rows = query.order_by(desc(AuditLog.created_at)).all()
    filtered = []
    search_lower = search.strip().lower() if search else None
    role_lower = actor_role.strip().lower() if actor_role else None

    for row in rows:
        actor = row.actor
        resolved_role = deps.get_user_role(actor, default="system") if actor else "system"
        actor_name = actor.full_name if actor else "System"
        if role_lower and role_lower != "all" and resolved_role != role_lower:
            continue
        meta_str = str(row.metadata_json or {})
        if search_lower and not (
            search_lower in actor_name.lower()
            or search_lower in row.action.lower()
            or search_lower in str(row.entity_id).lower()
            or search_lower in meta_str.lower()
        ):
            continue
        filtered.append({
            "id": str(row.id),
            "timestamp": row.created_at.isoformat() if row.created_at else None,
            "actor_id": str(row.actor_id),
            "actor_name": actor_name,
            "actor_role": resolved_role,
            "action": row.action,
            "entity_type": row.entity_type,
            "entity_id": str(row.entity_id),
            "chain_seq": row.chain_seq,
            "entry_hash": row.entry_hash,
            "prev_hash": row.prev_hash,
            "metadata": row.metadata_json or {},
        })

    total = len(filtered)
    start = (page - 1) * page_size
    end = start + page_size
    return {
        "items": filtered[start:end],
        "total": total,
        "page": page,
        "page_size": page_size,
    }
