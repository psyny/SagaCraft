"""live freezes (plan 113): the live Stage as each player saw it when the DM paused

Revision ID: e3b7c5f20a18
Revises: d2f8a6c41e07
Create Date: 2026-12-29 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e3b7c5f20a18'
down_revision: Union[str, None] = 'd2f8a6c41e07'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'live_freezes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('saga_id', sa.Integer(), sa.ForeignKey('sagas.id', ondelete='CASCADE'), nullable=False),
        sa.Column('member_id', sa.Integer(), sa.ForeignKey('saga_members.id', ondelete='CASCADE'), nullable=True),
        sa.Column('view', sa.JSON(), nullable=True),
    )
    op.create_index('ix_live_freezes_saga_id', 'live_freezes', ['saga_id'])


def downgrade() -> None:
    op.drop_index('ix_live_freezes_saga_id', table_name='live_freezes')
    op.drop_table('live_freezes')
