from unittest.mock import AsyncMock


def _token(client, email: str) -> str:
    return client.post("/api/v1/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def test_triage_preview_rule_mode_live_ai_and_fallback(client, monkeypatch):
    # Unauthenticated rejected
    assert client.post("/api/v1/grievances/triage-preview", json={"description": "Water outage in Hostel Block A"}).status_code == 401

    s_headers = {"Authorization": f"Bearer {_token(client, 'student1@example.com')}"}

    # Too short rejected (min_length=15)
    short = client.post("/api/v1/grievances/triage-preview", json={"description": "Too short"}, headers=s_headers)
    assert short.status_code == 422

    # 1. Default rule-based preliminary suggestion (use_ai=False)
    rule_res = client.post(
        "/api/v1/grievances/triage-preview",
        json={"description": "Seniors are doing ragging near hostel gate", "location": "Hostel Gate", "use_ai": False},
        headers=s_headers,
    )
    assert rule_res.status_code == 200
    rb = rule_res.json()
    assert rb["mode"] == "rule_based_preliminary"
    assert rb["is_real_ai"] is False
    assert rb["priority"] == "CRITICAL"
    assert rb["scoring_breakdown"]["p_prime"] == 1.0

    # 2. Optional live AI preview (mocked Ollama response)
    from app.ai import ai_service
    monkeypatch.setattr(
        ai_service.ai_client,
        "analyze_grievance",
        AsyncMock(
            return_value={
                "language": "Hinglish",
                "issue_summary": "Hostel water outage",
                "category": "Hostel & Residence",
                "subcategory": "Plumbing",
                "location": "Hostel Block A",
                "duration_days": 1,
                "safety_signal": False,
                "essential_service_signal": True,
                "severity_score": 7.0,
                "urgency_score": 8.0,
                "impact_score": 6.0,
                "safety_risk_score": 3.0,
                "confidence": 0.91,
                "provider": "ollama",
                "model_name": "llama3",
                "fallback": False,
                "fallback_reason": None,
            }
        ),
    )
    ai_res = client.post(
        "/api/v1/grievances/triage-preview",
        json={"description": "Hostel Block A mein subah se paani nahi aa raha", "use_ai": True},
        headers=s_headers,
    )
    assert ai_res.status_code == 200
    ab = ai_res.json()
    assert ab["mode"] == "ollama_live"
    assert ab["is_real_ai"] is True
    assert ab["provider"] == "ollama"
    assert ab["priority"] == "HIGH"

    # 3. Graceful fallback when Ollama is unavailable
    monkeypatch.setattr(
        ai_service.ai_client,
        "analyze_grievance",
        AsyncMock(return_value={"fallback": True, "fallback_reason": "model_unavailable", "provider": "unavailable"}),
    )
    fb_res = client.post(
        "/api/v1/grievances/triage-preview",
        json={"description": "Ceiling fan broken in Room 204 making noise", "use_ai": True},
        headers=s_headers,
    )
    assert fb_res.status_code == 200
    fb = fb_res.json()
    assert fb["mode"] == "rule_fallback"
    assert fb["fallback"] is True
    assert fb["priority"] == "MEDIUM"
