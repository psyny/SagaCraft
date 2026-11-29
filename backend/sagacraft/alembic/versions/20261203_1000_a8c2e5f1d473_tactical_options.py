"""Members' tactical map options (plan 65): anti-aliasing, contact shadows (off by default)

Revision ID: a8c2e5f1d473
Revises: f4b8d1e6a259
Create Date: 2026-12-03 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a8c2e5f1d473'
down_revision: Union[str, None] = 'f4b8d1e6a259'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("saga_members") as batch:
        batch.add_column(sa.Column("tactical_aa", sa.Boolean(), nullable=False, server_default="0"))
        batch.add_column(sa.Column("tactical_shadows", sa.Boolean(), nullable=False, server_default="0"))


def downgrade() -> None:
    with op.batch_alter_table("saga_members") as batch:
        batch.drop_column("tactical_shadows")
        batch.drop_column("tactical_aa")
