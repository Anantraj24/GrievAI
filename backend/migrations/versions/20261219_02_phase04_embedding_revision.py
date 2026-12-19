"""phase04_embedding_revision

Revision ID: 20261219_02
Revises: 20261219_01
Create Date: 2026-12-19 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '20261219_02'
down_revision: Union[str, Sequence[str], None] = '20261219_01'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add input_revision to grievance_embeddings if absent."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {col['name'] for col in inspector.get_columns('grievance_embeddings')}
    if 'input_revision' not in cols:
        op.add_column('grievance_embeddings', sa.Column('input_revision', sa.Integer(), nullable=True))


def downgrade() -> None:
    """Drop input_revision from grievance_embeddings if present."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {col['name'] for col in inspector.get_columns('grievance_embeddings')}
    if 'input_revision' in cols:
        op.drop_column('grievance_embeddings', 'input_revision')
