"""Production policy exercised against in-memory SQLite and local provider doubles."""

from datetime import timedelta

import pytest

from app.core import rate_limit
from app.core.config import settings
from app.core.errors import ServiceUnavailable, UnprocessableEntity
from app.services import password_check, turnstile_service
from app.utils.time import utcnow
from tests.conftest import API, PASSWORD
from tests.test_auth import register_payload, replace_refresh_cookie


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setattr(settings, "turnstile_site_key", "site")
    monkeypatch.setattr(settings, "turnstile_secret_key", "secret")
    monkeypatch.setattr(settings, "turnstile_hostnames", ["app.example.com"])


@pytest.mark.parametrize(
    ("site", "secret"),
    [
        ("", ""),
        ("site", ""),
        ("", "secret"),
        ("1x00000000000000000000AA", "secret"),
        ("site", "1x0000000000000000000000000000000AA"),
    ],
)
def test_production_missing_or_dummy_keys_fail_closed(client, make_user, monkeypatch, site, secret):
    account = make_user()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "turnstile_site_key", site)
    monkeypatch.setattr(settings, "turnstile_secret_key", secret)
    assert client.get(f"{API}/auth/config").json()["turnstile_site_key"] is None
    for response in [
        client.post(f"{API}/auth/login", json={"email": account.email, "password": PASSWORD}),
        client.patch(f"{API}/users/me/settings", headers=account.headers, json={"language": "en"}),
    ]:
        assert response.status_code == 503
        assert response.json()["code"] == "turnstile_unavailable"


@pytest.mark.parametrize(
    "override",
    [
        {"action": None},
        {"action": "publish_post"},
        {"hostname": None},
        {"hostname": "other.example.com"},
        {"challenge_ts": None},
        {"challenge_ts": "malformed"},
        {"challenge_ts": "1999-01-01T01:00:00Z"},
        {"challenge_ts": "2999-01-01T01:00:00Z"},
        {"success": False, "error-codes": ["timeout-or-duplicate"]},
    ],
)
def test_siteverify_rejects_wrong_context_expired_and_duplicate(configured, monkeypatch, override):
    response = {
        "success": True,
        "action": "login",
        "hostname": "app.example.com",
        "challenge_ts": utcnow().isoformat(),
        **override,
    }
    monkeypatch.setattr(turnstile_service, "siteverify", lambda *_, **__: response)
    with pytest.raises(UnprocessableEntity):
        turnstile_service.verify("test-token", action="login")


def test_siteverify_outage_retries_the_same_attempt_then_stops(configured, monkeypatch, caplog):
    calls = []

    def unavailable(token, remote_ip, key):
        calls.append(key)
        raise TimeoutError("sensitive value")

    monkeypatch.setattr(turnstile_service, "_post", unavailable)
    with pytest.raises(ServiceUnavailable):
        turnstile_service.verify("test-token", action="register")
    assert len(calls) == 2 and calls[0] == calls[1]
    assert "sensitive value" not in caplog.text


def test_action_guards_and_session_pass_are_distinct(client, make_user, make_post, monkeypatch):
    user = make_user()
    post = make_post(user)
    login = client.post(f"{API}/auth/login", json={"email": user.email, "password": PASSWORD})
    other = login.json()["tokens"]["access_token"]
    monkeypatch.setattr(settings, "turnstile_site_key", "site")
    monkeypatch.setattr(settings, "turnstile_secret_key", "secret")
    monkeypatch.setattr(settings, "turnstile_hostnames", ["app.example.com"])
    monkeypatch.setattr(
        turnstile_service,
        "siteverify",
        lambda *_, **__: {
            "success": True,
            "action": "human_check",
            "hostname": "app.example.com",
            "challenge_ts": (utcnow() - timedelta(seconds=2)).isoformat(),
        },
    )
    result = client.post(f"{API}/users/me/human-check", headers={**user.headers, "X-Turnstile-Token": "human"})
    token = result.json()["token"]
    headers = {**user.headers, "X-ArabDev-Human": token}
    for path in [
        "/auth/login",
        "/auth/register",
        "/auth/github/start",
        "/auth/forgot-password",
        "/auth/reset-password",
        "/users/me/email",
        "/users/me/password",
        "/posts",
        f"/posts/{post['id']}/comments",
    ]:
        response = client.post(f"{API}{path}", headers=headers, json={})
        assert response.json()["code"] == "turnstile_missing", path
    path = f"{API}/posts/{post['id']}"
    edit = {"content_html": "<p>Updated</p>"}
    assert client.put(path, json=edit, headers=user.headers).json()["code"] == "human_check_required"
    assert client.put(path, json=edit, headers=headers).status_code == 200
    borrowed = {**headers, "Authorization": f"Bearer {other}"}
    assert client.get(f"{API}/users/me/export", headers=borrowed).json()["code"] == "human_check_required"
    assert client.get(f"{API}/users/me/export", headers=headers).status_code == 200
    assert client.post(f"{API}/admin/users/1/lift", headers=headers).json()["code"] == "admin_required"


def test_logout_cannot_be_undone_by_a_recently_rotated_cookie(client, make_user):
    account = make_user()
    cookie = client.cookies.get(settings.refresh_cookie_name)
    assert client.post(f"{API}/auth/refresh").status_code == 200
    assert client.get(f"{API}/users/me", headers=account.headers).status_code == 200
    assert client.post(f"{API}/auth/logout").status_code == 204
    assert client.get(f"{API}/users/me", headers=account.headers).status_code == 401
    replace_refresh_cookie(client, cookie)
    assert client.post(f"{API}/auth/refresh").status_code == 401


def test_redis_outage_preserves_rate_limits_in_production(monkeypatch, caplog):
    monkeypatch.setattr(settings, "environment", "production")

    def unavailable():
        raise OSError("sensitive connection info")

    monkeypatch.setattr(rate_limit, "get_limiter", unavailable)
    assert rate_limit.consume("signup", "someone", 1, 300)[0]
    assert not rate_limit.consume("signup", "someone", 1, 300)[0]
    assert "sensitive connection info" not in caplog.text


def test_missing_mail_does_not_silently_disable_codes(configured, client, monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(password_check, "breach_count", lambda _: 0)
    monkeypatch.setattr(
        turnstile_service,
        "siteverify",
        lambda *_, **__: {
            "success": True,
            "action": "register",
            "hostname": "app.example.com",
            "challenge_ts": utcnow().isoformat(),
        },
    )
    result = client.post(f"{API}/auth/register", json=register_payload(), headers={"X-Turnstile-Token": "registration"})
    assert result.status_code == 503
    assert result.json()["code"] == "mail_unavailable"
    assert "tokens" not in result.json()
    assert settings.refresh_cookie_name not in result.cookies
