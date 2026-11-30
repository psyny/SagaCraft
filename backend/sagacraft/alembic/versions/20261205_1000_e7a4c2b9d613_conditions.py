"""Conditions on characters (plan 76): the applied conditions of a character (an instance's are its card's)

Revision ID: e7a4c2b9d613
Revises: c3d9a1f7b582
Create Date: 2026-12-05 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e7a4c2b9d613'
down_revision: Union[str, None] = 'c3d9a1f7b582'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("resources") as batch:
        batch.add_column(sa.Column("conditions", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("resources") as batch:
        batch.drop_column("conditions")
