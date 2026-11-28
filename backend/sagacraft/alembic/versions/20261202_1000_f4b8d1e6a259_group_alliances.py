"""Alliances between character groups (plan 62): allies or enemies (none set: neutral); defaults written

Revision ID: f4b8d1e6a259
Revises: e2a9c4f7b318
Create Date: 2026-12-02 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f4b8d1e6a259'
down_revision: Union[str, None] = 'e2a9c4f7b318'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "character_group_alliances",
        sa.Column("saga_id", sa.Integer(), sa.ForeignKey("sagas.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("group_a", sa.Integer(), sa.ForeignKey("character_groups.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("group_b", sa.Integer(), sa.ForeignKey("character_groups.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("state", sa.String(10), nullable=False),
    )
    # The defaults for every Saga's groups: player parties are enemies of the other groups, allies of each other
    conn = op.get_bind()
    groups = conn.execute(sa.text("SELECT id, saga_id, player_party FROM character_groups ORDER BY id")).fetchall()
    table = sa.table("character_group_alliances", sa.column("saga_id", sa.Integer), sa.column("group_a", sa.Integer),
                     sa.column("group_b", sa.Integer), sa.column("state", sa.String))
    rows = []
    for i, a in enumerate(groups):
        for b in groups[i + 1:]:
            if a.saga_id != b.saga_id or not (a.player_party or b.player_party):
                continue
            rows.append({"saga_id": a.saga_id, "group_a": min(a.id, b.id), "group_b": max(a.id, b.id),
                         "state": "ally" if a.player_party and b.player_party else "enemy"})
    if rows:
        op.bulk_insert(table, rows)


def downgrade() -> None:
    op.drop_table("character_group_alliances")
