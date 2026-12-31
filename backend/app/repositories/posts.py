from collections.abc import Iterable
from datetime import datetime

from sqlalchemy import ColumnElement, Select, and_, case, func, or_, select, union_all
from sqlalchemy.orm import Session

from app.models import Bookmark, Like, Post, Repost, Tag, User, post_tags
from app.utils.pagination import PageParams
from app.utils.search import normalize_search
from app.utils.text import escape_like


def get(db: Session, post_id: int) -> Post | None:
    return db.get(Post, post_id)


def get_by_public_id(db: Session, public_id: str) -> Post | None:
    return db.scalar(select(Post).where(Post.public_id == public_id))


def get_by_ref(db: Session, ref: int | str) -> Post | None:
    if isinstance(ref, int):
        return db.get(Post, ref)
    cleaned = str(ref).strip()
    if cleaned.isdigit():
        try:
            num = int(cleaned)
        except ValueError:
            return None
        if 0 < num <= 2**31 - 1:
            return db.get(Post, num)
        return None
    if 8 <= len(cleaned) <= 16 and cleaned.isalnum():
        return get_by_public_id(db, cleaned.lower())
    return None


def get_many(db: Session, ids: Iterable[int]) -> dict[int, Post]:
    ids = list(set(ids))
    if not ids:
        return {}
    return {post.id: post for post in db.scalars(select(Post).where(Post.id.in_(ids))).unique()}


def visible() -> ColumnElement[bool]:
    """Posts anyone may see: not hidden while reports are reviewed, by an account still active."""
    return and_(Post.hidden_at.is_(None), Post.author.has(User.is_active.is_(True)))


def latest_stmt() -> Select:
    return select(Post).where(visible()).order_by(Post.created_at.desc(), Post.id.desc())


def trending_stmt(since: datetime | None) -> Select:
    """Weighted engagement totals within an optional explicit date range."""
    score = Post.likes_count + Post.comments_count * 2 + Post.reposts_count * 3
    stmt = select(Post).where(visible()).order_by(score.desc(), Post.created_at.desc(), Post.id.desc())
    if since is not None:
        stmt = stmt.where(Post.created_at >= since)
    return stmt


def tag_stmt(slug: str) -> Select:
    return (
        select(Post)
        .join(post_tags, post_tags.c.post_id == Post.id)
        .join(Tag, Tag.id == post_tags.c.tag_id)
        .where(Tag.slug == slug, visible())
        .order_by(Post.created_at.desc(), Post.id.desc())
    )


def bookmarks_stmt(
    user_id: int, collection_id: int | None = None, *, oldest_first: bool = False, with_notes: bool = False
) -> Select:
    stmt = select(Post).join(Bookmark, Bookmark.post_id == Post.id).where(Bookmark.user_id == user_id, visible())
    if collection_id is not None:
        stmt = stmt.where(
            Bookmark.collection_id == collection_id if collection_id else Bookmark.collection_id.is_(None)
        )
    if with_notes:
        stmt = stmt.where(func.trim(Bookmark.note) != "")
    if oldest_first:
        return stmt.order_by(Bookmark.created_at, Bookmark.post_id)
    return stmt.order_by(Bookmark.created_at.desc(), Bookmark.post_id.desc())


def search_stmt(query: str, dialect: str = "sqlite") -> Select:
    pattern = f"%{escape_like(query)}%"
    normalized = normalize_search(query)
    normalized_pattern = f"%{escape_like(normalized)}%"
    title_match = Post.search_title.ilike(normalized_pattern, escape="\\")
    if dialect == "postgresql" and normalized:
        title_vec = func.to_tsvector("simple", func.coalesce(Post.search_title, ""))
        body_vec = func.to_tsvector("simple", func.coalesce(Post.search_text, ""))
        tsq = func.plainto_tsquery("simple", normalized)
        return (
            select(Post)
            .where(
                or_(
                    title_vec.op("@@")(tsq),
                    body_vec.op("@@")(tsq),
                    title_match,
                    Post.search_text.ilike(normalized_pattern, escape="\\"),
                    Post.title.ilike(pattern, escape="\\"),
                    Post.content_text.ilike(pattern, escape="\\"),
                ),
                visible(),
            )
            .order_by(
                case((Post.search_title == normalized, 3), (title_match, 2), else_=1).desc(),
                (func.ts_rank(title_vec, tsq) * 2 + func.ts_rank(body_vec, tsq)).desc(),
                Post.created_at.desc(),
                Post.id.desc(),
            )
        )
    return (
        select(Post)
        .where(
            or_(
                title_match,
                Post.search_text.ilike(normalized_pattern, escape="\\"),
                Post.title.ilike(pattern, escape="\\"),
                Post.content_text.ilike(pattern, escape="\\"),
            ),
            visible(),
        )
        .order_by(
            case((Post.search_title == normalized, 3), (title_match, 2), else_=1).desc(),
            Post.created_at.desc(),
            Post.id.desc(),
        )
    )


def activity_page(
    db: Session, actor_filter_posts, actor_filter_reposts, params: PageParams
) -> tuple[list[tuple[int, datetime]], int]:
    """A page of (post_id, activity_at) combining posts written and reposted by a set of users.

    A post that was both written and reposted (or reposted by several people) appears once,
    at the time of its most recent activity.
    """
    written = select(Post.id.label("post_id"), Post.created_at.label("activity_at")).where(
        actor_filter_posts, visible()
    )
    reposted = select(Repost.post_id.label("post_id"), Repost.created_at.label("activity_at")).where(
        actor_filter_reposts, Repost.post_id.in_(select(Post.id).where(visible()))
    )
    activity = union_all(written, reposted).subquery("activity")
    grouped = (
        select(activity.c.post_id, func.max(activity.c.activity_at).label("activity_at"))
        .group_by(activity.c.post_id)
        .subquery("grouped")
    )
    total = db.scalar(select(func.count()).select_from(grouped)) or 0
    if total == 0:
        return [], 0
    rows = db.execute(
        select(grouped.c.post_id, grouped.c.activity_at)
        .order_by(grouped.c.activity_at.desc(), grouped.c.post_id.desc())
        .limit(params.limit)
        .offset(params.offset)
    ).all()
    return [(row[0], row[1]) for row in rows], total


def latest_reposters(db: Session, post_ids: Iterable[int], actor_filter) -> dict[int, int]:
    """For each post, the most recent reposter among the given actors."""
    post_ids = list(set(post_ids))
    if not post_ids:
        return {}
    rows = db.execute(
        select(Repost.post_id, Repost.user_id)
        .where(Repost.post_id.in_(post_ids), actor_filter)
        .order_by(Repost.created_at.desc())
    ).all()
    result: dict[int, int] = {}
    for post_id, user_id in rows:
        result.setdefault(post_id, user_id)
    return result


def viewer_state(db: Session, viewer_id: int | None, post_ids: Iterable[int]) -> tuple[set[int], set[int], set[int]]:
    post_ids = list(set(post_ids))
    if viewer_id is None or not post_ids:
        return set(), set(), set()

    def ids_for(model) -> set[int]:
        return set(db.scalars(select(model.post_id).where(model.user_id == viewer_id, model.post_id.in_(post_ids))))

    return ids_for(Like), ids_for(Bookmark), ids_for(Repost)
