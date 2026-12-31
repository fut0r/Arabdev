"""Google OpenID Connect (Authorization Code + PKCE + nonce) with strict ID token verification.

Uses `pyjwt` and `cryptography` (already installed) to verify Google's RS256 ID token
signature against Google's JWKS keys, validating `iss`, `aud`, `exp`, `nonce`, and `sub`.
Never merges accounts solely by matching email addresses.
"""

import base64
import hashlib
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

import jwt
from jwt.algorithms import RSAAlgorithm
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import BadRequest, Conflict, NotFound, ServiceUnavailable, Unauthorized
from app.core.security import hash_password
from app.models import User, UserIdentity
from app.repositories import users as users_repo
from app.services import email_service, spam_guard
from app.utils.time import utcnow

COOKIE = "arabdev_google"
_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
_jwks_cache: tuple[float, dict] | None = None


def enabled() -> None:
    if not settings.google_configured:
        raise NotFound("Google sign-in is not configured", "not_found")


def start(user_id: int | None, language: str) -> tuple[str, str]:
    enabled()
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    cookie = jwt.encode(
        {
            "purpose": "google_oauth",
            "state": state,
            "nonce": nonce,
            "verifier": verifier,
            "user_id": user_id,
            "language": language,
            "exp": utcnow() + timedelta(minutes=10),
        },
        settings.secret_key,
        algorithm=settings.jwt_algorithm,
    )
    query = urllib.parse.urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.resolved_google_redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "access_type": "online",
            "prompt": "select_account",
        }
    )
    return "https://accounts.google.com/o/oauth2/v2/auth?" + query, cookie


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _request_json(url: str, *, data: dict | None = None) -> dict:
    headers = {"Accept": "application/json", "User-Agent": "ArabDev/2.0"}
    body = urllib.parse.urlencode(data).encode() if data else None
    request = urllib.request.Request(url, data=body, headers=headers)  # noqa: S310 - fixed Google HTTPS endpoints
    try:
        opener = urllib.request.build_opener(_NoRedirect())
        with opener.open(request, timeout=10) as response:
            return json.loads(response.read(1_000_000))
    except (urllib.error.URLError, ValueError, TimeoutError):
        raise ServiceUnavailable("Google sign-in is unavailable. Please try again.", "google_unavailable") from None


def _get_jwks() -> dict:
    global _jwks_cache
    now = time.monotonic()
    if _jwks_cache and _jwks_cache[0] > now:
        return _jwks_cache[1]
    data = _request_json(_JWKS_URL)
    if not isinstance(data, dict) or not isinstance(data.get("keys"), list):
        raise ServiceUnavailable("Google verification keys are unavailable.", "google_unavailable")
    _jwks_cache = (now + 3600, data)
    return data


def verify_id_token(id_token: str, expected_nonce: str) -> dict:
    """Verify Google ID token signature, issuer, audience, expiry, and nonce."""
    try:
        header = jwt.get_unverified_header(id_token)
    except jwt.PyJWTError:
        raise BadRequest("Google identity token is invalid", "google_denied") from None
    kid = header.get("kid")
    alg = header.get("alg")
    if alg != "RS256" or not kid:
        raise BadRequest("Google identity token algorithm is not supported", "google_denied")

    jwks = _get_jwks()
    key_data = next((k for k in jwks.get("keys", []) if k.get("kid") == kid), None)
    if key_data is None:
        raise BadRequest("Google signing key was not recognized", "google_denied")

    try:
        public_key = RSAAlgorithm.from_jwk(json.dumps(key_data))
        claims = jwt.decode(
            id_token,
            public_key,
            algorithms=["RS256"],
            audience=settings.google_client_id,
            options={"require": ["sub", "iss", "aud", "exp", "iat"]},
        )
    except jwt.PyJWTError:
        raise BadRequest("Google identity token could not be verified", "google_denied") from None

    if claims.get("iss") not in _ISSUERS:
        raise BadRequest("Google identity token issuer is invalid", "google_denied")
    if not secrets.compare_digest(str(claims.get("nonce") or ""), expected_nonce):
        raise BadRequest("Google sign-in verification mismatch. Start again.", "google_state_invalid")
    return claims


def complete(db: Session, cookie: str | None, state: str, code: str, viewer: User | None) -> tuple[User, bool]:
    enabled()
    try:
        pending = jwt.decode(cookie or "", settings.secret_key, algorithms=[settings.jwt_algorithm])
        if pending.get("purpose") != "google_oauth" or not secrets.compare_digest(pending["state"], state):
            raise ValueError
        linking = pending.get("user_id")
        if linking and (viewer is None or viewer.id != linking):
            raise ValueError
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        raise BadRequest("Google sign-in expired or changed. Start again.", "google_state_invalid") from None

    token_resp = _request_json(
        "https://oauth2.googleapis.com/token",
        data={
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "code": code,
            "code_verifier": pending["verifier"],
            "grant_type": "authorization_code",
            "redirect_uri": settings.resolved_google_redirect_uri,
        },
    )
    id_token = token_resp.get("id_token")
    if not isinstance(id_token, str) or not id_token:
        raise BadRequest("Google authorization was not completed", "google_denied")

    claims = verify_id_token(id_token, pending["nonce"])
    sub = str(claims.get("sub", "")).strip()
    if not sub or len(sub) > 128:
        raise BadRequest("Google identity was not valid", "google_denied")
    email = str(claims.get("email") or "").strip().lower()
    email_verified = claims.get("email_verified") is True
    display_name = str(claims.get("name") or claims.get("given_name") or "").strip()

    now = utcnow()
    identity = db.scalar(
        select(UserIdentity).where(UserIdentity.provider == "google", UserIdentity.provider_user_id == sub)
    )
    if identity:
        if linking and identity.user_id != linking:
            raise Conflict("This Google account is already linked", "google_already_linked")
        identity.provider_email = email or identity.provider_email
        identity.provider_username = display_name[:100] or identity.provider_username
        identity.last_verified_at = now
        user = db.get(User, identity.user_id)
    elif linking:
        existing_for_user = db.scalar(
            select(UserIdentity).where(UserIdentity.provider == "google", UserIdentity.user_id == linking)
        )
        if existing_for_user:
            raise Conflict("This account already has a Google identity linked", "google_already_linked")
        user = viewer
        db.add(
            UserIdentity(
                user_id=user.id,
                provider="google",
                provider_user_id=sub,
                provider_username=display_name[:100] or None,
                provider_email=email or None,
                scopes="openid email profile",
                last_verified_at=now,
            )
        )
    else:
        if not email or not email_verified:
            raise BadRequest("Verify your email address with Google first", "google_email_required")
        if users_repo.email_taken(db, email):
            raise Conflict("Sign in with your existing account and link Google in Settings", "google_link_existing")
        spam_guard.ensure_real_inbox(email)
        username = "g" + secrets.token_hex(8)
        while users_repo.username_taken(db, username) or username in settings.admin_usernames:
            username = "g" + secrets.token_hex(8)
        user = users_repo.create_user(
            db,
            username=username,
            email=email,
            hashed_password=hash_password(secrets.token_urlsafe(48)),
            language=pending.get("language", "ar"),
        )
        user.has_password = False
        user.profile.display_name = (display_name or username)[:50]
        user.email_verified_at = now
        db.add(
            UserIdentity(
                user_id=user.id,
                provider="google",
                provider_user_id=sub,
                provider_username=display_name[:100] or None,
                provider_email=email,
                scopes="openid email profile",
                last_verified_at=now,
            )
        )

    if not user or not user.is_active:
        raise Unauthorized("This account is unavailable", "account_inactive")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise Conflict("This Google account is already linked", "google_already_linked") from None
    if identity is None and not linking:
        email_service.send_welcome(user.email, user.profile.display_name or user.username, user.settings.language)
    return user, bool(linking)
