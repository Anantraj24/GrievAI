import json
from pathlib import Path

from app.models import Grievance


def _token(client, email: str) -> str:
    return client.post("/api/v1/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def test_five_point_user_satisfaction_survey_aggregates(client, db_session):
    s_headers = {"Authorization": f"Bearer {_token(client, 'student1@example.com')}"}
    a_headers = {"Authorization": f"Bearer {_token(client, 'admin1@example.com')}"}

    # 1. Empty survey state -> response_count=0, all dimension means None
    empty = client.get("/api/v1/analytics/dashboard", headers=a_headers).json()
    assert empty["survey_summary"]["response_count"] == 0
    assert empty["survey_summary"]["ease_of_use_mean"] is None
    assert empty["survey_summary"]["is_simulated"] is False

    # 2. Submit two grievances and record 5-point survey dimensions
    g1 = client.post("/api/v1/grievances", json={"title": "S1", "description": "Survey test 1"}, headers=s_headers).json()["id"]
    g2 = client.post("/api/v1/grievances", json={"title": "S2", "description": "Survey test 2"}, headers=s_headers).json()["id"]

    f1 = client.post(
        f"/api/v1/grievances/{g1}/feedback",
        json={"rating": 5, "ease_of_use": 5, "accessibility_rating": 4, "response_time_rating": 5, "feedback_text": "Fast"},
        headers=s_headers,
    )
    f2 = client.post(
        f"/api/v1/grievances/{g2}/feedback",
        json={"rating": 3, "ease_of_use": 4, "accessibility_rating": 4, "response_time_rating": 3, "feedback_text": "Okay"},
        headers=s_headers,
    )
    assert f1.status_code == 200 and f2.status_code == 200

    dash = client.get("/api/v1/analytics/dashboard", headers=a_headers).json()
    surv = dash["survey_summary"]
    assert surv["response_count"] == 2
    assert surv["overall_satisfaction_mean"] == 4.0
    assert surv["ease_of_use_mean"] == 4.5
    assert surv["accessibility_mean"] == 4.0
    assert surv["perceived_response_time_mean"] == 4.0
    assert surv["is_simulated"] is False


def test_research_datasets_counts_and_structure():
    repo_root = Path(__file__).resolve().parents[2]
    ds_a = json.loads((repo_root / "research" / "datasets" / "multilingual_priority_25_pairs.json").read_text(encoding="utf-8"))
    ds_b = json.loads((repo_root / "research" / "datasets" / "water_priority_5_pairs.json").read_text(encoding="utf-8"))
    assert len(ds_a["pairs"]) == 25
    assert all(p["en"] and p["hinglish"] for p in ds_a["pairs"])
    assert len(ds_b["pairs"]) == 5
    assert all(p["en"] and p["hinglish"] for p in ds_b["pairs"])
