"""Generalized OAuth/OIDC identities and cached public GitHub developer profiles."""

from datetime import datetime

from sqlalchemy import JSON, Boolean, ForeignKey, Index, String, Text, UniqueConstraint, true
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.types import ID, UTCDateTime
from app.utils.time import utcnow


class UserIdentity(Base):
    """A linked external authentication identity (Google OIDC, GitHub OAuth, ...).

    Accounts are keyed strictly by `(provider, provider_user_id)` — never by email alone.
    Optional access tokens are stored Fernet-encrypted via `app.core.crypto`.
    """

    __tablename__ = "user_identities"
    __table_args__ = (
        UniqueConstraint("provider", "provider_user_id", name="uq_user_identities_provider_uid"),
        UniqueConstraint("user_id", "provider", name="uq_user_identities_user_provider"),
        Index("ix_user_identities_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(ID, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ID, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(24), nullable=False)
    provider_user_id: Mapped[str] = mapped_column(String(128), nullable=False)
    provider_username: Mapped[str | None] = mapped_column(String(100), nullable=True)
    provider_email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    # Fernet-encrypted access token (only stored when needed for public profile sync).
    access_token_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    scopes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
    last_verified_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class GitHubProfile(Base):
    """Cached public GitHub showcase preferences and snapshot for a developer profile."""

    __tablename__ = "github_profiles"

    user_id: Mapped[int] = mapped_column(ID, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    github_username: Mapped[str] = mapped_column(String(100), index=True)
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    bio: Mapped[str | None] = mapped_column(String(500), nullable=True)
    profile_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    public_repos_count: Mapped[int] = mapped_column(default=0)
    followers_count: Mapped[int] = mapped_column(default=0)
    # Repositories explicitly chosen by the user to showcase on ArabDev.
    selected_repos: Mapped[list[str]] = mapped_column(JSON, default=list)
    show_on_profile: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    show_contributions: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    synced_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
