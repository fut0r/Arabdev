"""Layered anti-abuse defense for ArabDev.

Defenses applied alongside Cloudflare Turnstile and the human pass:
1. Permanent sliding-window publishing limits keyed on user ID and trust tier (apply beyond day 1).
2. Safe URL normalization, risky executable/IP blocking, and domain-repetition analysis.
3. Explainable deterministic spam scoring (no paid LLM APIs):
   - link repetition across recent posts from the same account
   - affiliate/tracking parameter density (UTM, ref, aff, etc.)
   - near-duplicate title and content similarity (shingled Jaccard + SequenceMatcher)
   - posting velocity and account risk signals
4. High-score posts are quarantined (`hidden_at = now`) for human moderation review rather
   than silently permanently banning users.
5. Throwaway email blocklist and form honeypot rejection.
"""

import logging
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import timedelta
from difflib import SequenceMatcher
from urllib.parse import parse_qsl, urlsplit

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.core.errors import UnprocessableEntity
from app.core.permissions import is_admin
from app.core.rate_limit import limit_identifier
from app.models import Comment, Post, User
from app.services import security_events, trust_service
from app.utils.time import utcnow

logger = logging.getLogger("arabdev.spam")

NEW_ACCOUNT_AGE = timedelta(hours=24)
# Retained for backward compatibility with existing tests/imports; enforced dynamically via trust_service.
NEW_ACCOUNT_POSTS_PER_24H = 2
ESTABLISHED_POSTS_PER_24H = 5
NEW_ACCOUNT_COMMENTS_PER_HOUR = 5
ESTABLISHED_COMMENTS_PER_HOUR = 20
NEW_ACCOUNT_MAX_LINKS = 2
DUPLICATE_WINDOW = timedelta(hours=24)
RECENT_DOMAIN_WINDOW = timedelta(days=7)
# Comments shorter than this may repeat: "Thanks!" and "+1" are not spam.
DUPLICATE_MIN_COMMENT_LENGTH = 20

MONITOR_THRESHOLD = 35
REVIEW_THRESHOLD = 60
BLOCK_THRESHOLD = 95

_HREF = re.compile(r'href="([^"]+)"', re.IGNORECASE)
_BARE_URL = re.compile(r"(?:https?://|www\.)[^\s<>\"']+", re.IGNORECASE)
_PROGRAM = re.compile(r"\.(?:apk|bat|cmd|dll|dmg|exe|jar|msi|pif|ps1|scr|vbs|wsf)$", re.IGNORECASE)
_IP_HOST = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")
_WORD_RE = re.compile(r"[\w\u0600-\u06ff]+", re.UNICODE)

# Tracking and affiliate query params; legitimate links may carry one or two, spam carries many.
_TRACKING_PARAMS = frozenset(
    {
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "utm_term",
        "utm_content",
        "ref",
        "referrer",
        "aff",
        "affiliate",
        "aff_id",
        "partner",
        "tag",
        "gclid",
        "fbclid",
        "mc_eid",
    }
)

# Common reputable developer/documentation domains exempt from repetitive-domain spam penalty.
_SAFE_DEV_DOMAINS = frozenset(
    {
        "github.com",
        "gist.github.com",
        "gitlab.com",
        "stackoverflow.com",
        "developer.mozilla.org",
        "docs.python.org",
        "fastapi.tiangolo.com",
        "react.dev",
        "postgresql.org",
        "arabdev.site",
        "wiki.arabdev.site",
        "youtube.com",
        "youtu.be",
        "npmjs.com",
        "pypi.org",
        "arxiv.org",
    }
)

# Services that hand out inboxes which vanish after minutes or hours. Subdomains count too.
DISPOSABLE_DOMAINS = frozenset(
    {
        "10minutemail.com", "10minutemail.net", "1secmail.com", "1secmail.net", "1secmail.org",
        "20minutemail.com", "anonbox.net", "armyspy.com", "burnermail.io", "crazymailing.com",
        "cuvox.de", "dayrep.com", "discard.email", "discardmail.com", "dispostable.com",
        "einrot.com", "emailfake.com", "emailondeck.com", "emlpro.com", "emltmp.com",
        "fakeinbox.com", "fakemail.net", "fakemailgenerator.com", "fleckens.hu", "getnada.com",
        "grr.la", "guerrillamail.biz", "guerrillamail.com", "guerrillamail.de", "guerrillamail.info",
        "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "gustr.com",
        "harakirimail.com", "inboxkitten.com", "jourrapide.com", "linshiyouxiang.net", "luxusmail.org",
        "mail.gw", "mail.tm", "mailcatch.com", "maildrop.cc", "mailforspam.com", "mailinator.com",
        "mailinator.net", "mailinator2.com", "mailnesia.com", "mailnull.com", "mailpoof.com",
        "minuteinbox.com", "mintemail.com", "moakt.com", "mohmal.com", "mvrht.com", "mytemp.email",
        "nada.email", "owlymail.com", "pokemail.net", "rhyta.com", "sharklasers.com", "smailpro.com",
        "spam4.me", "spambox.us", "spamex.com", "spamgourmet.com", "superrito.com", "teleworm.us",
        "temp-mail.io", "temp-mail.org", "tempail.com", "tempemail.co", "tempinbox.com",
        "tempmail.com", "tempmail.dev", "tempmail.net", "tempmail.plus", "tempmailaddress.com",
        "tempmailo.com", "tempr.email", "throwawaymail.com", "tmail.ws", "tmpmail.net",
        "tmpmail.org", "trashmail.com", "trashmail.de", "trashmail.net", "yopmail.com",
        "yopmail.fr", "yopmail.net",
    }
)  # fmt: skip


@dataclass
class SpamAssessment:
    score: int = 0
    action: str = "allow"  # "allow" | "monitor" | "review" | "block"
    reasons: list[str] = field(default_factory=list)
    domains: list[str] = field(default_factory=list)
    primary_domain: str | None = None


def is_new_account(user: User) -> bool:
    return not is_admin(user) and user.created_at > utcnow() - NEW_ACCOUNT_AGE


def links_in(*, html: str = "", text: str = "", extra: tuple[str, ...] = ()) -> set[str]:
    """Distinct addresses in a piece of content: linked ones, typed-out ones, and any extra ones."""
    found = {match.rstrip(".,);:") for match in _HREF.findall(html)}
    found |= {match.rstrip(".,);:") for match in _BARE_URL.findall(text)}
    return {url for url in (found | set(extra)) if url and url.strip()}


def normalize_domain(url: str) -> str | None:
    """Extract a normalized lowercase hostname without leading `www.`."""
    try:
        parts = urlsplit(url if "://" in url else f"https://{url}")
        host = (parts.hostname or "").strip().lower().rstrip(".")
        if host.startswith("www."):
            host = host[4:]
        return host or None
    except ValueError:
        return None


def tracking_param_count(url: str) -> int:
    try:
        parts = urlsplit(url if "://" in url else f"https://{url}")
        return sum(1 for k, _ in parse_qsl(parts.query) if k.lower() in _TRACKING_PARAMS)
    except ValueError:
        return 0


def is_risky(url: str) -> bool:
    parts = urlsplit(url if "://" in url else f"http://{url}")
    return bool(_PROGRAM.search(parts.path) or _IP_HOST.match(parts.hostname or ""))


def _tokens(text: str) -> list[str]:
    return [t.lower() for t in _WORD_RE.findall(text or "")]


def content_similarity(a: str, b: str) -> float:
    """Lightweight deterministic similarity using 3-word shingles Jaccard + SequenceMatcher fallback.

    Short snippets (< 40 chars or < 6 words) are skipped here because the exact-duplicate check
    already blocks copy-paste floods without flagging normal short titles/posts.
    """
    if len((a or "").strip()) < 40 or len((b or "").strip()) < 40:
        return 0.0
    ta, tb = _tokens(a), _tokens(b)
    if len(ta) < 6 or len(tb) < 6:
        return 0.0
    sa = {" ".join(ta[i : i + 3]) for i in range(len(ta) - 2)}
    sb = {" ".join(tb[i : i + 3]) for i in range(len(tb) - 2)}
    if sa and sb:
        jaccard = len(sa & sb) / len(sa | sb)
        if jaccard >= 0.45:
            return jaccard
    if abs(len(a) - len(b)) / max(len(a), len(b), 1) > 0.5:
        return 0.0
    return SequenceMatcher(None, a[:1500].lower(), b[:1500].lower()).ratio()


def check_links(author: User, links: set[str], field: str, db: Session | None = None) -> None:
    if is_admin(author):
        return
    if any(is_risky(url) for url in links):
        if db is not None:
            security_events.record_event(
                db,
                event_type="risky_link_blocked",
                severity="high",
                score=90,
                user_id=author.id,
                domain=next((normalize_domain(u) for u in links if is_risky(u)), None),
                reasons=["executable_or_ip_link"],
            )
        raise UnprocessableEntity(
            "Links to executable downloads or bare IP addresses are not allowed.", "risky_link", field=field
        )
    if is_new_account(author) and len(links) > NEW_ACCOUNT_MAX_LINKS:
        raise UnprocessableEntity(
            f"New accounts can add up to {NEW_ACCOUNT_MAX_LINKS} links during their first day.",
            "too_many_links",
            field=field,
        )


def assess_post(
    db: Session,
    author: User,
    *,
    title: str | None,
    html: str,
    text: str,
    links: set[str],
    exclude_post_id: int | None = None,
) -> SpamAssessment:
    """Compute an explainable spam score for a post create or edit."""
    if is_admin(author):
        return SpamAssessment()

    trust = trust_service.assess(db, author)
    score = 0
    reasons: list[str] = []

    domains = [d for d in (normalize_domain(url) for url in links) if d]
    external_domains = [d for d in domains if d not in _SAFE_DEV_DOMAINS]
    domain_counts = Counter(external_domains)

    # Account risk signal
    if trust.level == "new":
        score += 10
        reasons.append("new_account_trust")
    if author.email_verified_at is None:
        score += 15
        reasons.append("unverified_email")

    # Tracking / affiliate parameter density
    tracking_hits = sum(tracking_param_count(url) for url in links)
    if tracking_hits >= 3:
        score += 25
        reasons.append(f"heavy_tracking_params:{tracking_hits}")
    elif tracking_hits >= 2:
        score += 10
        reasons.append(f"tracking_params:{tracking_hits}")

    # Excessive external links relative to content length
    word_count = len(_tokens(text))
    if len(external_domains) > trust.max_links:
        score += 25
        reasons.append(f"excessive_links:{len(external_domains)}")
    elif word_count < 60 and len(external_domains) >= 2:
        score += 20
        reasons.append("link_heavy_short_post")

    # Check recent posts by the same author for domain repetition & similarity
    stmt = (
        select(Post)
        .where(
            Post.author_id == author.id,
            Post.created_at > utcnow() - RECENT_DOMAIN_WINDOW,
        )
        .order_by(Post.created_at.desc())
        .limit(15)
    )
    if exclude_post_id is not None:
        stmt = stmt.where(Post.id != exclude_post_id)
    recent_posts = list(db.scalars(stmt).unique())

    # Posting velocity in the last hour
    one_hour_ago = utcnow() - timedelta(hours=1)
    recent_hour_count = sum(1 for p in recent_posts if p.created_at >= one_hour_ago)
    if recent_hour_count >= 3:
        score += 20
        reasons.append(f"high_velocity:{recent_hour_count}/h")

    # Repeated external domains across recent posts
    repeated_domain: str | None = None
    max_domain_repeat = 0
    if external_domains and recent_posts:
        prior_domains: Counter[str] = Counter()
        for post in recent_posts:
            prior_links = links_in(
                html=post.content_html,
                text=post.content_text,
                extra=(post.link_url or "", post.repository_url or "", post.demo_url or ""),
            )
            for dom in {d for d in (normalize_domain(u) for u in prior_links) if d and d not in _SAFE_DEV_DOMAINS}:
                prior_domains[dom] += 1
        for dom in set(external_domains):
            count = prior_domains.get(dom, 0)
            if count > max_domain_repeat:
                max_domain_repeat = count
                repeated_domain = dom
        if max_domain_repeat >= 3:
            score += 35
            reasons.append(f"repeated_domain:{repeated_domain}:{max_domain_repeat + 1}x")
        elif max_domain_repeat >= 2:
            score += 20
            reasons.append(f"repeated_domain:{repeated_domain}:{max_domain_repeat + 1}x")

    # Similarity against recent posts
    max_sim = 0.0
    for post in recent_posts[:10]:
        text_sim = content_similarity(text, post.content_text)
        title_sim = content_similarity(title or "", post.title or "") if title and post.title else 0.0
        max_sim = max(max_sim, text_sim, title_sim * 0.9)
    if max_sim >= 0.85:
        score += 55
        reasons.append(f"near_duplicate_content:{max_sim:.2f}")
    elif max_sim >= 0.65:
        score += 25
        reasons.append(f"similar_content:{max_sim:.2f}")

    # Primary domain to surface in admin security views
    primary_domain = repeated_domain or (domain_counts.most_common(1)[0][0] if domain_counts else None)
    score = min(100, score)

    if score >= BLOCK_THRESHOLD:
        action = "block"
    elif score >= REVIEW_THRESHOLD:
        action = "review"
    elif score >= MONITOR_THRESHOLD:
        action = "monitor"
    else:
        action = "allow"

    return SpamAssessment(
        score=score,
        action=action,
        reasons=reasons,
        domains=sorted(set(external_domains)),
        primary_domain=primary_domain,
    )


def check_new_post(
    db: Session,
    author: User,
    *,
    title: str | None = None,
    html: str,
    text: str,
    link_url: str | None,
    extra_links: tuple[str, ...] = (),
) -> SpamAssessment:
    if is_admin(author):
        return SpamAssessment()
    links = links_in(html=html, text=text, extra=(link_url or "", *extra_links))
    check_links(author, links, "content_html", db=db)

    duplicate = db.scalar(
        select(
            exists().where(
                Post.author_id == author.id,
                Post.content_text == text,
                Post.created_at > utcnow() - DUPLICATE_WINDOW,
            )
        )
    )
    if duplicate:
        security_events.record_event(
            db,
            event_type="duplicate_post_blocked",
            severity="medium",
            score=70,
            user_id=author.id,
            reasons=["exact_duplicate_24h"],
            commit=True,
        )
        raise UnprocessableEntity("You already posted this.", "duplicate_post", field="content_html")

    trust = trust_service.assess(db, author)
    # Permanent per-user 24h sliding-window publishing limit (applies beyond the first day).
    limit_identifier("user_post_24h", str(author.id), trust.posts_per_24h, 86400)

    assessment = assess_post(db, author, title=title, html=html, text=text, links=links)
    if assessment.action == "block":
        security_events.record_event(
            db,
            event_type="spam_post_blocked",
            severity="high",
            score=assessment.score,
            user_id=author.id,
            domain=assessment.primary_domain,
            reasons=assessment.reasons,
            commit=True,
        )
        raise UnprocessableEntity(
            "This post was blocked by automated spam checks. Reduce promotional links or duplicate text.",
            "spam_detected",
            field="content_html",
        )
    return assessment


def check_updated_post(
    db: Session,
    author: User,
    post_id: int,
    *,
    title: str | None = None,
    html: str,
    text: str,
    link_url: str | None,
    extra_links: tuple[str, ...] = (),
) -> SpamAssessment:
    """Prevent clean-publish-then-spam-edit bypasses."""
    if is_admin(author):
        return SpamAssessment()
    links = links_in(html=html, text=text, extra=(link_url or "", *extra_links))
    check_links(author, links, "content_html", db=db)
    assessment = assess_post(db, author, title=title, html=html, text=text, links=links, exclude_post_id=post_id)
    if assessment.action == "block":
        security_events.record_event(
            db,
            event_type="spam_edit_blocked",
            severity="high",
            score=assessment.score,
            user_id=author.id,
            post_id=post_id,
            domain=assessment.primary_domain,
            reasons=assessment.reasons,
            commit=True,
        )
        raise UnprocessableEntity(
            "This update was blocked by automated spam checks.",
            "spam_detected",
            field="content_html",
        )
    return assessment


def check_new_comment(db: Session, author: User, content: str) -> None:
    if is_admin(author):
        return
    links = links_in(text=content)
    check_links(author, links, "content", db=db)
    if len(content) >= DUPLICATE_MIN_COMMENT_LENGTH:
        duplicate = db.scalar(
            select(
                exists().where(
                    Comment.author_id == author.id,
                    Comment.content == content,
                    Comment.created_at > utcnow() - DUPLICATE_WINDOW,
                )
            )
        )
        if duplicate:
            raise UnprocessableEntity("You already wrote this comment.", "duplicate_comment", field="content")
    trust = trust_service.assess(db, author)
    # Permanent per-user hourly sliding-window comment limit.
    limit_identifier("user_comment_1h", str(author.id), trust.comments_per_hour, 3600)


def is_disposable(email: str) -> bool:
    domain = email.rsplit("@", 1)[-1].strip().lower().rstrip(".")
    parts = domain.split(".")
    return any(".".join(parts[i:]) in DISPOSABLE_DOMAINS for i in range(len(parts) - 1))


def ensure_real_inbox(email: str) -> None:
    if is_disposable(email):
        raise UnprocessableEntity(
            "Use an email address you'll keep. Temporary inboxes can't be used.", "email_disposable", field="email"
        )


def ensure_no_honeypot(value: str | None, *, form: str) -> None:
    """The hidden field is empty for people. A value means a script filled in every field it found."""
    if value:
        logger.warning("Honeypot filled on the %s form; request refused", form)
        raise UnprocessableEntity("We couldn't complete this. Please try again.", "request_rejected")
