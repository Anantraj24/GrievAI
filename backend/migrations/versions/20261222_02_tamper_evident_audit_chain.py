"""tamper_evident_audit_chain

Revision ID: 20261222_02
Revises: 20261222_01
Create Date: 2026-12-22 00:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.orm import Session


revision: str = "20261222_02"
down_revision: Union[str, Sequence[str], None] = "20261222_01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_col_if_missing(table_name: str, col: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c["name"] for c in inspector.get_columns(table_name)}
    if col.name not in existing:
        op.add_column(table_name, col)


def upgrade() -> None:
    _add_col_if_missing("audit_logs", sa.Column("chain_seq", sa.Integer(), nullable=True))
    _add_col_if_missing("audit_logs", sa.Column("prev_hash", sa.Text(), nullable=True))
    _add_col_if_missing("audit_logs", sa.Column("entry_hash", sa.Text(), nullable=True))
    _add_col_if_missing("audit_logs", sa.Column("hmac_tag", sa.Text(), nullable=True))

    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_indexes = {idx["name"] for idx in inspector.get_indexes("audit_logs")}
    if "ix_audit_logs_chain_seq" not in existing_indexes:
        op.create_index("ix_audit_logs_chain_seq", "audit_logs", ["chain_seq"], unique=True)
    if "ix_audit_logs_entry_hash" not in existing_indexes:
        op.create_index("ix_audit_logs_entry_hash", "audit_logs", ["entry_hash"], unique=False)

    # Backfill existing historical audit rows cleanly into an intact genesis chain
    from app.services.audit_service import backfill_audit_chain
    session = Session(bind=bind)
    try:
        backfill_audit_chain(session)
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_indexes = {idx["name"] for idx in inspector.get_indexes("audit_logs")}
    if "ix_audit_logs_entry_hash" in existing_indexes:
        op.drop_index("ix_audit_logs_entry_hash", table_name="audit_logs")
    if "ix_audit_logs_chain_seq" in existing_indexes:
        op.drop_index("ix_audit_logs_chain_seq", table_name="audit_logs")
    existing_cols = {c["name"] for c in inspector.get_columns("audit_logs")}
    for name in ("hmac_tag", "entry_hash", "prev_hash", "chain_seq"):
        if name in existing_cols:
            op.drop_column("audit_logs", name)
