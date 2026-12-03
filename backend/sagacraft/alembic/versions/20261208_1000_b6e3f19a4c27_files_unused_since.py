"""storage cleanup (plan 95): when a cleanup first found an uploaded picture unused (None: in use, or not checked yet)

Revision ID: b6e3f19a4c27
Revises: d4b8f2a6c915
Create Date: 2026-12-08 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b6e3f19a4c27'
down_revision: Union[str, None] = 'd4b8f2a6c915'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('files', sa.Column('unused_since', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('files', 'unused_since')
