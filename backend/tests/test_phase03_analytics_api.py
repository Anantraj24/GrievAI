from datetime import datetime, timedelta, timezone
from app.models import Department, Grievance, InstitutionalIssue, User


def _token(client, email: str) -> str:
    return client.post("/api/v1/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def test_admin_analytics_daily_dept_speed_workload_and_clusters(client, db_session):
    admin_headers = {"Authorization": f"Bearer {_token(client, 'admin1@example.com')}"}
    student = db_session.query(User).filter(User.email == "student1@example.com").first()
    dept1 = db_session.query(Department).first()
    dept2 = Department(name="IT Infrastructure", description="IT", is_active=True)
    db_session.add(dept2)
    db_session.flush()

    now = datetime.now(timezone.utc)
    day1 = now - timedelta(days=2)
    day2 = now - timedelta(days=1)

    # Dept1: 1 resolved in 4h, 1 pending & overdue
    db_session.add(
        Grievance(
            grievance_code="GRV-P3-D1A",
            student_id=student.id,
            assigned_department_id=dept1.id,
            title="Resolved 4h",
            description="Water tap fixed",
            status="RESOLVED",
            priority="HIGH",
            created_at=day1,
            resolved_at=day1 + timedelta(hours=4),
            sla_deadline=day1 + timedelta(hours=24),
        )
    )
    db_session.add(
        Grievance(
            grievance_code="GRV-P3-D1B",
            student_id=student.id,
            assigned_department_id=dept1.id,
            title="Overdue open",
            description="Leak still open",
            status="ASSIGNED",
            priority="CRITICAL",
            created_at=day2,
            sla_deadline=day2 + timedelta(hours=12),  # already past now
        )
    )
    # Dept2: 1 resolved in 10h
    db_session.add(
        Grievance(
            grievance_code="GRV-P3-D2A",
            student_id=student.id,
            assigned_department_id=dept2.id,
            title="WiFi resolved 10h",
            description="AP fixed",
            status="RESOLVED",
            priority="MEDIUM",
            created_at=day2,
            resolved_at=day2 + timedelta(hours=10),
            sla_deadline=day2 + timedelta(hours=48),
        )
    )
    db_session.add(
        InstitutionalIssue(
            title="Hostel Water Outage Cluster",
            status="UNDER_INVESTIGATION",
            related_grievance_count=4,
            distinct_reporters_count=3,
            last_reported_at=now,
        )
    )
    db_session.commit()

    res = client.get("/api/v1/analytics/dashboard?period=7d", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 3
    assert body["pending_count"] == 1
    assert body["overdue_count"] == 1
    assert body["resolved_count"] == 2
    assert body["resolution_rate_percent"] == 66.67
    assert body["mean_resolution_time_hours"] == 7.0
    assert body["clusters_count"] == 1
    assert len(body["daily_series"]) >= 7
    assert sum(d["submitted"] for d in body["daily_series"]) == 3
    assert sum(d["resolved"] for d in body["daily_series"]) == 2

    by_dept = {d["department"]: d for d in body["department_metrics"]}
    assert by_dept[dept1.name]["avg_resolution_hours"] == 4.0
    assert by_dept[dept1.name]["pending_count"] == 1
    assert by_dept[dept1.name]["overdue_count"] == 1
    assert by_dept["IT Infrastructure"]["avg_resolution_hours"] == 10.0
    assert by_dept["IT Infrastructure"]["resolution_rate_percent"] == 100.0
