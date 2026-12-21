from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import uuid

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import AuditLog, Base, User
from app.services.audit_service import (
    GENESIS_PREV_HASH,
    backfill_audit_chain,
    compute_audit_hashes,
    record_audit_log,
    verify_audit_chain,
)


def _token(client, email: str) -> str:
    return client.post("/api/v1/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]


def _seed_three_entries(client):
    s_headers = {"Authorization": f"Bearer {_token(client, 'student1@example.com')}"}
    a_headers = {"Authorization": f"Bearer {_token(client, 'admin1@example.com')}"}
    for i in range(3):
        r = client.post(
            "/api/v1/grievances",
            json={"title": f"Audit Chain {i}", "description": f"Testing audit integrity entry {i}"},
            headers=s_headers,
        )
        assert r.status_code == 201
    return s_headers, a_headers


def test_audit_chain_valid_and_authorized_verify_endpoint(client, db_session):
    s_headers, a_headers = _seed_three_entries(client)

    # Non-admin blocked
    assert client.get("/api/v1/admin/audit-logs/verify", headers=s_headers).status_code == 403

    res = client.get("/api/v1/admin/audit-logs/verify", headers=a_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["valid"] is True
    assert body["checked_count"] == 3
    assert body["valid_count"] == 3
    assert body["tip_seq"] == 3
    assert body["tip_hash"] is not None
    assert body["issues"] == []


def test_audit_chain_detects_tampering_forged_rehash_deletion_and_reordering(client, db_session):
    _, a_headers = _seed_three_entries(client)
    rows = db_session.query(AuditLog).order_by(AuditLog.chain_seq.asc()).all()
    assert len(rows) == 3

    # 1. Payload tampering on entry #2
    orig_action = rows[1].action
    rows[1].action = "TAMPERED_ACTION"
    db_session.commit()
    rep = verify_audit_chain(db_session)
    assert rep["valid"] is False
    assert any("entry_hash_mismatch" in i["reasons"] for i in rep["issues"])

    # 2. Attacker updates payload AND recalculates SHA-256 entry_hash without HMAC key
    rows[1].entry_hash = hashlib.sha256(b"forged-without-hmac").hexdigest()
    db_session.commit()
    rep_forged = client.get("/api/v1/admin/audit-logs/verify", headers=a_headers).json()
    assert rep_forged["valid"] is False
    assert any("hmac_tag_mismatch" in i["reasons"] for i in rep_forged["issues"])

    # Restore entry #2 then test record deletion (delete entry #2)
    rows[1].action = orig_action
    rows[1].entry_hash, rows[1].hmac_tag = compute_audit_hashes(
        chain_seq=rows[1].chain_seq,
        prev_hash=rows[1].prev_hash,
        created_at=rows[1].created_at,
        actor_id=rows[1].actor_id,
        action=rows[1].action,
        entity_type=rows[1].entity_type,
        entity_id=rows[1].entity_id,
        metadata_json=rows[1].metadata_json,
    )
    db_session.commit()
    assert verify_audit_chain(db_session)["valid"] is True

    db_session.delete(rows[1])
    db_session.commit()
    rep_del = verify_audit_chain(db_session)
    assert rep_del["valid"] is False
    assert any(
        any(r.startswith("sequence_mismatch") or r == "prev_hash_chain_broken" for r in i["reasons"])
        for i in rep_del["issues"]
    )


def test_audit_chain_detects_reordering_and_supports_legacy_backfill(db_session):
    user = db_session.query(User).filter(User.email == "student1@example.com").first()
    # Insert legacy unchained entries directly
    e1 = AuditLog(actor_id=user.id, action="LEGACY_1", entity_type="grievance", entity_id=uuid.uuid4())
    e2 = AuditLog(actor_id=user.id, action="LEGACY_2", entity_type="grievance", entity_id=uuid.uuid4())
    db_session.add_all([e1, e2])
    db_session.commit()

    assert verify_audit_chain(db_session)["valid"] is False
    backfilled = backfill_audit_chain(db_session)
    db_session.commit()
    assert backfilled == 2
    assert verify_audit_chain(db_session)["valid"] is True

    # Simulate direct DB row sequence reordering via temporary slot to swap seq 1 <-> 2
    r1, r2 = db_session.query(AuditLog).order_by(AuditLog.chain_seq.asc()).all()
    r1.chain_seq = 999
    db_session.commit()
    r2.chain_seq = 1
    db_session.commit()
    r1.chain_seq = 2
    db_session.commit()
    rep = verify_audit_chain(db_session)
    assert rep["valid"] is False


def test_concurrent_audit_writes_preserve_chain_integrity(tmp_path):
    db_file = tmp_path / "concurrent_audit.db"
    engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    SessionLocalIso = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def write_one(idx: int) -> None:
        with SessionLocalIso() as s:
            record_audit_log(
                s,
                actor_id=None,
                action=f"CONCURRENT_EVT_{idx}",
                entity_type="system",
                entity_id=uuid.uuid4(),
                metadata_json={"idx": idx},
                created_at=datetime.now(timezone.utc),
                commit=True,
            )

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(write_one, range(12)))

    with SessionLocalIso() as s:
        report = verify_audit_chain(s)
        assert report["valid"] is True
        assert report["checked_count"] == 12
        assert report["tip_seq"] == 12

    engine.dispose()
