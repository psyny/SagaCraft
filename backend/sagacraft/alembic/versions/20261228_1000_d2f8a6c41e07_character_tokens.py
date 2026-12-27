"""character tokens (plan 105): what lets a player create a character, at a level

Revision ID: d2f8a6c41e07
Revises: c7a4e9d1b352
Create Date: 2026-12-28 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd2f8a6c41e07'
down_revision: Union[str, None] = 'c7a4e9d1b352'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'character_tokens',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('saga_id', sa.Integer(), sa.ForeignKey('sagas.id', ondelete='CASCADE'), nullable=False),
        sa.Column('member_id', sa.Integer(), sa.ForeignKey('saga_members.id', ondelete='CASCADE'), nullable=False),
        sa.Column('level', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('type_key', sa.String(length=80), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index('ix_character_tokens_saga_id', 'character_tokens', ['saga_id'])
    op.create_index('ix_character_tokens_member_id', 'character_tokens', ['member_id'])


def downgrade() -> None:
    op.drop_index('ix_character_tokens_member_id', table_name='character_tokens')
    op.drop_index('ix_character_tokens_saga_id', table_name='character_tokens')
    op.drop_table('character_tokens')
