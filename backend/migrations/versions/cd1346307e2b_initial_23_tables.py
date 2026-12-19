"""initial_23_tables

Revision ID: cd1346307e2b
Revises: 
Create Date: 2026-09-04 04:06:44.181523

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'cd1346307e2b'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    from app.models import Base
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        try:
            op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS vector;"))
        except Exception:
            pass
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    """Guard against accidental drop-all on user data."""
    import os
    if os.environ.get("ALLOW_DESTRUCTIVE_DOWNGRADE") != "1":
        raise RuntimeError(
            "Refusing destructive initial drop-all downgrade. "
            "Set ALLOW_DESTRUCTIVE_DOWNGRADE=1 only on a disposable database."
        )
    from app.models import Base
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
