"""phase09_10_two_sla_clocks

Revision ID: 20261219_06
Revises: 20261219_05
Create Date: 2026-12-19 16:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261219_06'
down_revision: Union[str, Sequence[str], None] = '20261219_05'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_col_if_missing(table_name: str, col: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c['name'] for c in inspector.get_columns(table_name)}
    if col.name not in existing:
        op.add_column(table_name, col)


def upgrade() -> None:
    from app.models import DepartmentSLAPolicy, JSON_TYPE, SLABreach

    _add_col_if_missing('grievances', sa.Column('first_response_deadline', sa.DateTime(timezone=True), nullable=True))
    _add_col_if_missing('grievances', sa.Column('first_responded_at', sa.DateTime(timezone=True), nullable=True))
    _add_col_if_missing('grievances', sa.Column('resolved_at', sa.DateTime(timezone=True), nullable=True))
    _add_col_if_missing('grievances', sa.Column('reopened_at', sa.DateTime(timezone=True), nullable=True))
    _add_col_if_missing('grievances', sa.Column('sla_policy_snapshot', JSON_TYPE, nullable=True))
    _add_col_if_missing('grievances', sa.Column('sla_cycle', sa.Integer(), nullable=False, server_default='1'))

    _add_col_if_missing('notifications', sa.Column('dedupe_key', sa.Text(), nullable=True))
    _add_col_if_missing('notifications', sa.Column('delivery_status', sa.Text(), nullable=False, server_default='DELIVERED'))

    _add_col_if_missing('sla_rules', sa.Column('first_response_hours', sa.Integer(), nullable=False, server_default='24'))
    _add_col_if_missing('sla_rules', sa.Column('auto_escalate_on_breach', sa.Boolean(), nullable=False, server_default=sa.text('1')))
    _add_col_if_missing('sla_rules', sa.Column('policy_version', sa.Text(), nullable=False, server_default='sla-v1.0'))

    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if 'department_sla_policies' not in tables:
        DepartmentSLAPolicy.__table__.create(bind=bind, checkfirst=True)
    if 'sla_breaches' not in tables:
        SLABreach.__table__.create(bind=bind, checkfirst=True)

    # Backfill documented first-response defaults for standard priorities
    op.execute(sa.text("UPDATE sla_rules SET first_response_hours = 2 WHERE priority = 'CRITICAL' AND first_response_hours = 24"))
    op.execute(sa.text("UPDATE sla_rules SET first_response_hours = 6 WHERE priority = 'HIGH' AND first_response_hours = 24"))
    op.execute(sa.text("UPDATE sla_rules SET first_response_hours = 12 WHERE priority = 'MEDIUM' AND first_response_hours = 24"))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if 'sla_breaches' in tables:
        op.drop_table('sla_breaches')
    if 'department_sla_policies' in tables:
        op.drop_table('department_sla_policies')
