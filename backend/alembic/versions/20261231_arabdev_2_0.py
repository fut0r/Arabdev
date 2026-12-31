"""ArabDev 2.0 additive schema: public post IDs, multi-provider identities, GitHub profiles,
profile customization, project status, security events, and moderation audit logs.
"""

import secrets

import sqlalchemy as sa
from alembic import op

revision = "ad20261231"
down_revision = "ad1411123"
branch_labels = None
depends_on = None

_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz"


def _gen_public_id(existing: set[str]) -> str:
    while True:
        candidate = "".join(secrets.choice(_ALPHABET) for _ in range(10))
        if not candidate.isdigit() and candidate not in existing:
            existing.add(candidate)
            return candidate


def upgrade() -> None:
    # --- users ---
    op.add_column("users", sa.Column("has_password", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("users", sa.Column("trust_override", sa.String(16), nullable=True))

    # --- profiles ---
    op.add_column("profiles", sa.Column("github_url", sa.String(200), nullable=True))
    op.add_column("profiles", sa.Column("linkedin_url", sa.String(200), nullable=True))
    op.add_column("profiles", sa.Column("twitter_url", sa.String(200), nullable=True))
    op.add_column("profiles", sa.Column("skills", sa.JSON(), nullable=True))
    op.add_column("profiles", sa.Column("availability", sa.String(24), nullable=True))
    op.add_column("profiles", sa.Column("banner_color", sa.String(7), nullable=True))
    op.add_column("profiles", sa.Column("banner_preset", sa.String(24), nullable=True))
    op.add_column("profiles", sa.Column("banner_media_id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), nullable=True))
    op.create_index("ix_profiles_banner_media_id", "profiles", ["banner_media_id"])
    with op.batch_alter_table("profiles") as batch:
        batch.create_foreign_key(
            "fk_profiles_banner_media_id_media",
            "media",
            ["banner_media_id"],
            ["id"],
            ondelete="SET NULL",
        )

    # --- posts & drafts ---
    op.add_column("posts", sa.Column("public_id", sa.String(16), nullable=True))
    op.add_column("posts", sa.Column("project_status", sa.String(20), nullable=True))
    op.create_index("ix_posts_project_status", "posts", ["project_status"])
    op.add_column("drafts", sa.Column("project_status", sa.String(20), nullable=True))

    # Backfill unique random public_id for every existing post without touching primary keys.
    conn = op.get_bind()
    posts_tbl = sa.table("posts", sa.column("id", sa.Integer()), sa.column("public_id", sa.String(16)))
    existing_ids: set[str] = {
        row[0] for row in conn.execute(sa.select(posts_tbl.c.public_id).where(posts_tbl.c.public_id.is_not(None)))
    }
    rows = conn.execute(sa.select(posts_tbl.c.id).where(posts_tbl.c.public_id.is_(None))).all()
    for (post_id,) in rows:
        pid = _gen_public_id(existing_ids)
        conn.execute(posts_tbl.update().where(posts_tbl.c.id == post_id).values(public_id=pid))

    with op.batch_alter_table("posts") as batch:
        batch.alter_column("public_id", existing_type=sa.String(16), nullable=False)
        batch.create_index("ix_posts_public_id", ["public_id"], unique=True)

    # --- user_identities ---
    op.create_table(
        "user_identities",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(24), nullable=False),
        sa.Column("provider_user_id", sa.String(128), nullable=False),
        sa.Column("provider_username", sa.String(100), nullable=True),
        sa.Column("provider_email", sa.String(254), nullable=True),
        sa.Column("access_token_enc", sa.Text(), nullable=True),
        sa.Column("scopes", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_verified_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("provider", "provider_user_id", name="uq_user_identities_provider_uid"),
        sa.UniqueConstraint("user_id", "provider", name="uq_user_identities_user_provider"),
    )
    op.create_index("ix_user_identities_user_id", "user_identities", ["user_id"])

    # Backfill existing GitHub identities (keep legacy github_identities table intact for safe rollback).
    inspector = sa.inspect(conn)
    if inspector.has_table("github_identities"):
        legacy = sa.table(
            "github_identities",
            sa.column("github_id", sa.String(32)),
            sa.column("user_id", sa.Integer()),
            sa.column("created_at", sa.DateTime(timezone=True)),
        )
        new_tbl = sa.table(
            "user_identities",
            sa.column("user_id", sa.Integer()),
            sa.column("provider", sa.String(24)),
            sa.column("provider_user_id", sa.String(128)),
            sa.column("created_at", sa.DateTime(timezone=True)),
            sa.column("updated_at", sa.DateTime(timezone=True)),
            sa.column("last_verified_at", sa.DateTime(timezone=True)),
        )
        for github_id, user_id, created_at in conn.execute(sa.select(legacy.c.github_id, legacy.c.user_id, legacy.c.created_at)).all():
            conn.execute(
                new_tbl.insert().values(
                    user_id=user_id,
                    provider="github",
                    provider_user_id=str(github_id),
                    created_at=created_at,
                    updated_at=created_at,
                    last_verified_at=created_at,
                )
            )

    # --- github_profiles ---
    op.create_table(
        "github_profiles",
        sa.Column(
            "user_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("github_username", sa.String(100), nullable=False),
        sa.Column("avatar_url", sa.String(500), nullable=True),
        sa.Column("bio", sa.String(500), nullable=True),
        sa.Column("profile_url", sa.String(500), nullable=True),
        sa.Column("public_repos_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("followers_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("selected_repos", sa.JSON(), nullable=False),
        sa.Column("show_on_profile", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("show_contributions", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_github_profiles_github_username", "github_profiles", ["github_username"])

    # --- security_events ---
    op.create_table(
        "security_events",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column(
            "user_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "post_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("posts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("event_type", sa.String(40), nullable=False),
        sa.Column("severity", sa.String(12), nullable=False, server_default="low"),
        sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("domain", sa.String(255), nullable=True),
        sa.Column("reasons", sa.JSON(), nullable=False),
        sa.Column("ip_hash", sa.String(32), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_security_events_user_id", "security_events", ["user_id"])
    op.create_index("ix_security_events_post_id", "security_events", ["post_id"])
    op.create_index("ix_security_events_domain", "security_events", ["domain"])
    op.create_index("ix_security_events_created_at", "security_events", ["created_at"])
    op.create_index("ix_security_events_type_created_at", "security_events", ["event_type", "created_at"])
    op.create_index("ix_security_events_severity_created_at", "security_events", ["severity", "created_at"])

    # --- moderation_audit_logs ---
    op.create_table(
        "moderation_audit_logs",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column(
            "moderator_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "target_user_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "target_post_id",
            sa.BigInteger().with_variant(sa.Integer(), "sqlite"),
            sa.ForeignKey("posts.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("action", sa.String(50), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_moderation_audit_logs_moderator_id", "moderation_audit_logs", ["moderator_id"])
    op.create_index("ix_moderation_audit_logs_target_user_id", "moderation_audit_logs", ["target_user_id"])
    op.create_index("ix_moderation_audit_logs_target_post_id", "moderation_audit_logs", ["target_post_id"])
    op.create_index("ix_mod_audit_created_at", "moderation_audit_logs", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_mod_audit_created_at", table_name="moderation_audit_logs")
    op.drop_table("moderation_audit_logs")

    op.drop_index("ix_security_events_severity_created_at", table_name="security_events")
    op.drop_index("ix_security_events_type_created_at", table_name="security_events")
    op.drop_table("security_events")

    op.drop_table("github_profiles")
    op.drop_table("user_identities")

    with op.batch_alter_table("posts") as batch:
        batch.drop_index("ix_posts_public_id")
        batch.drop_column("public_id")
    op.drop_index("ix_posts_project_status", table_name="posts")
    op.drop_column("posts", "project_status")
    op.drop_column("drafts", "project_status")

    with op.batch_alter_table("profiles") as batch:
        batch.drop_constraint("fk_profiles_banner_media_id_media", type_="foreignkey")
    op.drop_index("ix_profiles_banner_media_id", table_name="profiles")
    op.drop_column("profiles", "banner_media_id")
    op.drop_column("profiles", "banner_preset")
    op.drop_column("profiles", "banner_color")
    op.drop_column("profiles", "availability")
    op.drop_column("profiles", "skills")
    op.drop_column("profiles", "twitter_url")
    op.drop_column("profiles", "linkedin_url")
    op.drop_column("profiles", "github_url")

    op.drop_column("users", "trust_override")
    op.drop_column("users", "has_password")
