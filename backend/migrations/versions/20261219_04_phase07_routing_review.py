"""phase07_routing_review

Revision ID: 20261219_04
Revises: 20261219_03
Create Date: 2026-12-19 15:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261219_04'
down_revision: Union[str, Sequence[str], None] = '20261219_03'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add routing_decision, routing_reason to grievances and create system_settings if absent."""
    from app.models import SystemSetting

    bind = op.get_bind()
    inspector = sa.inspect(bind)

    g_cols = {c['name'] for c in inspector.get_columns('grievances')}
    if 'routing_decision' not in g_cols:
        op.add_column('grievances', sa.Column('routing_decision', sa.Text(), nullable=True))
    if 'routing_reason' not in g_cols:
        op.add_column('grievances', sa.Column('routing_reason', sa.Text(), nullable=True))

    if 'system_settings' not in inspector.get_table_names():
        SystemSetting.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'system_settings' in inspector.get_table_names():
        op.drop_table('system_settings')
    g_cols = {c['name'] for c in inspector.get_columns('grievances')}
    for name in ['routing_reason', 'routing_decision']:
        if name in g_cols:
            op.drop_column('grievances', name)
