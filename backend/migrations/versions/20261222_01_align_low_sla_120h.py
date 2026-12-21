"""align_low_sla_120h

Revision ID: 20261222_01
Revises: 20261219_06
Create Date: 2026-12-22 00:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261222_01"
down_revision: Union[str, Sequence[str], None] = "20261219_06"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "UPDATE sla_rules SET hours = 120, first_response_hours = 24, policy_version = 'sla-v2.0' "
            "WHERE priority = 'LOW' AND hours = 96"
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    bind.execute(
        sa.text(
            "UPDATE sla_rules SET hours = 96, first_response_hours = 24, policy_version = 'sla-v1.0' "
            "WHERE priority = 'LOW' AND hours = 120"
        )
    )
