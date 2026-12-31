"""Admin Security & Abuse Center service."""

from collections import Counter
from datetime import timedelta

from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import Forbidden, NotFound
from app.core.permissions import is_admin, is_restricted
from app.models import ModerationAppeal, ModerationAuditLog, Post, Report, SecurityEvent, User
from app.services import presenters, security_events, spam_guard, trust_service
from app.services.auth_service import revoke_all_sessions
from app.services.post_service import remove_post
from app.utils.time import utcnow


def overview(db: Session) -> dict:
    now = utcnow()
    last_7d = now - timedelta(days=7)

    # Event counts by type (last 7 days)
    event_rows = db.execute(
        select(SecurityEvent.event_type, func.count())
        .where(SecurityEvent.created_at >= last_7d)
        .group_by(SecurityEvent.event_type)
    ).all()
    event_counts = {event_type: int(count) for event_type, count in event_rows}

    # Repeated external domains from security events + recent posts
    domain_rows = db.execute(
        select(SecurityEvent.domain, func.count())
        .where(SecurityEvent.domain.is_not(None), SecurityEvent.created_at >= last_7d)
        .group_by(SecurityEvent.domain)
        .order_by(desc(func.count()))
        .limit(15)
    ).all()
    domain_counter: Counter[str] = Counter({d: int(c) for d, c in domain_rows if d})

    recent_posts = list(
        db.scalars(select(Post).where(Post.created_at >= now - timedelta(days=14)).limit(200)).unique()
    )
    domain_authors: dict[str, set[int]] = {}
    for post in recent_posts:
        links = spam_guard.links_in(
            html=post.content_html,
            text=post.content_text,
            extra=(post.link_url or "", post.repository_url or "", post.demo_url or ""),
        )
        for url in links:
            dom = spam_guard.normalize_domain(url)
            if dom and dom not in spam_guard._SAFE_DEV_DOMAINS:
                domain_counter[dom] += 1
                domain_authors.setdefault(dom, set()).add(post.author_id)

    repeated_domains = [
        {"domain": dom, "count": count, "unique_authors": len(domain_authors.get(dom, set()))}
        for dom, count in domain_counter.most_common(12)
        if count >= 2
    ]

    # Suspicious (hidden / quarantined) posts
    hidden_posts = list(
        db.scalars(
            select(Post)
            .where(Post.hidden_at.is_not(None))
            .order_by(desc(Post.hidden_at))
            .limit(30)
        ).unique()
    )
    post_events = {}
    if hidden_posts:
        pids = [p.id for p in hidden_posts]
        for ev in db.scalars(
            select(SecurityEvent)
            .where(SecurityEvent.post_id.in_(pids))
            .order_by(desc(SecurityEvent.created_at))
        ):
            post_events.setdefault(ev.post_id, ev)

    suspicious_posts = [
        {
            "id": p.id,
            "public_id": p.public_id,
            "title": p.title,
            "author": presenters.user_summary(p.author).model_dump(),
            "hidden_at": p.hidden_at.isoformat() if p.hidden_at else None,
            "created_at": p.created_at.isoformat(),
            "spam_score": post_events[p.id].score if p.id in post_events else 0,
            "reasons": post_events[p.id].reasons if p.id in post_events else ["reported"],
            "domain": post_events[p.id].domain if p.id in post_events else None,
        }
        for p in hidden_posts
    ]

    # Flagged accounts: users with security events, open reports, restrictions, or hidden posts
    flagged_ids = set(
        db.scalars(
            select(SecurityEvent.user_id)
            .where(SecurityEvent.user_id.is_not(None), SecurityEvent.created_at >= now - timedelta(days=30))
            .distinct()
            .limit(50)
        )
    )
    flagged_ids |= set(
        db.scalars(
            select(Report.post_author_id)
            .where(Report.post_author_id.is_not(None), Report.status == "open")
            .distinct()
            .limit(50)
        )
    )
    flagged_ids |= set(
        db.scalars(
            select(User.id)
            .where(or_(User.restricted_until > now, User.is_active.is_(False)))
            .limit(50)
        )
    )

    flagged_accounts = []
    if flagged_ids:
        users = list(db.scalars(select(User).where(User.id.in_(flagged_ids))).unique())
        for u in users:
            trust = trust_service.assess(db, u)
            ev_count = (
                db.scalar(
                    select(func.count())
                    .select_from(SecurityEvent)
                    .where(SecurityEvent.user_id == u.id, SecurityEvent.created_at >= now - timedelta(days=30))
                )
                or 0
            )
            recent_count = (
                db.scalar(
                    select(func.count())
                    .select_from(Post)
                    .where(Post.author_id == u.id, Post.created_at >= now - timedelta(days=7))
                )
                or 0
            )
            open_reports = (
                db.scalar(
                    select(func.count())
                    .select_from(Report)
                    .where(Report.post_author_id == u.id, Report.status == "open")
                )
                or 0
            )
            recent_user_posts = list(
                db.scalars(
                    select(Post)
                    .where(Post.author_id == u.id)
                    .order_by(desc(Post.created_at))
                    .limit(5)
                ).unique()
            )
            user_domains: Counter[str] = Counter()
            for up in recent_user_posts:
                for url in spam_guard.links_in(
                    html=up.content_html,
                    text=up.content_text,
                    extra=(up.link_url or "", up.repository_url or "", up.demo_url or ""),
                ):
                    dom = spam_guard.normalize_domain(url)
                    if dom and dom not in spam_guard._SAFE_DEV_DOMAINS:
                        user_domains[dom] += 1
            flagged_accounts.append(
                {
                    "id": u.id,
                    "username": u.username,
                    "display_name": u.display_name,
                    "email_verified": u.email_verified_at is not None,
                    "created_at": u.created_at.isoformat(),
                    "suspended": not u.is_active,
                    "restricted_until": u.restricted_until.isoformat() if is_restricted(u) else None,
                    "trust_level": trust.level,
                    "trust_score": trust.score,
                    "recent_posts_7d": int(recent_count),
                    "recent_posts": [
                        {"id": p.id, "public_id": p.public_id, "title": p.title, "hidden": p.hidden_at is not None}
                        for p in recent_user_posts
                    ],
                    "recent_domains": [{"domain": d, "count": c} for d, c in user_domains.most_common(5)],
                    "open_reports": int(open_reports),
                    "security_events_30d": int(ev_count),
                    "reasons": trust.reasons,
                }
            )
        flagged_accounts.sort(
            key=lambda item: (item["open_reports"], item["security_events_30d"], -item["trust_score"]),
            reverse=True,
        )

    open_appeals = list_appeals(db, status="open", limit=30)

    return {
        "event_counts_7d": event_counts,
        "repeated_domains": repeated_domains,
        "suspicious_posts": suspicious_posts,
        "flagged_accounts": flagged_accounts[:30],
        "open_appeals": open_appeals,
    }


def list_events(db: Session, *, event_type: str | None = None, limit: int = 50) -> list[dict]:
    stmt = select(SecurityEvent).order_by(desc(SecurityEvent.created_at)).limit(min(limit, 200))
    if event_type:
        stmt = stmt.where(SecurityEvent.event_type == event_type)
    rows = list(db.scalars(stmt))
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "post_id": r.post_id,
            "event_type": r.event_type,
            "severity": r.severity,
            "score": r.score,
            "domain": r.domain,
            "reasons": r.reasons,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


def list_audit_logs(db: Session, *, limit: int = 50) -> list[dict]:
    stmt = select(ModerationAuditLog).order_by(desc(ModerationAuditLog.created_at)).limit(min(limit, 200))
    rows = list(db.scalars(stmt))
    mod_ids = {r.moderator_id for r in rows if r.moderator_id}
    mods = {u.id: u.username for u in db.scalars(select(User).where(User.id.in_(mod_ids)))} if mod_ids else {}
    return [
        {
            "id": r.id,
            "moderator_id": r.moderator_id,
            "moderator_username": mods.get(r.moderator_id) if r.moderator_id else None,
            "target_user_id": r.target_user_id,
            "target_post_id": r.target_post_id,
            "action": r.action,
            "reason": r.reason,
            "metadata": r.metadata_json,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


def user_action(
    db: Session,
    moderator: User,
    target_user_id: int,
    *,
    action: str,
    reason: str | None = None,
    days: int = 7,
    trust_level: str | None = None,
) -> dict:
    user = db.get(User, target_user_id)
    if user is None:
        raise NotFound("User not found", "user_not_found")
    if is_admin(user) and action in ("restrict", "temp_suspend", "perm_suspend"):
        raise Forbidden("Cannot restrict or suspend a moderator", "cannot_moderate_admin")

    now = utcnow()
    if action == "mark_legitimate":
        user.trust_override = "regular"
    elif action == "set_trust":
        user.trust_override = trust_level if trust_level in trust_service.VALID_OVERRIDES else None
    elif action == "warn":
        security_events.record_event(
            db,
            event_type="admin_warning",
            severity="medium",
            user_id=user.id,
            reasons=[reason] if reason else ["admin_warning"],
        )
    elif action == "restrict":
        user.restricted_until = now + timedelta(days=max(1, min(days, 365)))
        user.restriction_reason = (reason or "Temporarily restricted by moderators")[:500]
    elif action in ("temp_suspend", "perm_suspend"):
        user.is_active = False
        user.restriction_reason = (reason or "Suspended by moderators")[:500]
        revoke_all_sessions(db, user)
    elif action == "restore":
        user.is_active = True
        user.restricted_until = None
        user.restriction_reason = None
    else:
        raise NotFound("Unknown moderation action", "invalid_action")

    security_events.record_audit(
        db,
        moderator_id=moderator.id,
        target_user_id=user.id,
        action=f"user:{action}",
        reason=reason,
        metadata={"days": days, "trust_level": trust_level},
    )
    db.commit()
    return {"ok": True, "user_id": user.id, "action": action}


def post_action(db: Session, moderator: User, post_id: int, *, action: str, reason: str | None = None) -> dict:
    post = db.get(Post, post_id)
    if post is None:
        raise NotFound("Post not found", "post_not_found")
    if action == "restore":
        post.hidden_at = None
    elif action == "hide":
        post.hidden_at = utcnow()
    elif action == "remove":
        remove_post(db, post)
    else:
        raise NotFound("Unknown post moderation action", "invalid_action")

    security_events.record_audit(
        db,
        moderator_id=moderator.id,
        target_user_id=post.author_id,
        target_post_id=post_id if action != "remove" else None,
        action=f"post:{action}",
        reason=reason,
        metadata={"post_public_id": post.public_id},
    )
    db.commit()
    return {"ok": True, "post_id": post_id, "action": action}


def create_appeal(db: Session, user: User, *, message: str, post_id: int | None = None) -> dict:
    clean = (message or "").strip()
    if len(clean) < 10:
        from app.core.errors import BadRequest

        raise BadRequest("Please explain your appeal in at least 10 characters", "appeal_too_short")
    if post_id is not None:
        post = db.get(Post, post_id)
        if post is None or post.author_id != user.id:
            raise NotFound("Post not found", "post_not_found")
    appeal = ModerationAppeal(user_id=user.id, post_id=post_id, message=clean[:2000], status="open")
    db.add(appeal)
    security_events.record_event(
        db,
        event_type="moderation_appeal",
        severity="low",
        user_id=user.id,
        post_id=post_id,
        reasons=["appeal_submitted"],
    )
    db.commit()
    db.refresh(appeal)
    return {
        "id": appeal.id,
        "user_id": appeal.user_id,
        "post_id": appeal.post_id,
        "message": appeal.message,
        "status": appeal.status,
        "created_at": appeal.created_at.isoformat(),
    }


def list_appeals(db: Session, *, status: str | None = "open", limit: int = 50) -> list[dict]:
    stmt = select(ModerationAppeal).order_by(desc(ModerationAppeal.created_at)).limit(min(limit, 100))
    if status:
        stmt = stmt.where(ModerationAppeal.status == status)
    rows = list(db.scalars(stmt))
    user_ids = {r.user_id for r in rows}
    users = {u.id: u.username for u in db.scalars(select(User).where(User.id.in_(user_ids)))} if user_ids else {}
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "username": users.get(r.user_id),
            "post_id": r.post_id,
            "message": r.message,
            "status": r.status,
            "resolution_note": r.resolution_note,
            "created_at": r.created_at.isoformat(),
            "resolved_at": r.resolved_at.isoformat() if r.resolved_at else None,
        }
        for r in rows
    ]


def resolve_appeal(
    db: Session,
    moderator: User,
    appeal_id: int,
    *,
    decision: str,
    note: str | None = None,
) -> dict:
    appeal = db.get(ModerationAppeal, appeal_id)
    if appeal is None:
        raise NotFound("Appeal not found", "appeal_not_found")
    if decision not in ("approved", "rejected"):
        from app.core.errors import BadRequest

        raise BadRequest("Invalid decision", "invalid_decision")
    appeal.status = decision
    appeal.moderator_id = moderator.id
    appeal.resolution_note = (note or "").strip()[:1000] or None
    appeal.resolved_at = utcnow()
    if decision == "approved":
        if appeal.post_id:
            post = db.get(Post, appeal.post_id)
            if post is not None:
                post.hidden_at = None
        target = db.get(User, appeal.user_id)
        if target is not None and is_restricted(target):
            target.restricted_until = None
            target.restriction_reason = None
    security_events.record_audit(
        db,
        moderator_id=moderator.id,
        target_user_id=appeal.user_id,
        target_post_id=appeal.post_id,
        action=f"appeal:{decision}",
        reason=note,
        metadata={"appeal_id": appeal.id},
    )
    db.commit()
    return {"ok": True, "id": appeal.id, "status": appeal.status}

