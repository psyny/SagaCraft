"""character builds (plan 100): a character's picks, generated scores and what its bonuses add

Revision ID: c7a4e9d1b352
Revises: b6e3f19a4c27
Create Date: 2026-12-27 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c7a4e9d1b352'
down_revision: Union[str, None] = 'b6e3f19a4c27'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('resources', sa.Column('build', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('resources', 'build')
