"""Documents (plan 88): system relationships (a document's main subject, its citations), and members' bookmarks in
documents with who sees each member's

Revision ID: a1d5c8e2f417
Revises: e7a4c2b9d613
Create Date: 2026-12-06 10:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1d5c8e2f417'
down_revision: Union[str, None] = 'e7a4c2b9d613'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("relationships") as batch:
        batch.add_column(sa.Column("system", sa.String(length=12), nullable=True))
    op.create_table(
        "document_bookmarks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("saga_id", sa.Integer(), sa.ForeignKey("sagas.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("resources.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("member_id", sa.Integer(), sa.ForeignKey("saga_members.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("page_id", sa.String(length=40), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("anchor", sa.JSON(), nullable=False),
        sa.Column("note", sa.String(length=200), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "document_bookmark_shares",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("resources.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("member_id", sa.Integer(), sa.ForeignKey("saga_members.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("visibility", sa.JSON(), nullable=False),
        sa.UniqueConstraint("document_id", "member_id", name="uq_bookmark_share"),
    )


def downgrade() -> None:
    op.drop_table("document_bookmark_shares")
    op.drop_table("document_bookmarks")
    with op.batch_alter_table("relationships") as batch:
        batch.drop_column("system")
