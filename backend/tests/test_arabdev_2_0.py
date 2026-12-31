"""Comprehensive tests for ArabDev 2.0 security, OAuth, GitHub showcase, profiles, and public post IDs."""

import io
import json
from datetime import timedelta

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm
from PIL import Image

from app.core import crypto, rate_limit
from app.core.config import settings
from app.models import GitHubProfile, Post, Report, SecurityEvent, User, UserIdentity
from app.services import github_profile_service, google_service, spam_guard, trust_service
from app.utils.ids import generate_public_id, is_public_id
from app.utils.time import utcnow

API = "/api/v1"


def _png_bytes(width: int = 800, height: int = 240) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), color=(208, 21, 43)).save(buf, format="PNG")
    return buf.getvalue()


# ---------------------------------------------------------------- public post IDs


def test_public_id_generator_is_non_numeric_and_url_safe():
    ids = {generate_public_id() for _ in range(100)}
    assert len(ids) == 100
    assert all(is_public_id(i) for i in ids)
    assert not is_public_id("1234567890")


def test_post_crud_and_301_redirect_use_public_id(client, make_user, make_post):
    author = make_user("layla")
    post = make_post(author, title="Public ID test", content="<p>Hello ArabDev 2.0!</p>")
    pid = post["public_id"]
    assert is_public_id(pid)

    # Fetch by public_id AND legacy numeric id
    assert client.get(f"{API}/posts/{pid}").status_code == 200
    assert client.get(f"{API}/posts/{post['id']}").status_code == 200

    # SSR page returns 301 permanent redirect for numeric legacy ID
    redirect = client.get(f"/posts/{post['id']}", follow_redirects=False)
    assert redirect.status_code == 301
    assert redirect.headers["location"] == f"/posts/{pid}"

    # RSS emits canonical public_id
    rss = client.get("/rss.xml").text
    assert f"/posts/{pid}</link>" in rss

    # IDOR guard: another user cannot edit/delete by public_id
    stranger = make_user("omar", "omar@example.com")
    r_put = client.put(f"{API}/posts/{pid}", json={"content_html": "<p>Hacked</p>"}, headers=stranger.headers)
    assert r_put.status_code == 403
    assert client.delete(f"{API}/posts/{pid}", headers=stranger.headers).status_code == 403

    # Author can update and delete by public_id
    upd = client.put(f"{API}/posts/{pid}", json={"content_html": "<p>Updated text</p>"}, headers=author.headers)
    assert upd.status_code == 200
    assert upd.json()["public_id"] == pid
    assert client.delete(f"{API}/posts/{pid}", headers=author.headers).status_code == 204


# ---------------------------------------------------------------- failed-login-only throttling & sliding window


def test_successful_logins_do_not_exhaust_failure_limit(client, make_user, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    rate_limit._memory_limiter.reset()
    password = "StrongPassword123!"
    make_user("layla", "layla@example.com", password=password)

    # 10 valid logins should all succeed (no self-lockout on login_email).
    for _ in range(10):
        resp = client.post(
            f"{API}/auth/login",
            json={"email": "layla@example.com", "password": password},
            headers={"X-Forwarded-For": "198.51.100.1"},
        )
        assert resp.status_code == 200

    # Repeated failures DO trigger 429 on login_email scope (checked from a fresh IP so
    # the per-IP 10/60s route limit does not mask the 8/900s per-account failure limit).
    for _ in range(8):
        resp = client.post(
            f"{API}/auth/login",
            json={"email": "layla@example.com", "password": "WrongPassword123"},
            headers={"X-Forwarded-For": "198.51.100.2"},
        )
        assert resp.status_code == 401
    blocked = client.post(
        f"{API}/auth/login",
        json={"email": "layla@example.com", "password": "WrongPassword123"},
        headers={"X-Forwarded-For": "198.51.100.2"},
    )
    assert blocked.status_code == 429


def test_sliding_window_rate_limit_enforces_fail_closed_in_production(monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "rate_limit_fail_closed", True)
    monkeypatch.setattr(settings, "redis_url", None)

    from app.core.errors import ServiceUnavailable

    try:
        rate_limit.consume("auth_login", "1.2.3.4", 5, 60, fail_closed=True)
        raise AssertionError("Expected ServiceUnavailable when Redis missing with fail_closed=True")
    except ServiceUnavailable as exc:
        assert exc.code == "rate_limiter_unavailable"


# ---------------------------------------------------------------- trust tiers & spam scoring


def test_trust_tiers_and_spam_scoring(db, make_user):
    user_info = make_user("noura")
    user = db.get(User, user_info.id)
    assert trust_service.assess(db, user).level == "new"

    # Promote to established & verified with clean posts and comments
    user.created_at = utcnow() - timedelta(days=45)
    user.email_verified_at = utcnow() - timedelta(days=45)
    for i in range(3):
        db.add(
            Post(
                author_id=user.id,
                title=f"Guide {i}",
                content_html=f"<p>Clean guide {i}</p>",
                content_text=f"Clean guide {i}",
            )
        )
    db.commit()
    trust = trust_service.assess(db, user)
    assert trust.level in ("regular", "trusted")

    # Confirmed violation lowers score
    db.add(Report(post_author_id=user.id, reason="spam", status="actioned", resolved_at=utcnow()))
    db.commit()
    after = trust_service.assess(db, user)
    assert after.score < trust.score


def test_spam_guard_detects_repeated_domain_and_tracking_params(db, make_user):
    spammer_info = make_user("promo")
    spammer = db.get(User, spammer_info.id)
    spammer.created_at = utcnow() - timedelta(days=10)
    spammer.email_verified_at = None

    for i in range(3):
        db.add(
            Post(
                author_id=spammer.id,
                title=f"Check tool {i}",
                content_html=f'<p>Buy now <a href="https://spam-saas.example/p{i}?utm_source=x&utm_medium=y&ref=z">link</a></p>',
                content_text=f"Buy now https://spam-saas.example/p{i}?utm_source=x&utm_medium=y&ref=z",
                link_url=f"https://spam-saas.example/p{i}?utm_source=x&utm_medium=y&ref=z",
            )
        )
    db.commit()

    assessment = spam_guard.assess_post(
        db,
        spammer,
        title="Check tool 4",
        html='<p>Buy now <a href="https://spam-saas.example/p4?utm_source=a&utm_medium=b&aff=c">link</a></p>',
        text="Buy now https://spam-saas.example/p4?utm_source=a&utm_medium=b&aff=c",
        links={"https://spam-saas.example/p4?utm_source=a&utm_medium=b&aff=c"},
    )
    assert assessment.score >= spam_guard.REVIEW_THRESHOLD
    assert assessment.action in ("review", "block")
    assert assessment.primary_domain == "spam-saas.example"
    assert any("repeated_domain" in r for r in assessment.reasons)


def test_display_name_rejects_deceptive_badge_symbols(client, make_user):
    user = make_user("badge_test")
    resp = client.patch(
        f"{API}/users/me/profile",
        json={"display_name": "Fake Admin ✓⃝"},
        headers=user.headers,
    )
    assert resp.status_code == 422


# ---------------------------------------------------------------- Google OIDC & Connected Accounts


def test_google_oidc_flow_and_last_auth_method_guard(client, db, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "test-google-client-id")
    monkeypatch.setattr(settings, "google_client_secret", "test-google-secret")

    # Generate test RSA keypair for real RS256 ID token signature verification
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(RSAAlgorithm.to_jwk(priv.public_key()))
    jwk["kid"] = "test-kid-1"
    monkeypatch.setattr(google_service, "_get_jwks", lambda: {"keys": [jwk]})

    start = client.post(f"{API}/auth/google/start", json={"language": "en"})
    assert start.status_code == 200
    assert "accounts.google.com" in start.json()["url"]

    cookie = client.cookies.get(google_service.COOKIE)
    pending = jwt.decode(cookie, settings.secret_key, algorithms=[settings.jwt_algorithm])

    def fake_token_req(url, *, data=None):
        now = int(utcnow().timestamp())
        id_tok = jwt.encode(
            {
                "iss": "https://accounts.google.com",
                "aud": "test-google-client-id",
                "sub": "google-sub-999",
                "email": "gdev@example.com",
                "email_verified": True,
                "name": "Google Dev",
                "nonce": pending["nonce"],
                "iat": now,
                "exp": now + 300,
            },
            priv,
            algorithm="RS256",
            headers={"kid": "test-kid-1"},
        )
        return {"id_token": id_tok}

    monkeypatch.setattr(google_service, "_request_json", fake_token_req)

    # State mismatch rejected
    bad = client.post(f"{API}/auth/google/complete", json={"code": "abc", "state": "x" * 32})
    assert bad.status_code == 400
    assert bad.json()["code"] == "google_state_invalid"

    # Restart flow with fresh cookie after failure cleared it
    client.post(f"{API}/auth/google/start", json={"language": "en"})
    cookie = client.cookies.get(google_service.COOKIE)
    pending = jwt.decode(cookie, settings.secret_key, algorithms=[settings.jwt_algorithm])

    ok = client.post(f"{API}/auth/google/complete", json={"code": "valid-code", "state": pending["state"]})
    assert ok.status_code == 200
    tokens = ok.json()["tokens"]
    headers = {"Authorization": f"Bearer {tokens['access_token']}", "X-ArabDev-Client": "web"}
    assert tokens["user"]["has_password"] is False

    # Identities list includes Google
    identities = client.get(f"{API}/users/me/identities", headers=headers)
    assert identities.status_code == 200
    assert [i["provider"] for i in identities.json()] == ["google"]

    # Cannot disconnect only remaining auth method
    refused = client.delete(f"{API}/users/me/identities/google", headers=headers)
    assert refused.status_code == 409
    assert refused.json()["code"] == "last_auth_method"


# ---------------------------------------------------------------- GitHub showcase & profile customization


def test_profile_banner_skills_socials_and_project_status(client, make_user):
    user = make_user("devuser")

    # Skills list endpoint works
    skills = client.get(f"{API}/users/skills").json()
    assert "python" in skills and "fastapi" in skills

    # Update profile with socials, normalized skills, availability, banner preset
    resp = client.patch(
        f"{API}/users/me/profile",
        json={
            "display_name": "Dev User",
            "bio": "Building Arabic dev tools",
            "github_url": "https://github.com/devuser",
            "linkedin_url": "https://linkedin.com/in/devuser",
            "skills": ["Python", "fastapi", "UNKNOWN_FREEFORM_TAG"],
            "availability": "open_source",
            "banner_preset": "crimson",
        },
        headers=user.headers,
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["skills"] == ["python", "fastapi"]
    assert body["availability"] == "open_source"
    assert body["banner_preset"] == "crimson"

    # Upload real PNG banner -> converted to WebP
    up = client.post(
        f"{API}/users/me/banner",
        files={"file": ("banner.png", _png_bytes(), "image/png")},
        headers=user.headers,
    )
    assert up.status_code == 200
    assert up.json()["banner_url"].endswith(".webp")

    # Reject fake SVG banner upload
    bad_svg = client.post(
        f"{API}/users/me/banner",
        files={"file": ("xss.svg", b"<svg onload=alert(1)></svg>", "image/svg+xml")},
        headers=user.headers,
    )
    assert bad_svg.status_code == 422

    # Project post persists project_status
    proj = client.post(
        f"{API}/posts",
        json={
            "title": "My CLI",
            "kind": "project",
            "project_status": "active",
            "repository_url": "https://github.com/devuser/my-cli",
            "content_html": "<p>Open source CLI tool</p>",
        },
        headers=user.headers,
    )
    assert proj.status_code == 201
    assert proj.json()["project_status"] == "active"


def test_github_showcase_sync_and_preferences(client, db, make_user, monkeypatch):
    user = make_user("ghdev")
    db.add(
        UserIdentity(
            user_id=user.id,
            provider="github",
            provider_user_id="424242",
            provider_username="octocat",
            access_token_enc=crypto.encrypt("gho_fake_token", "oauth_github"),
        )
    )
    db.add(GitHubProfile(user_id=user.id, github_username="octocat", selected_repos=[], show_on_profile=True))
    db.commit()

    def fake_github_json(url, *, token=None, body=None):
        if "/repos?" in url:
            return [
                {
                    "name": "arabdev",
                    "full_name": "octocat/arabdev",
                    "description": "Arabic dev platform",
                    "html_url": "https://github.com/octocat/arabdev",
                    "language": "Python",
                    "stargazers_count": 120,
                    "forks_count": 15,
                    "fork": False,
                    "archived": False,
                    "private": False,
                    "pushed_at": "2026-12-01T00:00:00Z",
                }
            ]
        if url.endswith("/graphql"):
            return {
                "data": {
                    "user": {
                        "contributionsCollection": {
                            "contributionCalendar": {
                                "totalContributions": 42,
                                "weeks": [
                                    {
                                        "contributionDays": [
                                            {
                                                "date": "2026-12-01",
                                                "contributionCount": 3,
                                                "color": "#40c463",
                                                "contributionLevel": "SECOND_QUARTILE",
                                            }
                                        ]
                                    }
                                ],
                            }
                        }
                    }
                }
            }
        return {"login": "octocat", "public_repos": 1, "followers": 99, "html_url": "https://github.com/octocat"}

    monkeypatch.setattr(github_profile_service, "_github_json", fake_github_json)

    sync = client.post(f"{API}/users/me/github/sync", headers=user.headers)
    assert sync.status_code == 200
    assert sync.json()["username"] == "octocat"
    assert sync.json()["repos"][0]["name"] == "arabdev"
    assert sync.json()["contributions"]["total_contributions"] == 42

    prefs = client.patch(
        f"{API}/users/me/github/preferences",
        json={"selected_repos": ["arabdev"], "show_contributions": True},
        headers=user.headers,
    )
    assert prefs.status_code == 200
    assert prefs.json()["selected_repos"] == ["arabdev"]


# ---------------------------------------------------------------- Admin Security & Abuse Center


def test_admin_security_center_and_audit_log(client, db, make_user):
    member = make_user("regular")
    admin = make_user("mod", "mod@example.com")
    admin_row = db.get(User, admin.id)
    admin_row.is_admin = True
    db.commit()

    # Non-admins strictly forbidden
    assert client.get(f"{API}/admin/security/overview", headers=member.headers).status_code == 403
    assert client.post(
        f"{API}/admin/security/users/{member.id}/action",
        json={"action": "restrict", "days": 7},
        headers=member.headers,
    ).status_code == 403

    # Seed security event
    db.add(
        SecurityEvent(
            user_id=member.id,
            event_type="spam_post_monitored",
            severity="medium",
            score=45,
            domain="ads.example",
            reasons=["tracking_params:2"],
        )
    )
    db.commit()

    ov = client.get(f"{API}/admin/security/overview", headers=admin.headers)
    assert ov.status_code == 200
    assert any(u["id"] == member.id for u in ov.json()["flagged_accounts"])

    act = client.post(
        f"{API}/admin/security/users/{member.id}/action",
        json={"action": "mark_legitimate", "reason": "Reviewed manually"},
        headers=admin.headers,
    )
    assert act.status_code == 200

    audits = client.get(f"{API}/admin/security/audit-logs", headers=admin.headers)
    assert audits.status_code == 200
    assert audits.json()[0]["action"] == "user:mark_legitimate"
