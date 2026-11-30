"""add_revoked_tokens

Revision ID: 20261128_01
Revises: cd1346307e2b
Create Date: 2026-11-28 15:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '20261128_01'
down_revision: Union[str, Sequence[str], None] = 'cd1346307e2b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create revoked_tokens table if absent."""
    from app.models import RevokedToken

    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'revoked_tokens' not in inspector.get_table_names():
        RevokedToken.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    """Drop revoked_tokens table if present."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if 'revoked_tokens' in inspector.get_table_names():
        op.drop_table('revoked_tokens')
