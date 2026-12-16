"""Check the same MIME messages a provider would receive without opening a network connection."""

import re
import smtplib
from datetime import timedelta
from email import policy
from email.parser import BytesParser
from html import unescape
from unittest.mock import MagicMock
from urllib.parse import parse_qs, urlsplit

import pytest
from sqlalchemy import update

from app.core.config import settings
from app.models import PasswordResetToken, VerificationCode
from app.services import email_service as mail
from app.services import github_service
from app.utils.time import utcnow
from tests.conftest import API, PASSWORD
from tests.test_auth import replace_refresh_cookie

SITE = "https://arabdev.example"
EMAIL = "nadia@example.com"
WELCOME = {"ar": "شكرًا لانضمامك إلى ArabDev", "en": "Thank you for signing up for ArabDev"}
SUPPORT = {
    "ar": "نرد على رسائل الدعم خلال 24 ساعة. قد تستغرق بعض المشكلات التي تتطلب تحقيقًا إضافيًا وقتًا أطول لحلها.",
    "en": "We respond to support emails within 24 hours. Some issues may take longer to investigate and resolve.",
}


@pytest.fixture(autouse=True)
def email_settings(monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "mail.invalid")
    monkeypatch.setattr(settings, "frontend_url", SITE + "/")
    monkeypatch.setattr(settings, "support_email", "support@arabdev.example")
    monkeypatch.setattr(mail, "outbox", [])


@pytest.fixture
def mailbox(monkeypatch):
    messages = []
    monkeypatch.setattr(mail, "_deliver", messages.append)
    return messages


def registration(language):
    return {
        "username": "nadia",
        "email": EMAIL,
        "password": PASSWORD,
        "password_confirm": PASSWORD,
        "language": language,
    }


def assert_message(message, language, expected_url=None):
    # Check encoding and MIME boundaries as well as the HTML before serialization.
    parsed = BytesParser(policy=policy.default).parsebytes(mail._build(message).as_bytes())
    assert parsed["Subject"] == message.subject
    assert parsed["To"] == message.to
    assert parsed["Reply-To"] == settings.support_email
    assert parsed["Auto-Submitted"] == "auto-generated"
    assert parsed["Date"] and parsed["Message-ID"]
    assert parsed.get_content_type() == "multipart/alternative"
    assert [part.get_content_type() for part in parsed.iter_parts()] == ["text/plain", "text/html"]
    plain, html = [part.get_content().strip() for part in parsed.iter_parts()]
    assert plain == message.body
    assert html == message.html
    assert SUPPORT[language] in plain and SUPPORT[language] in html
    direction = "rtl" if language == "ar" else "ltr"
    assert f'<html lang="{language}" dir="{direction}">' in html
    assert re.findall(r'src="([^"]*)"', html) == [f"{SITE}/email/logo.png"]
    urls = [unescape(link) for link in re.findall(r'href="([^"]+)"', html)]
    assert "mailto:" + settings.support_email in urls
    assert all(link.startswith(("https://", "mailto:")) for link in urls)
    if expected_url:
        assert expected_url in urls and expected_url in plain
    assert PASSWORD not in plain and PASSWORD not in html
    assert "<script>" not in html
    return urls


@pytest.mark.parametrize("language", ["ar", "en"])
@pytest.mark.parametrize("verify_email", [True, False])
def test_welcome_only_after_creation_never_on_retry_or_login(client, mailbox, monkeypatch, language, verify_email):
    monkeypatch.setattr(settings, "email_codes_enabled", verify_email)
    payload = registration(language)
    started = client.post(f"{API}/auth/register", json=payload).json()
    if verify_email:
        assert started["status"] == "verification_required"
        assert len(mailbox) == 1 and mailbox[0].subject != WELCOME[language]
        challenge = started["challenge"]["challenge_id"]
        code = re.search(r"(?m)^\d{6}$", mailbox[0].body)[0]
        confirmation = {"challenge_id": challenge, "code": code}
        assert client.post(f"{API}/auth/verify", json=confirmation).status_code == 200
        assert client.post(f"{API}/auth/verify", json=confirmation).status_code == 422
    else:
        assert started["status"] == "authenticated"
    welcome = mailbox[-1]
    assert welcome.subject == WELCOME[language]
    assert welcome.to == EMAIL and "nadia" in welcome.body
    assert_message(welcome, language, SITE + "/")
    assert client.post(f"{API}/auth/register", json=payload).status_code == 409
    login = client.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert login.status_code == 200
    if login.json()["status"] == "verification_required":
        confirmation = {
            "challenge_id": login.json()["challenge"]["challenge_id"],
            "code": re.search(r"(?m)^\d{6}$", mailbox[-1].body)[0],
        }
        assert client.post(f"{API}/auth/verify", json=confirmation).status_code == 200
    assert [m for m in mailbox if m.subject in WELCOME.values()] == [welcome]
    assert_message(mailbox[-1], language, SITE + "/settings/security")


def test_github_welcome_once_with_escaped_display_name(client, mailbox, monkeypatch):
    monkeypatch.setattr(settings, "github_client_id", "testing")
    monkeypatch.setattr(settings, "github_client_secret", "temporary")

    def github(url, **kwargs):
        if url.endswith("access_token"):
            return {"access_token": "provider-token"}
        if url.endswith("/emails"):
            return [{"email": EMAIL, "verified": True, "primary": True}]
        return {"id": 12345, "name": "Nadia <script> & Co."}

    monkeypatch.setattr(github_service, "_request", github)
    for code in ("first", "second"):
        start = client.post(f"{API}/auth/github/start", json={"language": "en"}).json()
        state = parse_qs(urlsplit(start["url"]).query)["state"][0]
        response = client.post(f"{API}/auth/github/complete", json={"code": code, "state": state})
        assert response.status_code == 200
    (welcome,) = [m for m in mailbox if m.subject in WELCOME.values()]
    assert_message(welcome, "en", SITE + "/")
    assert "Nadia &lt;script&gt; &amp; Co." in welcome.html
    assert "provider-token" not in welcome.html


@pytest.mark.parametrize("language", ["ar", "en"])
@pytest.mark.parametrize("purpose", ["register", "login", "password_change", "email_change"])
def test_code_is_only_in_the_body_not_links_or_subject(mailbox, purpose, language):
    mail.send_verification_code(EMAIL, "067812", purpose, language)
    (message,) = mailbox
    links = assert_message(message, language)
    assert "067812" not in message.subject and all("067812" not in href for href in links)
    assert message.body.count("067812") == message.html.count("067812") == 1
    assert str(settings.verification_code_ttl_minutes) in message.body


@pytest.mark.parametrize("language", ["ar", "en"])
@pytest.mark.parametrize("kind", list(mail._ALERT_COPY))
def test_security_and_recovery_messages(mailbox, language, kind):
    mail.send_security_alert(
        EMAIL, kind, language, detail="3" if kind == "recovery_code_used" else "private user agent"
    )
    (message,) = mailbox
    assert_message(message, language, SITE + "/settings/security")
    assert "private user agent" not in message.body and "private user agent" not in message.html
    if kind == "recovery_code_used":
        assert "3" in message.body


@pytest.mark.parametrize("language", ["ar", "en"])
def test_moderation_and_digest_links_and_untrusted_text(mailbox, language):
    guidelines = f"https://wiki.arabdev.site/{language}/#community-guidelines"
    title = "Fix <script> & logs"
    mail.send_report_received(EMAIL, language, title, "spam", hidden=True)
    mail.send_post_hidden(EMAIL, language, title)
    mail.send_decision_to_reporter(EMAIL, language, title, action_taken=True)
    mail.send_decision_to_author(
        EMAIL, language, title, removed=True, restricted_until=None, suspended=True, note="Please check <script>"
    )
    for message in mailbox:
        assert_message(message, language, guidelines)
        assert "&lt;script&gt;" in message.html
    unsubscribe = SITE + "/api/v1/digest/unsubscribe?token=example"
    assert mail.send_digest(EMAIL, language, [(title, SITE + "/posts/31")], unsubscribe)
    links = assert_message(mailbox[-1], language, SITE + "/explore")
    assert SITE + "/posts/31" in links and unsubscribe in links
    assert "&lt;script&gt;" in mailbox[-1].html


def test_expired_registration_cannot_trigger_a_welcome(client, db, mailbox, monkeypatch):
    monkeypatch.setattr(settings, "email_codes_enabled", True)
    challenge = client.post(f"{API}/auth/register", json=registration("en")).json()["challenge"]
    db.execute(update(VerificationCode).values(expires_at=utcnow() - timedelta(minutes=1)))
    db.commit()
    code = re.search(r"(?m)^\d{6}$", mailbox[0].body)[0]
    response = client.post(f"{API}/auth/verify", json={"challenge_id": challenge["challenge_id"], "code": code})
    assert response.json()["code"] == "code_expired"
    assert len(mailbox) == 1


def test_reset_link_reaches_the_api_but_expires(client, make_user, mailbox, db):
    account = make_user()
    client.post(f"{API}/auth/forgot-password", json={"email": account.email})
    links = assert_message(mailbox[-1], "ar")
    (reset,) = [url for url in links if url.startswith(SITE + "/reset-password?token=")]
    token = parse_qs(urlsplit(reset).query)["token"][0]
    assert token in mailbox[-1].body
    db.execute(update(PasswordResetToken).values(expires_at=utcnow() - timedelta(minutes=1)))
    db.commit()
    data = {"token": token, "password": "RiverView2028", "password_confirm": "RiverView2028"}
    assert client.post(f"{API}/auth/reset-password", json=data).json()["code"] == "reset_token_invalid"


def test_alert_sent_only_when_reuse_actually_ends_a_family(client, make_user, mailbox, monkeypatch):
    make_user()
    mailbox.clear()
    cookie = client.cookies.get(settings.refresh_cookie_name)
    assert client.post(f"{API}/auth/refresh").status_code == 200
    replace_refresh_cookie(client, cookie)
    assert client.post(f"{API}/auth/refresh").status_code == 200
    assert mailbox == []  # two tabs are within the grace period
    monkeypatch.setattr(settings, "refresh_reuse_grace_seconds", 0)
    for _ in range(2):
        replace_refresh_cookie(client, cookie)
        assert client.post(f"{API}/auth/refresh").status_code == 401
    (warning,) = mailbox
    assert_message(warning, "ar", SITE + "/settings/security")
    assert warning.subject == mail._ALERT_COPY["suspicious_sign_in"]["ar"]["subject"]
    assert cookie not in warning.html


def test_smtp_failure_preserves_account_and_never_logs_secrets(client, monkeypatch, caplog):
    def offline(message):
        raise smtplib.SMTPException("private failure " + message.to + message.body)

    monkeypatch.setattr(mail, "_deliver", offline)
    payload = registration("en")
    assert client.post(f"{API}/auth/register", json=payload).status_code == 200
    assert client.post(f"{API}/auth/register", json=payload).status_code == 409
    monkeypatch.setattr(settings, "environment", "production")
    mail.outbox.clear()
    with pytest.raises(mail.MailNotSent):
        mail.send_verification_code(EMAIL, "067812", "register")
    assert mail.outbox == []
    assert "SMTPException" in caplog.text
    assert EMAIL not in caplog.text and "067812" not in caplog.text and "private failure" not in caplog.text


@pytest.mark.parametrize("implicit_tls", [True, False])
def test_transport_encrypts_before_authenticating(monkeypatch, implicit_tls):
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "smtp_ssl", implicit_tls)
    monkeypatch.setattr(settings, "smtp_starttls", True)
    monkeypatch.setattr(settings, "smtp_username", "sender")
    monkeypatch.setattr(settings, "smtp_password", "example")
    smtp, smtps = MagicMock(), MagicMock()
    monkeypatch.setattr(smtplib, "SMTP", smtp)
    monkeypatch.setattr(smtplib, "SMTP_SSL", smtps)
    mail.send_verification_code(EMAIL, "123456", "register", "en")
    client = smtps if implicit_tls else smtp
    session = client.return_value
    if implicit_tls:
        smtp.assert_not_called()
        assert client.call_args.kwargs["context"].check_hostname
        expected = ["ehlo", "login", "send_message"]
    else:
        smtps.assert_not_called()
        assert session.starttls.call_args.kwargs["context"].check_hostname
        expected = ["ehlo", "starttls", "ehlo", "login", "send_message"]
    assert [call[0] for call in session.method_calls] == expected
    assert session.send_message.call_args.args[0].get_content_type() == "multipart/alternative"


def test_no_cleartext_delivery_in_production(monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "smtp_ssl", False)
    monkeypatch.setattr(settings, "smtp_starttls", False)
    smtp = MagicMock()
    monkeypatch.setattr(smtplib, "SMTP", smtp)
    with pytest.raises(mail.MailNotSent):
        mail.send_verification_code(EMAIL, "123456", "register", "en")
    smtp.assert_not_called()
