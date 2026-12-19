from datetime import datetime, timezone
import uuid
from unittest.mock import AsyncMock

import pytest

from app.core.security import get_password_hash
from app.models import (
    AIAnalysis,
    Category,
    Department,
    Grievance,
    InstitutionalIssue,
    Notification,
    Role,
    RoutingRule,
    User,
    WorkerRun,
)
from app.services.institutional_service import discover_recurring_issues
from app.services.routing_service import apply_routing
from app.worker import run_worker_cycle


def get_auth_token(client, email: str, password: str = "password123") -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


def _seed_routing_case(db_session, *, confidence: float, fallback: bool = False, safety_signal: bool = False, cat_name: str = "Estate & Campus Facilities"):
    student = db_session.query(User).filter(User.email == "student1@example.com").first()
    g = Grievance(
        grievance_code=f"GRV-R-{uuid.uuid4().hex[:6].upper()}",
        student_id=student.id,
        title="Test routing case",
        description="Water leakage in hostel room",
        status="SUBMITTED",
        priority="MEDIUM",
    )
    db_session.add(g)
    db_session.flush()
    ai = AIAnalysis(
        grievance_id=g.id,
        model_name="llama3",
        provider="ollama",
        extracted_json={"category": cat_name, "fallback": fallback, "safety_signal": safety_signal},
        classification_confidence=confidence,
        priority_signals={"safety_signal": safety_signal, "essential_service_signal": False, "affected_scope": "Individual"},
        status="LOW_CONFIDENCE" if fallback else "COMPLETED",
    )
    db_session.add(ai)
    db_session.commit()
    return g


def test_confidence_gate_boundaries_and_safety_alert(client, db_session):
    admin_token = get_auth_token(client, "admin1@example.com")
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # 0.79 -> PENDING_REVIEW, no binding department
    g79 = _seed_routing_case(db_session, confidence=0.79)
    apply_routing(db_session, g79.id)
    db_session.refresh(g79)
    assert g79.status == "PENDING_REVIEW"
    assert g79.assigned_department_id is None
    assert g79.routing_decision == "PENDING_REVIEW"

    # 0.80 -> AUTO_ROUTED
    g80 = _seed_routing_case(db_session, confidence=0.80)
    apply_routing(db_session, g80.id)
    db_session.refresh(g80)
    assert g80.assigned_department_id is not None
    assert g80.routing_decision == "AUTO_ROUTED"

    # 0.81 -> AUTO_ROUTED
    g81 = _seed_routing_case(db_session, confidence=0.81)
    apply_routing(db_session, g81.id)
    db_session.refresh(g81)
    assert g81.assigned_department_id is not None
    assert g81.routing_decision == "AUTO_ROUTED"

    # Safety case at zero confidence / fallback -> CRITICAL + PENDING_REVIEW + immediate SAFETY_ALERT
    gsafe = _seed_routing_case(db_session, confidence=0.0, fallback=True, safety_signal=True)
    apply_routing(db_session, gsafe.id)
    db_session.refresh(gsafe)
    assert gsafe.priority == "CRITICAL"
    assert gsafe.status == "PENDING_REVIEW"
    alert = db_session.query(Notification).filter(
        Notification.grievance_id == gsafe.id,
        Notification.event_type == "SAFETY_ALERT",
    ).first()
    assert alert is not None

    # Admin updates threshold to 85% -> persisted and converts once
    upd = client.put(
        "/api/v1/admin/settings/routing-confidence",
        json={"threshold_percent": 85},
        headers=admin_headers,
    )
    assert upd.status_code == 200
    assert upd.json()["confidence_threshold"] == 0.85

    g82 = _seed_routing_case(db_session, confidence=0.82)
    apply_routing(db_session, g82.id)
    db_session.refresh(g82)
    assert g82.status == "PENDING_REVIEW"


def test_triage_correction_and_inactive_department_guard(client, db_session):
    auth_token = get_auth_token(client, "authority1@example.com")
    auth_headers = {"Authorization": f"Bearer {auth_token}"}
    student = db_session.query(User).filter(User.email == "student1@example.com").first()
    dept = db_session.query(Department).first()

    # Inactive department should not be auto-routed
    inactive_dept = Department(name="Closed Dept", description="Inactive", is_active=False)
    db_session.add(inactive_dept)
    db_session.flush()
    unmapped_cat = Category(name="Closed Dept Category", is_active=True)
    db_session.add(unmapped_cat)
    db_session.flush()
    db_session.add(RoutingRule(category_id=unmapped_cat.id, department_id=inactive_dept.id, priority=10))
    db_session.commit()

    g_inact = _seed_routing_case(db_session, confidence=0.95, cat_name="Closed Dept Category")
    apply_routing(db_session, g_inact.id)
    db_session.refresh(g_inact)
    assert g_inact.assigned_department_id is None
    assert g_inact.status == "PENDING_REVIEW"

    # Triage correction rejects student assignee
    bad_corr = client.patch(
        f"/api/v1/grievances/{g_inact.id}/triage-correction",
        json={"assigned_to_user_id": str(student.id), "reason": "Assigning student test"},
        headers=auth_headers,
    )
    assert bad_corr.status_code == 400

    # Valid officer correction
    good_corr = client.patch(
        f"/api/v1/grievances/{g_inact.id}/triage-correction",
        json={
            "priority": "HIGH",
            "assigned_department_id": str(dept.id),
            "reason": "Verified facilities issue",
        },
        headers=auth_headers,
    )
    assert good_corr.status_code == 200
    assert good_corr.json()["priority"] == "HIGH"
    assert good_corr.json()["routing_decision"] == "HUMAN_OVERRIDDEN"


@pytest.mark.asyncio
async def test_clustering_and_worker_idempotency(db_session, monkeypatch):
    from app.ai import ai_service

    # Empty dataset does not crash
    empty_res = await discover_recurring_issues(db_session)
    assert empty_res["clusters_found"] == 0

    # Failed AI summarizer does not crash
    monkeypatch.setattr(ai_service.ai_client, "_generate", AsyncMock(side_effect=RuntimeError("LLM offline")))

    student_role = db_session.query(Role).filter(Role.name == "student").first()
    cat = db_session.query(Category).first()
    s1 = db_session.query(User).filter(User.email == "student1@example.com").first()
    s2 = User(email="s2_cluster@example.com", password_hash=get_password_hash("password123"), full_name="S2", role_id=student_role.id, is_active=True)
    db_session.add(s2)
    db_session.flush()

    now = datetime.now(timezone.utc)
    # 3 near-identical reports in Block A (2 distinct reporters)
    for idx, stu in enumerate([s1, s2, s1]):
        db_session.add(
            Grievance(
                grievance_code=f"GRV-CLU-A{idx}",
                student_id=stu.id,
                category_id=cat.id,
                title="Hostel Block A water supply outage",
                description="No drinking water supply in Hostel Block A taps since morning.",
                location="Hostel Block A",
                status="SUBMITTED",
                priority="HIGH",
                created_at=now,
            )
        )
    # 1 noise in Block A
    db_session.add(
        Grievance(
            grievance_code="GRV-CLU-NOISE",
            student_id=s1.id,
            category_id=cat.id,
            title="Broken study chair",
            description="Wooden chair leg cracked in reading room.",
            location="Hostel Block A",
            status="SUBMITTED",
            priority="LOW",
            created_at=now,
        )
    )
    # 1 report in Block B (must remain distinct)
    db_session.add(
        Grievance(
            grievance_code="GRV-CLU-B1",
            student_id=s2.id,
            category_id=cat.id,
            title="Hostel Block B water supply outage",
            description="No drinking water supply in Hostel Block B taps since morning.",
            location="Hostel Block B",
            status="SUBMITTED",
            priority="HIGH",
            created_at=now,
        )
    )
    db_session.commit()

    res1 = await discover_recurring_issues(db_session, eps=0.35, min_samples=3, window_end=now)
    assert res1["clusters_found"] == 1
    assert res1["created"] == 1

    issues = db_session.query(InstitutionalIssue).all()
    assert len(issues) == 1
    assert issues[0].related_grievance_count == 3
    assert issues[0].distinct_reporters_count == 2

    # Second run reconciles without multiplying issues
    res2 = await discover_recurring_issues(db_session, eps=0.35, min_samples=3, window_end=now)
    assert res2["created"] == 0
    assert db_session.query(InstitutionalIssue).count() == 1

    # Worker lock prevents concurrent duplicate run
    db_session.add(WorkerRun(job_name="clustering", status="RUNNING", started_at=now))
    db_session.commit()
    locked_res = await run_worker_cycle(db_factory=lambda: db_session, jobs=("clustering",), now=now)
    assert locked_res["clustering"]["status"] == "SKIPPED_LOCKED"
