"""Undo stacks (plan 75): the steps of each Stage's Play and Build stacks and of each map's

Revision ID: c3d9a1f7b582
Revises: a8c2e5f1d473
Create Date: 2026-12-04 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c3d9a1f7b582'
down_revision: Union[str, None] = 'a8c2e5f1d473'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "undo_steps",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("saga_id", sa.Integer(), sa.ForeignKey("sagas.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scope", sa.String(10), nullable=False),
        sa.Column("scope_id", sa.Integer(), nullable=False),
        sa.Column("stack", sa.String(10), nullable=False),
        sa.Column("label", sa.String(300), nullable=False),
        sa.Column("member_id", sa.Integer(), sa.ForeignKey("saga_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("changes", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("undone_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_undo_steps_saga_id", "undo_steps", ["saga_id"])
    op.create_index("ix_undo_steps_stack", "undo_steps", ["scope", "scope_id", "stack"])


def downgrade() -> None:
    op.drop_index("ix_undo_steps_stack", table_name="undo_steps")
    op.drop_index("ix_undo_steps_saga_id", table_name="undo_steps")
    op.drop_table("undo_steps")
