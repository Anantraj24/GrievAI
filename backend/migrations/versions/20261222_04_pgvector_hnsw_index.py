"""pgvector_hnsw_index

Revision ID: 20261222_04
Revises: 20261222_03
Create Date: 2026-12-22 01:35:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261222_04"
down_revision: Union[str, Sequence[str], None] = "20261222_03"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS vector;"))
        op.execute(
            sa.text(
                "CREATE INDEX IF NOT EXISTS ix_grievance_embeddings_hnsw_cosine "
                "ON grievance_embeddings USING hnsw (embedding vector_cosine_ops) "
                "WITH (m = 16, ef_construction = 64);"
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(sa.text("DROP INDEX IF EXISTS ix_grievance_embeddings_hnsw_cosine;"))
