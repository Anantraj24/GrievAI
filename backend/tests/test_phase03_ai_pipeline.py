import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock

import pytest

from app.ai.ai_service import OllamaClient, prepare_grievance_text, wrap_untrusted_content
from app.models import AIAnalysis, Grievance, GrievanceEmbedding
from app.services import ai_tasks


def get_auth_token(client, email: str, password: str = "password123") -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


def test_prepare_grievance_text_multilingual_and_closing_delimiter():
    raw = "  Hostel  Room 204-B   mein   paani   nahi aa raha since 12/09/2026.\n\n\n पानी नहीं है।  "
    cleaned = prepare_grievance_text(raw)
    assert "Room 204-B" in cleaned
    assert "nahi aa raha" in cleaned
    assert "12/09/2026" in cleaned
    assert "पानी नहीं है।" in cleaned

    huge = "x" * 10000
    wrapped = wrap_untrusted_content("description", huge)
    assert wrapped.startswith('<untrusted_grievance_data label="description">')
    assert wrapped.endswith("</untrusted_grievance_data>")


@pytest.mark.asyncio
async def test_strict_boolean_and_invalid_json_rejected(monkeypatch):
    client = OllamaClient(base_url="http://localhost:59999")

    # String "false" must NOT coerce to True via bool("false")
    monkeypatch.setattr(
        client,
        "_generate_with_meta",
        AsyncMock(
            return_value=(
                '{"category":"Other","safety_signal":"false","confidence":0.9}',
                {"provider": "ollama", "model_name": "llama3", "model_version": "unknown", "fallback_reason": None},
            )
        ),
    )
    res = await client.analyze_grievance("Minor issue")
    assert res["fallback"] is True
    assert res["fallback_reason"] == "invalid_structured_output"
    assert res["safety_signal"] is False

    # Invalid JSON
    monkeypatch.setattr(
        client,
        "_generate_with_meta",
        AsyncMock(
            return_value=(
                "not-json-at-all",
                {"provider": "ollama", "model_name": "llama3", "model_version": "unknown", "fallback_reason": None},
            )
        ),
    )
    res2 = await client.analyze_grievance("Minor issue")
    assert res2["fallback"] is True
    assert res2["fallback_reason"] == "invalid_structured_output"


def test_submission_creates_pending_ai_and_consistent_endpoints(client):
    token = get_auth_token(client, "student1@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(
        "/api/v1/grievances",
        json={
            "title": "Wi-Fi slow in hostel",
            "description": "Wi-Fi speed is slow in room 101.",
            "location": "Hostel A",
        },
        headers=headers,
    )
    assert res.status_code == 201
    g_data = res.json()
    assert g_data["ai_analysis"] is not None
    assert g_data["ai_analysis"]["status"] == "PENDING"

    detail_res = client.get(f"/api/v1/grievances/{g_data['id']}", headers=headers)
    ai_res = client.get(f"/api/v1/grievances/{g_data['id']}/ai-analysis", headers=headers)
    assert detail_res.status_code == 200
    assert ai_res.status_code == 200
    assert detail_res.json()["ai_analysis"]["status"] == ai_res.json()["status"] == "PENDING"


@pytest.mark.real_ai_task
@pytest.mark.asyncio
async def test_partial_failure_low_priority_and_stale_guard(tmp_path, monkeypatch):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.models import Base, Department, Role, SLARule, User

    db_file = tmp_path / "phase03_task.db"
    engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    IsoSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    with IsoSession() as db:
        role = Role(name="student", permissions={"can_submit": True})
        dept = Department(name="IT & Digital Services", description="IT", is_active=True)
        db.add_all([role, dept])
        db.flush()
        user = User(email="p3@example.com", password_hash="x", full_name="P3", role_id=role.id, is_active=True)
        db.add_all([
            user,
            SLARule(priority="LOW", hours=96),
            SLARule(priority="MEDIUM", hours=48),
            SLARule(priority="HIGH", hours=24),
            SLARule(priority="CRITICAL", hours=12),
        ])
        db.flush()
        g = Grievance(
            grievance_code="GRV-P3-0001",
            student_id=user.id,
            title="Minor Wi-Fi glitch",
            description="Individual Wi-Fi signal drops occasionally",
            status="SUBMITTED",
            priority="MEDIUM",
            input_revision=1,
        )
        db.add(g)
        db.commit()
        gid = g.id

    monkeypatch.setattr(ai_tasks, "SessionLocal", IsoSession)
    # Embedding fails, NLU succeeds with LOW numeric scores (2,2,2,2 -> P=0.20 -> LOW)
    monkeypatch.setattr(ai_tasks.ai_client, "generate_embedding", AsyncMock(side_effect=RuntimeError("embed down")))
    monkeypatch.setattr(
        ai_tasks.ai_client,
        "analyze_grievance",
        AsyncMock(
            return_value={
                "language": "English",
                "issue_summary": "Minor Wi-Fi glitch",
                "category": "IT & Digital Services",
                "subcategory": None,
                "location": None,
                "duration_days": 1,
                "previously_reported": False,
                "reported_to": None,
                "affected_scope": "Individual",
                "safety_signal": False,
                "essential_service_signal": False,
                "severity_score": 2.0,
                "urgency_score": 2.0,
                "impact_score": 2.0,
                "safety_risk_score": 2.0,
                "confidence": 0.92,
                "provider": "ollama",
                "model_name": "llama3",
                "model_version": "unknown",
                "fallback": False,
                "fallback_reason": None,
            }
        ),
    )

    await ai_tasks.process_grievance_ai(gid)

    with IsoSession() as db:
        g = db.query(Grievance).filter(Grievance.id == gid).first()
        analysis = db.query(AIAnalysis).filter(AIAnalysis.grievance_id == gid).order_by(AIAnalysis.created_at.desc()).first()
        assert g.priority == "LOW"  # MEDIUM floor removed
        assert analysis.provider == "ollama"
        assert analysis.scoring_breakdown["p_prime"] == 0.2
        assert db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == gid).first() is None

        # Simulate officer review lock, then rerun background task -> must not overwrite
        g.human_reviewed_at = datetime.now(timezone.utc)
        g.priority = "HIGH"
        db.commit()

    await ai_tasks.process_grievance_ai(gid)
    with IsoSession() as db:
        g = db.query(Grievance).filter(Grievance.id == gid).first()
        assert g.priority == "HIGH"
    engine.dispose()
