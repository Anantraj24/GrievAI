"""phase08_clustering_worker

Revision ID: 20261219_05
Revises: 20261219_04
Create Date: 2026-12-19 15:50:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261219_05'
down_revision: Union[str, Sequence[str], None] = '20261219_04'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_col_if_missing(table_name: str, col: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c['name'] for c in inspector.get_columns(table_name)}
    if col.name not in existing:
        op.add_column(table_name, col)


def upgrade() -> None:
    from app.models import JSON_TYPE, WorkerRun

    _add_col_if_missing('institutional_issues', sa.Column('distinct_reporters_count', sa.Integer(), nullable=False, server_default='0'))
    _add_col_if_missing('institutional_issues', sa.Column('cluster_key', sa.Text(), nullable=True))
    _add_col_if_missing('institutional_issues', sa.Column('is_reviewed', sa.Boolean(), nullable=False, server_default=sa.text('0')))
    _add_col_if_missing('institutional_issues', sa.Column('needs_review_flag', sa.Boolean(), nullable=False, server_default=sa.text('0')))
    _add_col_if_missing('institutional_issues', sa.Column('policy_version', sa.Text(), nullable=True))
    _add_col_if_missing('institutional_issues', sa.Column('parameters_json', JSON_TYPE, nullable=True))

    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'worker_runs' not in inspector.get_table_names():
        WorkerRun.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'worker_runs' in inspector.get_table_names():
        op.drop_table('worker_runs')
    cols = {c['name'] for c in inspector.get_columns('institutional_issues')}
    for name in ['parameters_json', 'policy_version', 'needs_review_flag', 'is_reviewed', 'cluster_key', 'distinct_reporters_count']:
        if name in cols:
            op.drop_column('institutional_issues', name)
