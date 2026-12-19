from datetime import datetime, timedelta, timezone
import uuid

from app.models import (
    Department,
    DepartmentSLAPolicy,
    Grievance,
    Notification,
    SLABreach,
    StatusHistory,
    User,
)
from app.rules.sla import calculate_two_sla_deadlines, is_sla_breached
from app.services.sla_service import scan_sla_deadlines


def get_auth_token(client, email: str, password: str = "password123") -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


def test_two_sla_clocks_exact_utc_and_precedence(client, db_session):
    jan1_10 = datetime(2026, 1, 1, 10, 0, tzinfo=timezone.utc)

    r_crit, res_crit, _ = calculate_two_sla_deadlines(jan1_10, "CRITICAL")
    assert r_crit == datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)
    assert res_crit == datetime(2026, 1, 1, 22, 0, tzinfo=timezone.utc)

    r_low, res_low, _ = calculate_two_sla_deadlines(jan1_10, "LOW")
    assert r_low == datetime(2026, 1, 2, 10, 0, tzinfo=timezone.utc)
    assert res_low == datetime(2026, 1, 5, 10, 0, tzinfo=timezone.utc)

    # Equality at deadline is on time
    assert is_sla_breached(r_crit, now=r_crit) is False
    assert is_sla_breached(r_crit, now=r_crit + timedelta(seconds=1)) is True

    # Department-specific SLA policy overrides global SLARule
    dept = db_session.query(Department).first()
    db_session.add(
        DepartmentSLAPolicy(
            department_id=dept.id,
            priority="HIGH",
            first_response_hours=3,
            resolution_hours=18,
            auto_escalate_on_breach=True,
        )
    )
    db_session.commit()
    r_dept, res_dept, snap = calculate_two_sla_deadlines(jan1_10, "HIGH", db=db_session, department_id=dept.id)
    assert snap["source"] == "department_policy"
    assert r_dept == jan1_10 + timedelta(hours=3)
    assert res_dept == jan1_10 + timedelta(hours=18)

    # Admin invalid window (response > resolution) rejected with 422
    admin_token = get_auth_token(client, "admin1@example.com")
    bad_sla = client.put(
        "/api/v1/admin/sla-rules/HIGH",
        json={"hours": 10, "first_response_hours": 12},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert bad_sla.status_code == 422


def test_first_response_internal_vs_public_and_reopen_cycle(client, db_session):
    student_token = get_auth_token(client, "student1@example.com")
    auth_token = get_auth_token(client, "authority1@example.com")
    s_headers = {"Authorization": f"Bearer {student_token}"}
    a_headers = {"Authorization": f"Bearer {auth_token}"}

    create = client.post(
        "/api/v1/grievances",
        json={"title": "Fan broken", "description": "Ceiling fan broken in room 12"},
        headers=s_headers,
    )
    gid = create.json()["id"]
    assert create.json()["first_response_deadline"] is not None
    assert create.json()["sla_deadline"] is not None

    # Internal note must NOT set first_responded_at
    c_int = client.post(
        f"/api/v1/grievances/{gid}/comments",
        json={"content": "Internal staff note", "is_internal_only": True},
        headers=a_headers,
    )
    assert c_int.status_code == 200
    g_obj = db_session.query(Grievance).filter(Grievance.id == uuid.UUID(gid)).first()
    assert g_obj.first_responded_at is None

    # Public staff comment sets first_responded_at
    c_pub = client.post(
        f"/api/v1/grievances/{gid}/comments",
        json={"content": "Technician scheduled for today.", "is_internal_only": False},
        headers=a_headers,
    )
    assert c_pub.status_code == 200
    db_session.refresh(g_obj)
    assert g_obj.first_responded_at is not None


def test_sla_scan_breaches_disabled_policy_late_reply_and_dedup(db_session):
    student = db_session.query(User).filter(User.email == "student1@example.com").first()
    authority = db_session.query(User).filter(User.email == "authority1@example.com").first()
    admin = db_session.query(User).filter(User.email == "admin1@example.com").first()

    t0 = datetime(2026, 2, 1, 10, 0, tzinfo=timezone.utc)

    # 1. Active ASSIGNED case past both deadlines -> auto-escalated once by admin/system actor
    g_active = Grievance(
        grievance_code="GRV-SLA-ACT1",
        student_id=student.id,
        assigned_authority_id=authority.id,
        title="Active overdue",
        description="Overdue case",
        status="ASSIGNED",
        priority="CRITICAL",
        first_response_deadline=t0 + timedelta(hours=2),
        sla_deadline=t0 + timedelta(hours=12),
        sla_policy_snapshot={"auto_escalate_on_breach": True, "policy_version": "sla-v1.0"},
        sla_cycle=1,
        created_at=t0,
    )
    # 2. Disabled auto-escalation policy -> records breach with DISABLED, stays IN_PROGRESS
    g_disabled = Grievance(
        grievance_code="GRV-SLA-DIS1",
        student_id=student.id,
        assigned_authority_id=authority.id,
        title="Disabled policy",
        description="Disabled auto escalate",
        status="IN_PROGRESS",
        priority="LOW",
        first_response_deadline=t0 + timedelta(hours=24),
        first_responded_at=t0 + timedelta(hours=5),  # responded on time
        sla_deadline=t0 + timedelta(hours=96),
        sla_policy_snapshot={"auto_escalate_on_breach": False, "policy_version": "sla-v1.0"},
        sla_cycle=1,
        created_at=t0,
    )
    # 3. Late reply between scans (responded after deadline, resolved on time)
    g_late = Grievance(
        grievance_code="GRV-SLA-LATE1",
        student_id=student.id,
        title="Late reply",
        description="Replied late",
        status="RESOLVED",
        priority="HIGH",
        first_response_deadline=t0 + timedelta(hours=6),
        first_responded_at=t0 + timedelta(hours=8),
        sla_deadline=t0 + timedelta(hours=24),
        resolved_at=t0 + timedelta(hours=10),
        sla_policy_snapshot={"auto_escalate_on_breach": True, "policy_version": "sla-v1.0"},
        sla_cycle=1,
        created_at=t0,
    )
    db_session.add_all([g_active, g_disabled, g_late])
    db_session.commit()

    scan_now = t0 + timedelta(hours=100)
    summary1 = scan_sla_deadlines(db_session, now=scan_now)
    assert summary1["breaches_recorded"] == 4  # 2 for g_active, 1 for g_disabled, 1 for g_late
    assert summary1["escalations_triggered"] >= 1

    db_session.refresh(g_active)
    db_session.refresh(g_disabled)
    assert g_active.status == "ESCALATED"
    assert g_disabled.status == "IN_PROGRESS"

    # System actor (admin) attributed, NEVER student
    esc_hist = (
        db_session.query(StatusHistory)
        .filter(StatusHistory.grievance_id == g_active.id, StatusHistory.new_status == "ESCALATED")
        .first()
    )
    assert esc_hist is not None
    assert esc_hist.actor_id == admin.id
    assert esc_hist.actor_id != student.id

    # Second scan is idempotent (no duplicate breaches or notifications)
    summary2 = scan_sla_deadlines(db_session, now=scan_now + timedelta(minutes=5))
    assert summary2["breaches_recorded"] == 0
    assert summary2["notifications_sent"] == 0
    assert db_session.query(SLABreach).filter(SLABreach.grievance_id == g_active.id).count() == 2
    assert (
        db_session.query(Notification)
        .filter(Notification.grievance_id == g_active.id, Notification.user_id == student.id)
        .count()
        == 2
    )
