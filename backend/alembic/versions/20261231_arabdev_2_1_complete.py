"""Additive ArabDev 2.1 completion schema: profile pinning, field privacy, project contributors, appeals.

Revision ID: ad20261232
Revises: ad20261231
"""

import sqlalchemy as sa
from alembic import op

revision = "ad20261232"
down_revision = "ad20261231"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("profiles", sa.Column("pinned_post_ids", sa.JSON(), nullable=True))
    op.add_column("profiles", sa.Column("privacy_settings", sa.JSON(), nullable=True))
    op.add_column("posts", sa.Column("contributors", sa.JSON(), nullable=True))
    op.add_column("drafts", sa.Column("contributors", sa.JSON(), nullable=True))

    op.create_table(
        "moderation_appeals",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "post_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("posts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="open"),
        sa.Column(
            "moderator_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("resolution_note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_mod_appeals_status_created_at", "moderation_appeals", ["status", "created_at"])
    op.create_index("ix_moderation_appeals_user_id", "moderation_appeals", ["user_id"])
    op.create_index("ix_moderation_appeals_post_id", "moderation_appeals", ["post_id"])


def downgrade() -> None:
    op.drop_index("ix_moderation_appeals_post_id", table_name="moderation_appeals")
    op.drop_index("ix_moderation_appeals_user_id", table_name="moderation_appeals")
    op.drop_index("ix_mod_appeals_status_created_at", table_name="moderation_appeals")
    op.drop_table("moderation_appeals")
    op.drop_column("drafts", "contributors")
    op.drop_column("posts", "contributors")
    op.drop_column("profiles", "privacy_settings")
    op.drop_column("profiles", "pinned_post_ids")
