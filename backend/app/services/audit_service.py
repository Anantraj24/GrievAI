from datetime import datetime, timezone
import hashlib
import hmac
import json
import threading
import uuid
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import desc, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import AuditLog

GENESIS_PREV_HASH = "0" * 64
AUDIT_CHAIN_VERSION = "sha256-hmac-v1"
_AUDIT_WRITE_LOCK = threading.Lock()

AUDIT_THREAT_MODEL_SUMMARY = (
    "Tamper-evident SHA-256 + HMAC-SHA256 hash chain over sequential audit records. "
    "Detects payload modification, hash re-computation without the HMAC key, deleted sequence gaps, "
    "and record reordering. Limitation: an attacker holding both host/root DB access AND the "
    "server-side AUDIT_HMAC_KEY could truncate trailing records or forge entries unless chain tips "
    "are anchored externally."
)


def _get_audit_hmac_key() -> bytes:
    """Resolve HMAC signing key from environment settings outside source control."""
    configured = (settings.AUDIT_HMAC_KEY or "").strip()
    if configured:
        return configured.encode("utf-8")
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        b"grievai-audit-hmac-domain-v1",
        hashlib.sha256,
    ).digest()


def _normalize_utc_iso(dt: Optional[datetime]) -> str:
    if dt is None:
        dt = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.isoformat(timespec="microseconds")


def _canonical_metadata(metadata: Any) -> str:
    if metadata is None:
        return "{}"
    return json.dumps(metadata, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)


def compute_audit_hashes(
    *,
    chain_seq: int,
    prev_hash: str,
    created_at: datetime,
    actor_id: Optional[uuid.UUID],
    action: str,
    entity_type: str,
    entity_id: uuid.UUID,
    metadata_json: Any,
) -> Tuple[str, str]:
    """Compute canonical SHA-256 entry digest and HMAC-SHA256 integrity tag."""
    payload_str = "|".join([
        AUDIT_CHAIN_VERSION,
        str(chain_seq),
        prev_hash,
        _normalize_utc_iso(created_at),
        str(actor_id) if actor_id is not None else "SYSTEM",
        str(action),
        str(entity_type),
        str(entity_id),
        _canonical_metadata(metadata_json),
    ])
    entry_hash = hashlib.sha256(payload_str.encode("utf-8")).hexdigest()
    hmac_tag = hmac.new(
        _get_audit_hmac_key(),
        entry_hash.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return entry_hash, hmac_tag


def _get_current_chain_tip(db: Session) -> Tuple[int, str]:
    """Return highest (chain_seq, entry_hash) across uncommitted session items and DB."""
    query = (
        db.query(AuditLog)
        .filter(AuditLog.chain_seq.isnot(None))
        .order_by(desc(AuditLog.chain_seq))
    )
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"
    if dialect == "postgresql":
        # Serialize concurrent audit chain appends across processes until transaction commit
        db.execute(text("SELECT pg_advisory_xact_lock(88421009)"))
        query = query.with_for_update()

    db_tip = query.first()
    tip_seq = int(db_tip.chain_seq) if db_tip and db_tip.chain_seq is not None else 0
    tip_hash = str(db_tip.entry_hash) if db_tip and db_tip.entry_hash else GENESIS_PREV_HASH

    for pending in db.new:
        if isinstance(pending, AuditLog) and pending.chain_seq is not None and pending.entry_hash:
            if int(pending.chain_seq) > tip_seq:
                tip_seq = int(pending.chain_seq)
                tip_hash = str(pending.entry_hash)

    return tip_seq, tip_hash


def record_audit_log(
    db: Session,
    *,
    actor_id: Optional[uuid.UUID],
    action: str,
    entity_type: str,
    entity_id: uuid.UUID,
    metadata_json: Optional[Dict[str, Any]] = None,
    created_at: Optional[datetime] = None,
    commit: bool = False,
) -> AuditLog:
    """
    Append a tamper-evident hash-chained AuditLog entry.
    - When commit=True, holds the cross-thread lock across commit() (with retry on race).
    - On PostgreSQL, pg_advisory_xact_lock serializes concurrent workers until transaction commit.
    """
    ts = created_at or datetime.now(timezone.utc)
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    else:
        ts = ts.astimezone(timezone.utc)

    meta_copy = dict(metadata_json) if metadata_json is not None else None

    def _build_entry() -> AuditLog:
        tip_seq, prev_hash = _get_current_chain_tip(db)
        next_seq = tip_seq + 1
        entry_hash, hmac_tag = compute_audit_hashes(
            chain_seq=next_seq,
            prev_hash=prev_hash,
            created_at=ts,
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata_json=meta_copy,
        )
        entry = AuditLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata_json=meta_copy,
            created_at=ts,
            chain_seq=next_seq,
            prev_hash=prev_hash,
            entry_hash=entry_hash,
            hmac_tag=hmac_tag,
        )
        db.add(entry)
        return entry

    with _AUDIT_WRITE_LOCK:
        if not commit:
            return _build_entry()

        for attempt in range(5):
            entry = _build_entry()
            try:
                db.commit()
                return entry
            except IntegrityError:
                db.rollback()
                if attempt == 4:
                    raise
        raise RuntimeError("Failed to append audit entry after retries")


def backfill_audit_chain(db: Session) -> int:
    """Backfill cryptographic hash-chain fields for existing unchained AuditLog rows."""
    rows = (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.asc(), AuditLog.id.asc())
        .all()
    )
    if not rows:
        return 0

    updated = 0
    prev_hash = GENESIS_PREV_HASH
    for idx, row in enumerate(rows, start=1):
        ts = row.created_at or datetime.now(timezone.utc)
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        else:
            ts = ts.astimezone(timezone.utc)
        entry_hash, hmac_tag = compute_audit_hashes(
            chain_seq=idx,
            prev_hash=prev_hash,
            created_at=ts,
            actor_id=row.actor_id,
            action=row.action,
            entity_type=row.entity_type,
            entity_id=row.entity_id,
            metadata_json=row.metadata_json,
        )
        row.chain_seq = idx
        row.prev_hash = prev_hash
        row.entry_hash = entry_hash
        row.hmac_tag = hmac_tag
        prev_hash = entry_hash
        updated += 1
    db.flush()
    return updated


def verify_audit_chain(db: Session) -> Dict[str, Any]:
    """
    Verify sequence continuity, SHA-256 prev_hash links, canonical record hashes,
    and HMAC-SHA256 integrity tags across all AuditLog rows.
    """
    rows = (
        db.query(AuditLog)
        .order_by(AuditLog.chain_seq.asc(), AuditLog.created_at.asc(), AuditLog.id.asc())
        .all()
    )
    checked_count = len(rows)
    if checked_count == 0:
        return {
            "valid": True,
            "checked_count": 0,
            "valid_count": 0,
            "tip_seq": None,
            "tip_hash": None,
            "issues": [],
            "verified_at": datetime.now(timezone.utc).isoformat(),
            "chain_version": AUDIT_CHAIN_VERSION,
            "threat_model": AUDIT_THREAT_MODEL_SUMMARY,
        }

    issues: List[Dict[str, Any]] = []
    expected_seq = 1
    expected_prev = GENESIS_PREV_HASH
    valid_count = 0

    for row in rows:
        row_issues: List[str] = []
        if row.chain_seq is None or not row.prev_hash or not row.entry_hash or not row.hmac_tag:
            row_issues.append("missing_integrity_fields")
        else:
            if int(row.chain_seq) != expected_seq:
                row_issues.append(
                    f"sequence_mismatch(expected={expected_seq}, actual={row.chain_seq})"
                )
            if row.prev_hash != expected_prev:
                row_issues.append("prev_hash_chain_broken")

            calc_hash, calc_hmac = compute_audit_hashes(
                chain_seq=int(row.chain_seq),
                prev_hash=row.prev_hash,
                created_at=row.created_at,
                actor_id=row.actor_id,
                action=row.action,
                entity_type=row.entity_type,
                entity_id=row.entity_id,
                metadata_json=row.metadata_json,
            )
            if not hmac.compare_digest(str(row.entry_hash), calc_hash):
                row_issues.append("entry_hash_mismatch")
            if not hmac.compare_digest(str(row.hmac_tag), calc_hmac):
                row_issues.append("hmac_tag_mismatch")

        if row_issues:
            if len(issues) < 50:
                issues.append({
                    "id": str(row.id),
                    "chain_seq": row.chain_seq,
                    "action": row.action,
                    "reasons": row_issues,
                })
        else:
            valid_count += 1

        # Advance chain expectations so subsequent entries are checked cleanly
        expected_seq = (int(row.chain_seq) + 1) if row.chain_seq is not None else (expected_seq + 1)
        expected_prev = str(row.entry_hash) if row.entry_hash else GENESIS_PREV_HASH

    last_row = rows[-1]
    return {
        "valid": len(issues) == 0,
        "checked_count": checked_count,
        "valid_count": valid_count,
        "tip_seq": last_row.chain_seq,
        "tip_hash": last_row.entry_hash,
        "issues": issues,
        "verified_at": datetime.now(timezone.utc).isoformat(),
        "chain_version": AUDIT_CHAIN_VERSION,
        "threat_model": AUDIT_THREAT_MODEL_SUMMARY,
    }
