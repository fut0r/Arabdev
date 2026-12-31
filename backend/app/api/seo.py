"""Search-engine plumbing served from the root of the site, not under /api.

A sitemap is the only practical way for a single-page app to tell a crawler which posts,
profiles and tags exist, so this builds one from the database on request and caches it at
the edge for an hour. The same list is what `python -m app.cli indexnow` sends to the IndexNow
engines, and /<key>.txt is the key file that protocol asks for (services/indexnow.py).
"""

from urllib.parse import quote
from xml.sax.saxutils import escape

from fastapi import APIRouter, Response
from fastapi.responses import PlainTextResponse
from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import DbSession
from app.core.errors import NotFound
from app.models import Post, Profile, Series, User, UserSettings
from app.repositories import tags as tags_repo
from app.repositories.posts import visible
from app.services import indexnow

router = APIRouter(include_in_schema=False)

# Google reads at most 50,000 URLs per sitemap; these caps keep the response small and
# the query cheap, while still covering everything a community this size publishes.
MAX_POSTS = 5000
MAX_PROFILES = 2000
MAX_TAGS = 500

# Paths exactly as the pages name themselves in their canonical link, so the two agree.
# Only include standalone documents here. Sign-up and the client-only directory are app screens.
FIXED_PAGES: list[tuple[str, str, str]] = [
    ("/tools/bidi", "monthly", "0.7"),
    ("/about", "monthly", "0.6"),
    ("/contact", "monthly", "0.5"),
]

# (path, last modified as YYYY-MM-DD or None, change frequency, priority)
Entry = tuple[str, str | None, str, str]


def sitemap_entries(db: Session) -> list[Entry]:
    # A post's date is when it was written or last edited. updated_at also moves with every
    # like and comment, and a lastmod that changes daily is one search engines learn to ignore.
    changed = func.coalesce(Post.edited_at, Post.created_at)
    # Only what a visitor can open: not posts hidden for review or by suspended accounts.
    posts = db.execute(
        select(Post.public_id, Post.id, changed)
        .where(visible())
        .order_by(desc(Post.created_at), desc(Post.id))
        .limit(MAX_POSTS)
    ).all()
    newest = max((when for _, _, when in posts), default=None)
    newest_day = newest.date().isoformat() if newest else None

    entries: list[Entry] = [("/", newest_day, "daily", "1.0")]
    if posts:
        entries.append(("/explore", newest_day, "hourly", "0.9"))
        if db.scalar(select(Post.id).where(visible(), Post.kind == "project").limit(1)):
            entries.append(("/projects", None, "daily", "0.7"))
    entries += [(path, None, freq, priority) for path, freq, priority in FIXED_PAGES]
    entries += [
        (f"/posts/{public_id or post_id}", when.date().isoformat(), "weekly", "0.8")
        for public_id, post_id, when in posts
    ]

    # A discoverable account still needs something public to read besides a username.
    profiles = db.scalars(
        select(User.username)
        .join(UserSettings, UserSettings.user_id == User.id)
        .outerjoin(Profile, Profile.user_id == User.id)
        .where(
            User.is_active.is_(True),
            UserSettings.discoverable.is_(True),
            or_(func.trim(Profile.bio) != "", User.id.in_(select(Post.author_id).where(visible()))),
        )
        .order_by(desc(User.created_at))
        .limit(MAX_PROFILES)
    )
    entries += [(f"/u/{username}", None, "weekly", "0.5") for username in profiles]

    # Use Explore's visibility rules, including when the last post under a tag is hidden.
    # A single preview is a second path to the same post, not a topic collection.
    tags = db.execute(tags_repo.stats_stmt().having(func.count() >= 2).limit(MAX_TAGS))
    entries += [(f"/tags/{quote(tag.slug)}", None, "daily", "0.4") for tag in tags]
    series_ids = db.scalars(
        select(Series.id)
        .where(Series.id.in_(select(Post.series_id).where(visible(), Post.series_id.is_not(None))))
        .limit(500)
    )
    entries += [(f"/series/{series_id}", None, "weekly", "0.6") for series_id in series_ids]
    return entries


def _url(path: str, lastmod: str | None, changefreq: str, priority: str) -> str:
    base = settings.frontend_url.rstrip("/")
    parts = [f"<loc>{escape(base + path)}</loc>"]
    if lastmod:
        parts.append(f"<lastmod>{lastmod}</lastmod>")
    parts.append(f"<changefreq>{changefreq}</changefreq>")
    parts.append(f"<priority>{priority}</priority>")
    return "<url>" + "".join(parts) + "</url>"


def build_sitemap(db: Session) -> str:
    body = "".join(_url(*entry) for entry in sitemap_entries(db))
    return f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'


# HEAD too: crawlers and Search Console check the sitemap with it before downloading.
@router.api_route("/sitemap.xml", methods=["GET", "HEAD"])
def sitemap(db: DbSession) -> Response:
    return Response(
        build_sitemap(db),
        media_type="application/xml",
        headers={"Cache-Control": "public, max-age=3600, s-maxage=3600"},
    )


# IndexNow's proof of ownership: the key, as plain text, at the root of the site.
@router.api_route("/{name}.txt", methods=["GET", "HEAD"])
def indexnow_key(name: str) -> PlainTextResponse:
    if not indexnow.is_key(name):
        raise NotFound("Not found", "not_found")
    return PlainTextResponse(indexnow.key(), headers={"Cache-Control": "public, max-age=86400"})
