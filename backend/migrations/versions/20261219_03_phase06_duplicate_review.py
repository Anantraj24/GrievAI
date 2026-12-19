"""phase06_duplicate_review

Revision ID: 20261219_03
Revises: 20261219_02
Create Date: 2026-12-19 15:15:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261219_03'
down_revision: Union[str, Sequence[str], None] = '20261219_02'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_col_if_missing(table_name: str, col: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c['name'] for c in inspector.get_columns(table_name)}
    if col.name not in existing:
        op.add_column(table_name, col)


def upgrade() -> None:
    """Add review_state, primary_grievance_id, review_reason, policy_version, context_summary to grievance_relations."""
    from app.models import JSON_TYPE, UUID_TYPE

    _add_col_if_missing('grievance_relations', sa.Column('review_state', sa.Text(), nullable=False, server_default='PROPOSED'))
    _add_col_if_missing('grievance_relations', sa.Column('primary_grievance_id', UUID_TYPE, nullable=True))
    _add_col_if_missing('grievance_relations', sa.Column('review_reason', sa.Text(), nullable=True))
    _add_col_if_missing('grievance_relations', sa.Column('policy_version', sa.Text(), nullable=True))
    _add_col_if_missing('grievance_relations', sa.Column('context_summary', JSON_TYPE, nullable=True))

    # Preserve previously confirmed rows as CONFIRMED
    op.execute(sa.text("UPDATE grievance_relations SET review_state = 'CONFIRMED' WHERE confirmed_at IS NOT NULL"))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c['name'] for c in inspector.get_columns('grievance_relations')}
    for name in ['context_summary', 'policy_version', 'review_reason', 'primary_grievance_id', 'review_state']:
        if name in cols:
            op.drop_column('grievance_relations', name)
