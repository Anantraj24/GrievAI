from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
import uuid

from app.models import Department, Grievance, GrievanceEmbedding, GrievanceRelation, Role, User
from app.core.security import get_password_hash
from app.services.duplicate_service import canonical_pair, evaluate_duplicate_candidate
from app.services.ai_tasks import _store_embedding_and_relations


def get_auth_token(client, email: str, password: str = "password123") -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


def test_duplicate_decision_contextual_cases():
    cat_id = uuid.uuid4()
    now = datetime(2026, 9, 10, 12, 0, tzinfo=timezone.utc)

    base = SimpleNamespace(
        category_id=cat_id,
        location="Hostel Block A, Room 101",
        incident_date=now,
        created_at=now,
        status="SUBMITTED",
    )

    # 1. Two hostel blocks -> RELATED with conflict
    other_block = SimpleNamespace(
        category_id=cat_id,
        location="Hostel Block B, Room 101",
        incident_date=now + timedelta(hours=2),
        created_at=now,
        status="SUBMITTED",
    )
    d_block = evaluate_duplicate_candidate(base, other_block, 0.92)
    assert d_block.proposed_relation == "RELATED"
    assert "location_block_mismatch" in d_block.conflicts

    # 2. Same room on different dates (>48h) -> RELATED
    old_date = SimpleNamespace(
        category_id=cat_id,
        location="Hostel Block A, Room 101",
        incident_date=now - timedelta(hours=72),
        created_at=now,
        status="SUBMITTED",
    )
    d_time = evaluate_duplicate_candidate(base, old_date, 0.92)
    assert d_time.proposed_relation == "RELATED"
    assert any("time_gap" in c for c in d_time.conflicts)

    # 3. Closed incident vs new one -> RELATED
    closed = SimpleNamespace(
        category_id=cat_id,
        location="Hostel Block A, Room 101",
        incident_date=now + timedelta(hours=1),
        created_at=now,
        status="CLOSED",
    )
    d_closed = evaluate_duplicate_candidate(base, closed, 0.95)
    assert d_closed.proposed_relation == "RELATED"
    assert "inactive_or_closed_status" in d_closed.conflicts

    # 4. Missing location -> RELATED
    no_loc = SimpleNamespace(
        category_id=cat_id,
        location=None,
        incident_date=now + timedelta(hours=1),
        created_at=now,
        status="SUBMITTED",
    )
    d_noloc = evaluate_duplicate_candidate(base, no_loc, 0.93)
    assert d_noloc.proposed_relation == "RELATED"
    assert "location" in d_noloc.missing_inputs

    # 5. Missing vector -> UNAVAILABLE; <0.75 -> NO_CANDIDATE
    assert evaluate_duplicate_candidate(base, base, None).outcome == "UNAVAILABLE"
    assert evaluate_duplicate_candidate(base, base, 0.74).outcome == "NO_CANDIDATE"

    # 6. Compatible high similarity -> POTENTIAL_DUPLICATE
    compat = SimpleNamespace(
        category_id=cat_id,
        location="Hostel Block A, Room 101",
        incident_date=now + timedelta(hours=4),
        created_at=now,
        status="ASSIGNED",
    )
    d_ok = evaluate_duplicate_candidate(base, compat, 0.91)
    assert d_ok.proposed_relation == "POTENTIAL_DUPLICATE"
    assert d_ok.outcome == "POTENTIAL_DUPLICATE"


def test_persistent_duplicate_review_and_auth(client, db_session):
    auth_token = get_auth_token(client, "authority1@example.com")
    auth_headers = {"Authorization": f"Bearer {auth_token}"}
    student_token = get_auth_token(client, "student1@example.com")
    student_headers = {"Authorization": f"Bearer {student_token}"}

    # Create two grievances in Estate & Campus Facilities department
    from app.models import Category
    cat = db_session.query(Category).first()
    r1 = client.post(
        "/api/v1/grievances",
        json={"title": "Pipe burst", "description": "Pipe burst in Block A Room 101", "location": "Hostel Block A, Room 101", "category_id": str(cat.id)},
        headers=student_headers,
    )
    r2 = client.post(
        "/api/v1/grievances",
        json={"title": "Water leak", "description": "Water leaking in Block A Room 101", "location": "Hostel Block A, Room 101", "category_id": str(cat.id)},
        headers=student_headers,
    )
    id_a = r1.json()["id"]
    id_b = r2.json()["id"]

    # Attach embeddings
    vec_a = [0.9] * 512 + [0.1] * 512
    vec_b = [0.89] * 512 + [0.11] * 512
    db_session.add(GrievanceEmbedding(grievance_id=uuid.UUID(id_a), embedding=vec_a, embedding_model="bge-m3"))
    db_session.add(GrievanceEmbedding(grievance_id=uuid.UUID(id_b), embedding=vec_b, embedding_model="bge-m3"))
    db_session.commit()

    # Self-link rejected
    self_res = client.post(
        f"/api/v1/grievances/{id_a}/duplicate-review",
        json={"target_id": id_a, "decision": "CONFIRMED", "reason": "Self link test"},
        headers=auth_headers,
    )
    assert self_res.status_code == 400

    # Confirm duplicate link
    conf_res = client.post(
        f"/api/v1/grievances/{id_a}/duplicate-review",
        json={"target_id": id_b, "decision": "CONFIRMED", "primary_id": id_b, "reason": "Same pipe burst"},
        headers=auth_headers,
    )
    assert conf_res.status_code == 200
    assert conf_res.json()["review_state"] == "CONFIRMED"
    assert conf_res.json()["idempotent"] is False

    # Idempotent repeat
    repeat_res = client.post(
        f"/api/v1/grievances/{id_a}/duplicate-review",
        json={"target_id": id_b, "decision": "CONFIRMED", "primary_id": id_b, "reason": "Same pipe burst"},
        headers=auth_headers,
    )
    assert repeat_res.status_code == 200
    assert repeat_res.json()["idempotent"] is True

    # Conflicting decision (REJECTED) returns 409
    conflict_res = client.post(
        f"/api/v1/grievances/{id_a}/duplicate-review",
        json={"target_id": id_b, "decision": "REJECTED", "reason": "Changed mind"},
        headers=auth_headers,
    )
    assert conflict_res.status_code == 409

    # Worker rerun does not overwrite CONFIRMED relation
    _store_embedding_and_relations(db_session, uuid.UUID(id_a), vec_a)
    db_session.commit()
    pa, pb = canonical_pair(uuid.UUID(id_a), uuid.UUID(id_b))
    rel = db_session.query(GrievanceRelation).filter(
        GrievanceRelation.grievance_id_a == pa,
        GrievanceRelation.grievance_id_b == pb,
    ).first()
    assert rel.review_state == "CONFIRMED"

    # Both cases remain open (linking != closing)
    ga = db_session.query(Grievance).filter(Grievance.id == uuid.UUID(id_a)).first()
    gb = db_session.query(Grievance).filter(Grievance.id == uuid.UUID(id_b)).first()
    assert ga.status == "SUBMITTED" and gb.status == "SUBMITTED"

    # Cross-department authority denied
    other_dept = Department(name="Finance Dept", description="Finance", is_active=True)
    db_session.add(other_dept)
    db_session.flush()
    auth_role = db_session.query(Role).filter(Role.name == "authority").first()
    other_auth = User(
        email="other_auth@example.com",
        password_hash=get_password_hash("password123"),
        full_name="Other Auth",
        role_id=auth_role.id,
        department_id=other_dept.id,
        is_active=True,
    )
    db_session.add(other_auth)
    db_session.commit()

    other_token = get_auth_token(client, "other_auth@example.com")
    denied = client.get(
        f"/api/v1/grievances/{id_a}/duplicate-evaluate",
        params={"target_id": id_b},
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert denied.status_code == 403


def test_threshold_bands_rejected_filter_and_cluster_review_preserve_tracking_ids(client, db_session):
    from app.models import Category, InstitutionalIssue, InstitutionalIssueMember

    student_headers = {"Authorization": f"Bearer {get_auth_token(client, 'student1@example.com')}"}
    auth_headers = {"Authorization": f"Bearer {get_auth_token(client, 'authority1@example.com')}"}
    admin_headers = {"Authorization": f"Bearer {get_auth_token(client, 'admin1@example.com')}"}

    cat = db_session.query(Category).first()
    base = SimpleNamespace(
        category_id=cat.id,
        location="Hostel Block C, Room 202",
        incident_date=datetime(2026, 9, 10, 12, 0, tzinfo=timezone.utc),
        created_at=datetime(2026, 9, 10, 12, 0, tzinfo=timezone.utc),
        status="SUBMITTED",
    )
    # 0.75 <= sim < 0.85 -> RELATED only (even with matching context)
    mid_sim = evaluate_duplicate_candidate(base, base, 0.849)
    assert mid_sim.proposed_relation == "RELATED"
    # >= 0.85 -> POTENTIAL_DUPLICATE
    high_sim = evaluate_duplicate_candidate(base, base, 0.85)
    assert high_sim.proposed_relation == "POTENTIAL_DUPLICATE"

    # API /related hides REJECTED false positives and separates individual tracking IDs from cluster review
    r1 = client.post(
        "/api/v1/grievances",
        json={"title": "WiFi issue", "description": "WiFi dead in Block C Room 1", "location": "Hostel Block C", "category_id": str(cat.id)},
        headers=student_headers,
    )
    r2 = client.post(
        "/api/v1/grievances",
        json={"title": "WiFi drop", "description": "WiFi signal dead in Block C Room 1", "location": "Hostel Block C", "category_id": str(cat.id)},
        headers=student_headers,
    )
    id_a, id_b = r1.json()["id"], r2.json()["id"]
    code_a, code_b = r1.json()["grievance_code"], r2.json()["grievance_code"]
    assert code_a != code_b

    vec = [1.0] * 1024
    db_session.add(GrievanceEmbedding(grievance_id=uuid.UUID(id_a), embedding=vec, embedding_model="bge-m3"))
    db_session.add(GrievanceEmbedding(grievance_id=uuid.UUID(id_b), embedding=vec, embedding_model="bge-m3"))
    db_session.commit()

    # Reject duplicate link -> must no longer show up in /related
    rej = client.post(
        f"/api/v1/grievances/{id_a}/duplicate-review",
        json={"target_id": id_b, "decision": "REJECTED", "relation_type": "UNRELATED", "reason": "False positive test"},
        headers=auth_headers,
    )
    assert rej.status_code == 200
    rel_list = client.get(f"/api/v1/grievances/{id_a}/related", headers=auth_headers).json()
    assert all(item["id"] != id_b for item in rel_list)

    # Cluster review endpoint preserves both individual tracking codes
    issue = InstitutionalIssue(title="Block C Network", category_id=cat.id, related_grievance_count=2, distinct_reporters_count=1)
    db_session.add(issue)
    db_session.flush()
    db_session.add(InstitutionalIssueMember(issue_id=issue.id, grievance_id=uuid.UUID(id_a)))
    db_session.add(InstitutionalIssueMember(issue_id=issue.id, grievance_id=uuid.UUID(id_b)))
    db_session.commit()

    rev = client.patch(
        f"/api/v1/admin/institutional-issues/{issue.id}/review",
        json={"status": "MITIGATION_IN_PROGRESS", "notes": "Officer reviewed"},
        headers=admin_headers,
    )
    assert rev.status_code == 200
    assert rev.json()["is_reviewed"] is True
    assert client.get(f"/api/v1/grievances/{id_a}", headers=student_headers).json()["grievance_code"] == code_a
    assert client.get(f"/api/v1/grievances/{id_b}", headers=student_headers).json()["grievance_code"] == code_b
