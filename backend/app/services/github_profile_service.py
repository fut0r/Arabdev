"""Public GitHub developer profile, repository showcase, and GraphQL contribution calendar.

Always uses public information only, caches responses in Redis (`app.core.cache`), and
never blocks profile rendering if GitHub is slow or unavailable.
"""

import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import crypto
from app.core.cache import cache_delete_prefix, cache_get, cache_set
from app.core.errors import BadRequest, NotFound, ServiceUnavailable
from app.models import GitHubProfile, User, UserIdentity
from app.utils.time import utcnow

logger = logging.getLogger("arabdev.github_profile")

_TOKEN_PURPOSE = "oauth_github"  # noqa: S105 - domain label, not a secret
_PROFILE_TTL = 3600  # 1 hour
_REPOS_TTL = 3600  # 1 hour
_CONTRIB_TTL = 6 * 3600  # 6 hours


def _github_json(url: str, *, token: str | None = None, body: dict | None = None) -> dict | list:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "ArabDev/2.0",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    payload = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        payload = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(url, data=payload, headers=headers)  # noqa: S310 - fixed GitHub HTTPS API
    with urllib.request.urlopen(request, timeout=8) as response:  # noqa: S310
        return json.loads(response.read(1_500_000))


def _token_for(db: Session, user_id: int) -> str | None:
    identity = db.scalar(
        select(UserIdentity).where(UserIdentity.user_id == user_id, UserIdentity.provider == "github")
    )
    if identity is None or not identity.access_token_enc:
        return None
    return crypto.decrypt(identity.access_token_enc, _TOKEN_PURPOSE)


def fetch_repos(username: str, token: str | None = None) -> list[dict]:
    cache_key = f"gh:repos:{username.lower()}"
    cached = cache_get(cache_key)
    if isinstance(cached, list):
        return cached
    url = f"https://api.github.com/users/{urllib.parse.quote(username)}/repos?sort=updated&per_page=30&type=owner"
    try:
        raw = _github_json(url, token=token)
    except (urllib.error.URLError, ValueError, TimeoutError):
        logger.warning("Failed to fetch GitHub repos for %s", username)
        return []
    if not isinstance(raw, list):
        return []
    repos = [
        {
            "name": str(r.get("name") or ""),
            "full_name": str(r.get("full_name") or ""),
            "description": (str(r.get("description") or "")[:300]) or None,
            "html_url": str(r.get("html_url") or ""),
            "language": r.get("language"),
            "stargazers_count": int(r.get("stargazers_count") or 0),
            "forks_count": int(r.get("forks_count") or 0),
            "fork": bool(r.get("fork")),
            "archived": bool(r.get("archived")),
            "updated_at": r.get("pushed_at") or r.get("updated_at"),
        }
        for r in raw
        if not r.get("private") and r.get("name")
    ]
    repos.sort(key=lambda r: (r["fork"], -r["stargazers_count"], -(0 if r["updated_at"] else 1)))
    cache_set(cache_key, repos, _REPOS_TTL)
    return repos


def fetch_contributions(username: str, token: str | None, year: int | None = None) -> dict | None:
    """Fetch genuine public contribution calendar via GitHub GraphQL API (requires token)."""
    if not token:
        return None
    target_year = year or utcnow().year
    cache_key = f"gh:contrib:{username.lower()}:{target_year}"
    cached = cache_get(cache_key)
    if isinstance(cached, dict):
        return cached

    from_dt = f"{target_year}-01-01T00:00:00Z"
    to_dt = f"{target_year}-12-31T23:59:59Z"
    query = """
    query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                color
                contributionLevel
              }
            }
          }
        }
      }
    }
    """
    try:
        res = _github_json(
            "https://api.github.com/graphql",
            token=token,
            body={"query": query, "variables": {"login": username, "from": from_dt, "to": to_dt}},
        )
    except (urllib.error.URLError, ValueError, TimeoutError):
        logger.warning("Failed to fetch GitHub contributions for %s", username)
        return None
    if not isinstance(res, dict):
        return None
    cal = (
        (res.get("data") or {})
        .get("user", {})
        .get("contributionsCollection", {})
        .get("contributionCalendar")
    )
    if not isinstance(cal, dict):
        return None
    payload = {
        "year": target_year,
        "total_contributions": int(cal.get("totalContributions") or 0),
        "weeks": cal.get("weeks") or [],
    }
    cache_set(cache_key, payload, _CONTRIB_TTL)
    return payload


def sync_profile(db: Session, user: User) -> GitHubProfile:
    token = _token_for(db, user.id)
    row = db.get(GitHubProfile, user.id)
    username = row.github_username if row else None
    if not username and token:
        try:
            data = _github_json("https://api.github.com/user", token=token)
            if isinstance(data, dict):
                username = str(data.get("login") or "").strip()
        except (urllib.error.URLError, ValueError, TimeoutError):
            raise ServiceUnavailable("GitHub is unavailable. Please try again.", "github_unavailable") from None
    if not username:
        raise NotFound("Connect your GitHub account first", "github_not_connected")

    cache_delete_prefix(f"gh:repos:{username.lower()}")
    cache_delete_prefix(f"gh:pinned:{username.lower()}")
    cache_delete_prefix(f"gh:contrib:{username.lower()}")
    cache_delete_prefix(f"gh:profile:{username.lower()}")

    try:
        profile_data = _github_json(
            f"https://api.github.com/users/{urllib.parse.quote(username)}", token=token
        )
    except (urllib.error.URLError, ValueError, TimeoutError):
        raise ServiceUnavailable("GitHub is unavailable. Please try again.", "github_unavailable") from None
    if not isinstance(profile_data, dict):
        raise ServiceUnavailable("GitHub returned an unexpected response", "github_unavailable")

    if row is None:
        row = GitHubProfile(
            user_id=user.id,
            github_username=username[:100],
            selected_repos=[],
            show_on_profile=True,
            show_contributions=True,
        )
        db.add(row)
    row.github_username = str(profile_data.get("login") or username)[:100]
    row.avatar_url = str(profile_data.get("avatar_url") or "")[:500] or None
    row.bio = str(profile_data.get("bio") or "")[:500] or None
    row.profile_url = str(profile_data.get("html_url") or f"https://github.com/{row.github_username}")[:500]
    row.public_repos_count = int(profile_data.get("public_repos") or 0)
    row.followers_count = int(profile_data.get("followers") or 0)
    row.synced_at = utcnow()
    db.commit()
    db.refresh(row)
    return row


def update_preferences(
    db: Session,
    user: User,
    *,
    show_on_profile: bool | None = None,
    show_contributions: bool | None = None,
    selected_repos: list[str] | None = None,
) -> GitHubProfile:
    row = db.get(GitHubProfile, user.id)
    if row is None:
        raise NotFound("Connect your GitHub account first", "github_not_connected")
    if show_on_profile is not None:
        row.show_on_profile = show_on_profile
    if show_contributions is not None:
        row.show_contributions = show_contributions
    if selected_repos is not None:
        cleaned = [r.strip() for r in selected_repos if r and r.strip()][:12]
        if len(cleaned) != len(set(cleaned)):
            raise BadRequest("Duplicate repository names are not allowed", "invalid_repos")
        row.selected_repos = cleaned
    db.commit()
    db.refresh(row)
    return row


def fetch_pinned_repo_names(username: str, token: str | None) -> set[str]:
    """Fetch pinned public repository names via GitHub GraphQL API (cached)."""
    if not token:
        return set()
    cache_key = f"gh:pinned:{username.lower()}"
    cached = cache_get(cache_key)
    if isinstance(cached, list):
        return {str(name).lower() for name in cached}
    query = """
    query($login: String!) {
      user(login: $login) {
        pinnedItems(first: 6, types: REPOSITORY) {
          nodes {
            ... on Repository {
              name
              isPrivate
            }
          }
        }
      }
    }
    """
    try:
        res = _github_json(
            "https://api.github.com/graphql",
            token=token,
            body={"query": query, "variables": {"login": username}},
        )
    except (urllib.error.URLError, ValueError, TimeoutError):
        logger.warning("Failed to fetch GitHub pinned repos for %s", username)
        return set()
    if not isinstance(res, dict):
        return set()
    nodes = ((res.get("data") or {}).get("user") or {}).get("pinnedItems", {}).get("nodes") or []
    names = [str(n["name"]) for n in nodes if isinstance(n, dict) and n.get("name") and not n.get("isPrivate")]
    cache_set(cache_key, names, _REPOS_TTL)
    return {name.lower() for name in names}


def public_showcase(
    db: Session, user: User, *, include_hidden: bool = False, year: int | None = None
) -> dict | None:
    """Return cached GitHub showcase data for a user profile (never raises if GitHub is down)."""
    row = db.get(GitHubProfile, user.id)
    if row is None:
        return None
    if not row.show_on_profile and not include_hidden:
        return None
    token = _token_for(db, user.id)
    repos = fetch_repos(row.github_username, token=token)
    pinned_names = fetch_pinned_repo_names(row.github_username, token=token)
    enriched = [{**r, "pinned": r["name"].lower() in pinned_names} for r in repos]
    selected = list(row.selected_repos or [])
    if selected:
        selected_set = {name.lower() for name in selected}
        featured_repos = [r for r in enriched if r["name"].lower() in selected_set]
    else:
        featured_repos = sorted(enriched, key=lambda r: (not r["pinned"], r["fork"], -r["stargazers_count"]))[:6]

    contributions = None
    if row.show_contributions or include_hidden:
        contributions = fetch_contributions(row.github_username, token=token, year=year)

    current_year = utcnow().year
    return {
        "username": row.github_username,
        "avatar_url": row.avatar_url,
        "bio": row.bio,
        "profile_url": row.profile_url or f"https://github.com/{row.github_username}",
        "public_repos_count": row.public_repos_count,
        "followers_count": row.followers_count,
        "show_on_profile": row.show_on_profile,
        "show_contributions": row.show_contributions,
        "selected_repos": selected,
        "repos": featured_repos,
        "all_repos": enriched if include_hidden else [],
        "contributions": contributions,
        "available_years": [current_year, current_year - 1, current_year - 2],
        "synced_at": row.synced_at.isoformat() if row.synced_at else None,
        "has_contribution_data": contributions is not None,
    }
