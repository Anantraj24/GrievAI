"""phase03_ai_provenance

Revision ID: 20261219_01
Revises: 20261128_01
Create Date: 2026-12-19 14:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261219_01'
down_revision: Union[str, Sequence[str], None] = '20261128_01'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_missing(table_name: str, column: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {col['name'] for col in inspector.get_columns(table_name)}
    if column.name not in existing:
        op.add_column(table_name, column)


def upgrade() -> None:
    """Add Phase 03 AI provenance and grievance revision columns idempotently."""
    from app.models import JSON_TYPE, UUID_TYPE

    _add_column_if_missing('grievances', sa.Column('input_revision', sa.Integer(), nullable=False, server_default='1'))
    _add_column_if_missing('grievances', sa.Column('human_reviewed_at', sa.DateTime(timezone=True), nullable=True))
    _add_column_if_missing('grievances', sa.Column('human_reviewed_by', UUID_TYPE, nullable=True))

    _add_column_if_missing('ai_analyses', sa.Column('provider', sa.Text(), nullable=True))
    _add_column_if_missing('ai_analyses', sa.Column('fallback_reason', sa.Text(), nullable=True))
    _add_column_if_missing('ai_analyses', sa.Column('input_revision', sa.Integer(), nullable=True))
    _add_column_if_missing('ai_analyses', sa.Column('scoring_breakdown', JSON_TYPE, nullable=True))
    _add_column_if_missing('ai_analyses', sa.Column('stage', sa.Text(), nullable=True))
    _add_column_if_missing('ai_analyses', sa.Column('reviewer_id', UUID_TYPE, nullable=True))
    _add_column_if_missing('ai_analyses', sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    """Remove Phase 03 additive columns if present."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    ai_cols = {col['name'] for col in inspector.get_columns('ai_analyses')}
    for name in ['reviewed_at', 'reviewer_id', 'stage', 'scoring_breakdown', 'input_revision', 'fallback_reason', 'provider']:
        if name in ai_cols:
            op.drop_column('ai_analyses', name)

    g_cols = {col['name'] for col in inspector.get_columns('grievances')}
    for name in ['human_reviewed_by', 'human_reviewed_at', 'input_revision']:
        if name in g_cols:
            op.drop_column('grievances', name)
