"""member characters (plan 120): the characters each member controls, kept on the member

Revision ID: f4c9d1a37b52
Revises: e3b7c5f20a18
Create Date: 2026-12-30 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f4c9d1a37b52'
down_revision: Union[str, None] = 'e3b7c5f20a18'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('saga_members', sa.Column('characters', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('saga_members', 'characters')
