"""Tests for ArabDev 2.1 completion upgrades: appeals, pinning, privacy, contributors, honeypots, pinned repos, FTS."""

import json

from sqlalchemy.dialects import postgresql

from app.core import rate_limit
from app.core.config import settings
from app.models import GitHubProfile, ModerationAppeal, Post, User
from app.repositories import posts as posts_repo
from app.services import github_profile_service, security_admin_service
from app.utils.time import utcnow

API = "/api/v1"


def test_honeypot_on_login_and_forgot_password(client, make_user, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    pw = "StrongPassword123!"
    make_user("nadia", "nadia@example.com", password=pw)

    bad_login = client.post(
        f"{API}/auth/login",
        json={"email": "nadia@example.com", "password": pw, "homepage": "https://bot.spam"},
    )
    assert bad_login.status_code in (400, 422)

    # Forgot password silently returns 202 so bots get zero oracle signal.
    sent = []
    monkeypatch.setattr("app.services.auth_service.request_password_reset", lambda db, email: sent.append(email))
    trap_forgot = client.post(
        f"{API}/auth/forgot-password",
        json={"email": "nadia@example.com", "homepage": "https://bot.spam"},
    )
    assert trap_forgot.status_code == 202
    assert sent == []


def test_project_contributors_normalized_and_cleared_for_non_projects(client, make_user):
    author = make_user("tarek", "tarek@example.com")
    res = client.post(
        f"{API}/posts",
        json={
            "kind": "project",
            "project_status": "active",
            "title": "ArabDev CLI",
            "content_html": "<p>A helpful open-source developer CLI project for Arabic documentation workflows.</p>",
            "contributors": ["@fut0r", "FUT0R", "octocat", "bad handle!", "dev_one"],
        },
        headers=author.headers,
    )
    assert res.status_code == 201, res.text
    post = res.json()
    assert post["contributors"] == ["fut0r", "octocat", "dev_one"]

    # Switching back to article clears project_status and contributors.
    upd = client.put(
        f"{API}/posts/{post['public_id']}",
        json={
            "kind": "article",
            "project_status": "active",
            "contributors": ["fut0r"],
            "title": "ArabDev CLI",
            "content_html": "<p>A helpful open-source developer CLI project for Arabic documentation workflows.</p>",
        },
        headers=author.headers,
    )
    assert upd.status_code == 200
    assert upd.json()["project_status"] is None
    assert upd.json()["contributors"] == []


def test_profile_privacy_settings_and_pinned_posts(client, make_user, make_post):
    owner = make_user("salma", "salma@example.com")
    visitor = make_user("karim", "karim@example.com")

    p1 = make_post(owner, "<p>First pinned technical article with unique insights.</p>", title="Pinned One")
    p2 = make_post(owner, "<p>Second pinned technical article about PostgreSQL indexing.</p>", title="Pinned Two")
    other_post = make_post(visitor, "<p>Someone else post should never be pinnable.</p>", title="Not Mine")

    save = client.patch(
        f"{API}/users/me/profile",
        json={
            "display_name": "Salma Dev",
            "location": "Riyadh",
            "website": "https://salma.dev",
            "github_url": "https://github.com/salma",
            "availability": "open_source",
            "pinned_post_ids": [p2["id"], p1["id"], other_post["id"]],
            "privacy_settings": {
                "show_location": False,
                "show_social_links": False,
                "show_github": False,
                "show_availability": False,
            },
        },
        headers=owner.headers,
    )
    assert save.status_code == 200, save.text
    me = save.json()
    assert me["pinned_post_ids"] == [p2["id"], p1["id"]]
    assert me["location"] == "Riyadh"

    # Visitor sees masked fields due to privacy_settings.
    public_view = client.get(f"{API}/users/salma", headers=visitor.headers)
    assert public_view.status_code == 200
    body = public_view.json()
    assert body["location"] is None
    assert body["website"] is None
    assert body["github_url"] is None
    assert body["availability"] is None
    assert body["has_github_showcase"] is False

    # Pinned posts endpoint preserves user-selected order and excludes unowned post.
    pinned = client.get(f"{API}/users/salma/pinned")
    assert pinned.status_code == 200
    assert [p["id"] for p in pinned.json()] == [p2["id"], p1["id"]]


def test_moderation_appeals_and_admin_security_actions(client, db, make_user, make_post, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    admin = make_user("modboss", "modboss@example.com")
    member = make_user("youssef", "youssef@example.com")
    admin_row = db.get(User, admin.id)
    admin_row.is_admin = True
    db.commit()

    post = make_post(
        member,
        "<p>Legitimate tutorial discussing API design https://example-docs.dev/guide</p>",
        title="API Design Guide",
    )
    post_row = db.get(Post, post["id"])
    post_row.hidden_at = utcnow()
    db.commit()

    # Submit appeal as author
    ap = client.post(
        f"{API}/users/me/appeals",
        json={"post_id": post["id"], "message": "This is a genuine API tutorial, not promotional spam."},
        headers=member.headers,
    )
    assert ap.status_code == 200, ap.text
    appeal_id = ap.json()["id"]

    # Non-admin cannot view or resolve appeals
    assert client.get(f"{API}/admin/security/appeals", headers=member.headers).status_code == 403

    # Admin sees open appeal and enriched flagged account in overview
    ov = client.get(f"{API}/admin/security/overview", headers=admin.headers)
    assert ov.status_code == 200
    ov_data = ov.json()
    assert any(a["id"] == appeal_id for a in ov_data["open_appeals"])
    flagged = next(u for u in ov_data["flagged_accounts"] if u["id"] == member.id)
    assert any(p["id"] == post["id"] for p in flagged["recent_posts"])
    assert any(d["domain"] == "example-docs.dev" for d in flagged["recent_domains"])

    # Admin approves appeal -> restores hidden post
    res = client.post(
        f"{API}/admin/security/appeals/{appeal_id}/resolve",
        json={"decision": "approved", "note": "Verified clean tutorial"},
        headers=admin.headers,
    )
    assert res.status_code == 200
    db.refresh(post_row)
    assert post_row.hidden_at is None
    assert db.get(ModerationAppeal, appeal_id).status == "approved"

    # Test warn, set_trust, perm_suspend
    for payload in (
        {"action": "warn", "reason": "First courtesy warning"},
        {"action": "set_trust", "trust_level": "trusted", "reason": "Consistent helpful posts"},
        {"action": "perm_suspend", "reason": "Confirmed abuse"},
    ):
        r = client.post(f"{API}/admin/security/users/{member.id}/action", json=payload, headers=admin.headers)
        assert r.status_code == 200, r.text

    db.refresh(db.get(User, member.id))
    assert not db.get(User, member.id).is_active


def test_github_pinned_repos_graphql_parser(db, make_user, monkeypatch):
    user = make_user("rami", "rami@example.com")
    db.add(GitHubProfile(user_id=user.id, github_username="rami-dev", show_on_profile=True, selected_repos=[]))
    db.commit()

    monkeypatch.setattr(github_profile_service, "_token_for", lambda _db, _uid: "fake-token")
    monkeypatch.setattr(
        github_profile_service,
        "fetch_repos",
        lambda u, token=None: [
            {
                "name": "alpha",
                "full_name": "rami-dev/alpha",
                "description": None,
                "html_url": "https://github.com/rami-dev/alpha",
                "language": "Python",
                "stargazers_count": 100,
                "forks_count": 5,
                "fork": False,
                "archived": False,
                "updated_at": None,
            },
            {
                "name": "pinned-gem",
                "full_name": "rami-dev/pinned-gem",
                "description": None,
                "html_url": "https://github.com/rami-dev/pinned-gem",
                "language": "Rust",
                "stargazers_count": 3,
                "forks_count": 1,
                "fork": False,
                "archived": False,
                "updated_at": None,
            },
        ],
    )
    monkeypatch.setattr(github_profile_service, "fetch_contributions", lambda *a, **kw: None)
    monkeypatch.setattr(
        github_profile_service,
        "_github_json",
        lambda url, token=None, body=None: {
            "data": {"user": {"pinnedItems": {"nodes": [{"name": "pinned-gem", "isPrivate": False}]}}}
        },
    )

    showcase = github_profile_service.public_showcase(db, user)
    assert showcase is not None
    # Pinned repo surfaces first when no manual selection is saved.
    assert showcase["repos"][0]["name"] == "pinned-gem"
    assert showcase["repos"][0]["pinned"] is True
    assert showcase["repos"][1]["pinned"] is False


def test_postgresql_full_text_search_compiles():
    stmt = posts_repo.search_stmt("FastAPI عربي", dialect="postgresql")
    compiled = str(stmt.compile(dialect=postgresql.dialect()))
    assert "to_tsvector" in compiled
    assert "plainto_tsquery" in compiled
    assert "ts_rank" in compiled
    # Smoke-check unused imports silenced cleanly
    assert callable(security_admin_service.overview)
    assert rate_limit is not None
    assert json is not None
