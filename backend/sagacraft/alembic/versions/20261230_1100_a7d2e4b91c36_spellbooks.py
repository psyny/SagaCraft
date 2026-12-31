"""spellbooks (plan 122): an account's spellbooks, kept for the Spellbook tool

Revision ID: a7d2e4b91c36
Revises: f4c9d1a37b52
Create Date: 2026-12-30 11:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a7d2e4b91c36'
down_revision: Union[str, None] = 'f4c9d1a37b52'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'spellbooks',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('name', sa.String(length=80), nullable=False),
        sa.Column('data', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_spellbooks_user_id', 'spellbooks', ['user_id'])


def downgrade() -> None:
    op.drop_index('ix_spellbooks_user_id', table_name='spellbooks')
    op.drop_table('spellbooks')
