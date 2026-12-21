"""feedback_survey_dimensions

Revision ID: 20261222_03
Revises: 20261222_02
Create Date: 2026-12-22 01:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261222_03"
down_revision: Union[str, Sequence[str], None] = "20261222_02"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_col_if_missing(table_name: str, col: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c["name"] for c in inspector.get_columns(table_name)}
    if col.name not in existing:
        op.add_column(table_name, col)


def upgrade() -> None:
    _add_col_if_missing("feedback", sa.Column("ease_of_use", sa.SmallInteger(), nullable=True))
    _add_col_if_missing("feedback", sa.Column("accessibility_rating", sa.SmallInteger(), nullable=True))
    _add_col_if_missing("feedback", sa.Column("response_time_rating", sa.SmallInteger(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = {c["name"] for c in inspector.get_columns("feedback")}
    for name in ("response_time_rating", "accessibility_rating", "ease_of_use"):
        if name in existing:
            op.drop_column("feedback", name)
