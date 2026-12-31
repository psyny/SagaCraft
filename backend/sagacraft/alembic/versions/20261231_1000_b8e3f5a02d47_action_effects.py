"""action effects (plan 141): what plays over a character when something is done

Revision ID: b8e3f5a02d47
Revises: a7d2e4b91c36
Create Date: 2026-12-31 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b8e3f5a02d47'
down_revision: Union[str, None] = 'a7d2e4b91c36'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'action_effects',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('saga_id', sa.Integer(), sa.ForeignKey('sagas.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=80), nullable=False),
        sa.Column('data', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_action_effects_saga_id', 'action_effects', ['saga_id'])


def downgrade() -> None:
    op.drop_index('ix_action_effects_saga_id', table_name='action_effects')
    op.drop_table('action_effects')
