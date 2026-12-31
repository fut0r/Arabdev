"""Manage linked OAuth/OIDC provider identities safely."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.models import GitHubIdentity, GitHubProfile, User, UserIdentity

VALID_PROVIDERS = frozenset({"github", "google"})


def list_identities(db: Session, user: User) -> list[UserIdentity]:
    return list(
        db.scalars(
            select(UserIdentity)
            .where(UserIdentity.user_id == user.id)
            .order_by(UserIdentity.created_at.asc())
        )
    )


def disconnect(db: Session, user: User, provider: str) -> None:
    provider = provider.strip().lower()
    if provider not in VALID_PROVIDERS:
        raise NotFound("Unknown identity provider", "provider_not_found")
    identities = list_identities(db, user)
    target = next((item for item in identities if item.provider == provider), None)
    if target is None:
        raise NotFound(f"{provider.title()} is not connected to this account", "identity_not_found")

    # Prevent users from locking themselves out of their own account.
    if not user.has_password and len(identities) <= 1:
        raise Conflict(
            "Add a password or connect another provider before disconnecting your only sign-in method.",
            "last_auth_method",
        )

    db.delete(target)
    if provider == "github":
        db.execute(delete(GitHubIdentity).where(GitHubIdentity.user_id == user.id))
        db.execute(delete(GitHubProfile).where(GitHubProfile.user_id == user.id))
    db.commit()
