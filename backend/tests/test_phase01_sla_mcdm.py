from decimal import Decimal
import uuid
from app.models import AIAnalysis, Department, Grievance, SLARule, User
from app.rules.priority import evaluate_deterministic_mcdm, score_priority
from app.rules.sla import AUTHORITATIVE_SLA_CONFIG, get_authoritative_sla_catalog, get_sla_hours
from app.services.routing_service import apply_routing


def _token(client, email: str) -> str:
    return client.post("/api/v1/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def test_authoritative_sla_catalog_and_120h_low(client):
    assert AUTHORITATIVE_SLA_CONFIG["CRITICAL"]["resolution_hours"] == 12
    assert AUTHORITATIVE_SLA_CONFIG["HIGH"]["resolution_hours"] == 24
    assert AUTHORITATIVE_SLA_CONFIG["MEDIUM"]["resolution_hours"] == 48
    assert AUTHORITATIVE_SLA_CONFIG["LOW"]["resolution_hours"] == 120
    assert get_sla_hours("LOW") == 120

    catalog = get_authoritative_sla_catalog()
    by_tier = {t["priority"]: t for t in catalog["tiers"]}
    assert by_tier["LOW"]["enforced_resolution_hours"] == 120
    assert by_tier["LOW"]["proposed_response_hours"] == 24

    s_headers = {"Authorization": f"Bearer {_token(client, 'student1@example.com')}"}
    res = client.get("/api/v1/grievances/sla-policy", headers=s_headers)
    assert res.status_code == 200
    tiers = {t["priority"]: t for t in res.json()["tiers"]}
    assert tiers["LOW"]["resolution_hours"] == 120
    assert tiers["LOW"]["proposed_response_hours"] == 24


def test_mcdm_integrated_on_submission_and_high_impact_review(client, db_session):
    s_headers = {"Authorization": f"Bearer {_token(client, 'student1@example.com')}"}

    # 1. Minor low-priority submission records deterministic MCDM breakdown + 120h SLA
    minor_res = client.post(
        "/api/v1/grievances",
        json={
            "title": "Notice board faded paint",
            "description": "Minor cosmetic faded signboard request in corridor",
            "location": "Block B",
        },
        headers=s_headers,
    )
    assert minor_res.status_code == 201
    minor_data = minor_res.json()
    assert minor_data["priority"] == "LOW"
    assert minor_data["sla_policy_snapshot"]["resolution_hours"] == 120
    assert minor_data["sla_policy_snapshot"]["proposed_response_hours"] == 24
    assert minor_data["ai_analysis"]["scoring_breakdown"]["p_prime"] is not None

    # 2. High-impact case (impact_score >= 8.0 or campus scope) stays PENDING_REVIEW for officer review
    student = db_session.query(User).filter(User.email == "student1@example.com").first()
    g = Grievance(
        grievance_code=f"GRV-HI-{uuid.uuid4().hex[:6].upper()}",
        student_id=student.id,
        title="Campus-wide ERP login outage",
        description="Student ERP is down across campus",
        status="SUBMITTED",
        priority="MEDIUM",
    )
    db_session.add(g)
    db_session.flush()
    db_session.add(
        AIAnalysis(
            grievance_id=g.id,
            model_name="llama3",
            provider="ollama",
            extracted_json={
                "category": "Estate & Campus Facilities",
                "severity_score": 8.0,
                "urgency_score": 7.0,
                "impact_score": 9.0,
                "safety_risk_score": 2.0,
                "affected_scope": "Campus",
                "fallback": False,
            },
            classification_confidence=0.92,
            priority_signals={"safety_signal": False, "affected_scope": "Campus"},
            status="COMPLETED",
        )
    )
    db_session.commit()
    apply_routing(db_session, g.id)
    db_session.refresh(g)
    assert g.status == "PENDING_REVIEW"
    assert g.assigned_department_id is None
    assert g.priority == "HIGH"


def test_mcdm_formula_and_deterministic_fallback_consistency():
    exact = score_priority(severity=8, urgency=6, impact=5, safety_risk=2)
    assert exact.p_score == Decimal("0.54")
    det_low = evaluate_deterministic_mcdm("Minor cosmetic dustbin request")
    assert det_low.priority.value == "LOW"
    det_crit = evaluate_deterministic_mcdm("Urgent gas leak in hostel")
    assert det_crit.priority.value == "CRITICAL"
    assert det_crit.override_source in {"safety_risk_threshold", "emergency_safeguard"}
