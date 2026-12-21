import json
import os
import subprocess
import sys
import uuid
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from app.models import (
    AIAnalysis,
    Base,
    Category,
    Department,
    Grievance,
    GrievanceEmbedding,
    Role,
    SLARule,
    Subcategory,
    User,
)
from app.services import ai_tasks


BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_pre_change_schema_fixture_exists_and_entrypoint_fails_fast():
    fixture_path = BACKEND_DIR / "tests" / "fixtures" / "pre_change_schema.json"
    assert fixture_path.exists(), "Pre-change schema fixture must be captured before altering models."
    schema = json.loads(fixture_path.read_text(encoding="utf-8"))
    assert len(schema) >= 24

    entrypoint = (BACKEND_DIR / "entrypoint.sh").read_text(encoding="utf-8")
    assert "exit 1" in entrypoint
    assert "Continuing..." not in entrypoint


def test_fresh_alembic_upgrade_on_disposable_sqlite(tmp_path):
    db_file = tmp_path / "alembic_fresh.db"
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{db_file.as_posix()}"

    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=str(BACKEND_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, f"Alembic upgrade failed: {result.stderr}\n{result.stdout}"

    engine = create_engine(env["DATABASE_URL"])
    tables = set(inspect(engine).get_table_names())
    assert {"users", "grievances", "ai_analyses", "revoked_tokens", "sla_rules"}.issubset(tables)
    engine.dispose()


@pytest.mark.real_ai_task
def test_real_ai_task_pipeline_isolated_session(tmp_path, monkeypatch):
    """Exercise real process_grievance_ai_sync body with its own isolated session factory."""
    db_file = tmp_path / "integration_pipeline.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(bind=engine)
    IsolatedSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    # Seed minimal lookup data in isolated session
    with IsolatedSession() as db:
        role = Role(name="student", permissions={"can_submit": True})
        dept = Department(name="Estate & Campus Facilities", description="Facilities", is_active=True)
        cat = Category(name="Estate & Campus Facilities", default_priority_policy="MEDIUM", is_active=True)
        db.add_all([role, dept, cat])
        db.flush()

        subcat = Subcategory(category_id=cat.id, name="Plumbing & Water Supply")
        student = User(
            email="integ_student@example.com",
            password_hash="hashed",
            full_name="Integration Student",
            role_id=role.id,
            is_active=True,
        )
        db.add_all([
            subcat,
            student,
            SLARule(priority="CRITICAL", hours=12),
            SLARule(priority="HIGH", hours=24),
            SLARule(priority="MEDIUM", hours=48),
            SLARule(priority="LOW", hours=96),
        ])
        db.flush()

        grievance = Grievance(
            grievance_code=f"GRV-INT-{uuid.uuid4().hex[:6].upper()}",
            student_id=student.id,
            title="No water in hostel block B",
            description="Water supply has been out since morning in Hostel Block B.",
            location="Hostel Block B",
            is_anonymous=False,
            status="SUBMITTED",
            priority="MEDIUM",
        )
        db.add(grievance)
        db.commit()
        grievance_id = grievance.id

    monkeypatch.setattr(ai_tasks, "SessionLocal", IsolatedSession)
    monkeypatch.setattr(
        ai_tasks.ai_client,
        "analyze_grievance",
        AsyncMock(
            return_value={
                "category": "Estate & Campus Facilities",
                "subcategory": "Plumbing & Water Supply",
                "severity_score": 0.7,
                "urgency_score": 0.8,
                "impact_score": 0.6,
                "safety_risk": False,
                "safety_risk_score": 2.0,
                "duration_days": 1,
                "is_high_impact": False,
                "confidence": 0.91,
                "ai_summary": "Hostel water outage reported.",
                "keywords": ["water", "hostel"],
            }
        ),
    )
    monkeypatch.setattr(
        ai_tasks.ai_client,
        "generate_embedding",
        AsyncMock(return_value=[0.05] * 1024),
    )

    ai_tasks.process_grievance_ai_sync(grievance_id)

    with IsolatedSession() as db:
        analysis = db.query(AIAnalysis).filter(AIAnalysis.grievance_id == grievance_id).first()
        emb = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == grievance_id).first()
        updated = db.query(Grievance).filter(Grievance.id == grievance_id).first()
        assert analysis is not None
        assert analysis.status == "COMPLETED"
        assert float(analysis.classification_confidence) >= 0.9
        assert emb is not None and len(emb.embedding) == 1024
        assert updated is not None and updated.assigned_department_id is not None

    engine.dispose()


def test_postgres_pgvector_integration_optional():
    pg_url = os.environ.get("TEST_POSTGRES_URL")
    if not pg_url:
        pytest.skip("TEST_POSTGRES_URL not configured (PostgreSQL/pgvector unavailable locally)")
    engine = create_engine(pg_url)
    with engine.connect() as conn:
        res = conn.exec_driver_sql("SELECT extname FROM pg_extension WHERE extname = 'vector';").fetchone()
        assert res is not None, "pgvector extension must be installed on PostgreSQL test DB"
        idx = conn.exec_driver_sql(
            "SELECT indexname FROM pg_indexes WHERE tablename = 'grievance_embeddings' "
            "AND indexname = 'ix_grievance_embeddings_hnsw_cosine';"
        ).fetchone()
        assert idx is not None, "HNSW cosine vector index must exist on grievance_embeddings"
    engine.dispose()
