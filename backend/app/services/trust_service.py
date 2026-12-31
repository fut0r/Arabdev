"""Transparent, multi-signal account trust calculation.

Trust tiers guide rate limits and spam scrutiny without punishing active contributors or
relying on account age alone:
- new: newly registered or unverified accounts (tighter publishing/link caps).
- regular: verified accounts with clean activity or established age.
- trusted: established accounts with accepted/clean contributions and no recent violations.
"""

from dataclasses import dataclass
from datetime import timedelta
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.permissions import is_admin, is_restricted
from app.models import Comment, Post, Report, User
from app.utils.time import utcnow

TrustLevel = Literal["new", "regular", "trusted"]
VALID_OVERRIDES = frozenset({"new", "regular", "trusted"})


@dataclass(frozen=True)
class TrustAssessment:
    level: TrustLevel
    score: int
    reasons: list[str]
    posts_per_24h: int
    comments_per_hour: int
    max_links: int


_LIMITS: dict[TrustLevel, tuple[int, int, int]] = {
    "new": (2, 5, 2),
    "regular": (5, 20, 8),
    "trusted": (8, 30, 16),
}


def assess(db: Session, user: User) -> TrustAssessment:
    if is_admin(user):
        return TrustAssessment("trusted", 100, ["moderator"], 100, 100, 50)

    now = utcnow()
    age_days = max(0, (now - user.created_at).days)
    verified = user.email_verified_at is not None

    clean_posts = (
        db.scalar(
            select(func.count())
            .select_from(Post)
            .where(Post.author_id == user.id, Post.hidden_at.is_(None))
        )
        or 0
    )
    comments_count = (
        db.scalar(select(func.count()).select_from(Comment).where(Comment.author_id == user.id)) or 0
    )
    actioned_reports = (
        db.scalar(
            select(func.count())
            .select_from(Report)
            .where(
                Report.post_author_id == user.id,
                Report.status == "actioned",
                Report.resolved_at >= now - timedelta(days=180),
            )
        )
        or 0
    )

    score = 0
    reasons: list[str] = []
    if verified:
        score += 20
        reasons.append("email_verified")
    else:
        reasons.append("email_unverified")

    if age_days >= 30:
        score += 25
        reasons.append("account_age_30d+")
    elif age_days >= 7:
        score += 15
        reasons.append("account_age_7d+")
    elif age_days >= 1:
        score += 5
        reasons.append("account_age_1d+")
    else:
        reasons.append("account_new")

    if clean_posts >= 5:
        score += 25
        reasons.append("accepted_posts_5+")
    elif clean_posts >= 2:
        score += 15
        reasons.append("accepted_posts_2+")
    elif clean_posts >= 1:
        score += 8
        reasons.append("accepted_posts_1+")

    if comments_count >= 10:
        score += 20
        reasons.append("community_participation_high")
    elif comments_count >= 3:
        score += 10
        reasons.append("community_participation")

    if actioned_reports > 0:
        penalty = min(60, actioned_reports * 25)
        score -= penalty
        reasons.append(f"confirmed_violations:{actioned_reports}")
    if is_restricted(user):
        score -= 30
        reasons.append("currently_restricted")

    score = max(0, min(100, score))

    if user.trust_override in VALID_OVERRIDES:
        level: TrustLevel = user.trust_override  # type: ignore[assignment]
        reasons.append(f"admin_override:{level}")
    elif not verified or age_days < 1 or actioned_reports >= 2:
        level = "new"
    elif score >= 65 and age_days >= 14 and clean_posts >= 2 and actioned_reports == 0:
        level = "trusted"
    elif score >= 30 or age_days >= 3:
        level = "regular"
    else:
        level = "new"

    posts_limit, comments_limit, max_links = _LIMITS[level]
    return TrustAssessment(level, score, reasons, posts_limit, comments_limit, max_links)
