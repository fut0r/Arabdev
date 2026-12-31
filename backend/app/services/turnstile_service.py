"""Cloudflare Turnstile: proof that a real browser, not a script, sent the request.

The widget hands the browser a token; this checks that token with Cloudflare before the
request is allowed through. Tokens are single-use and expire after five minutes, so each
protected action needs its own. The secret key never leaves the server.

Only offline development and tests may run without a pair of keys.
"""

import json
import logging
import urllib.parse
import urllib.request
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta
from http.client import HTTPException
from typing import Annotated

from fastapi import Header, Request

from app.core.config import settings
from app.core.errors import ServiceUnavailable, UnprocessableEntity
from app.core.rate_limit import client_ip
from app.utils.time import utcnow

logger = logging.getLogger("arabdev.turnstile")

TOKEN_HEADER = "X-Turnstile-Token"  # noqa: S105 - a header name, not a secret
MAX_TOKEN_LENGTH = 2048
MAX_AGE = timedelta(minutes=5)
CLOCK_SKEW = timedelta(seconds=10)
MAX_RESPONSE_BYTES = 16384

# Cloudflare's own wording, mapped to what the visitor should do about it.
_RETRYABLE = {"timeout-or-duplicate", "invalid-input-response", "missing-input-response"}


class TurnstileUnavailable(ServiceUnavailable):
    code = "turnstile_unavailable"

    def __init__(self) -> None:
        super().__init__("We could not run the security check just now. Please try again.")


def required() -> bool:
    """An incomplete configuration must never switch a protected route off."""
    if settings.turnstile_configured:
        return True
    if settings.environment == "production" or settings.turnstile_site_key or settings.turnstile_secret_key:
        raise TurnstileUnavailable()
    return False


def _post(token: str, remote_ip: str | None, idempotency_key: str) -> dict:
    form = {"secret": settings.turnstile_secret_key or "", "response": token, "idempotency_key": idempotency_key}
    if remote_ip:
        form["remoteip"] = remote_ip
    # The verify URL is a setting with an https default, never user input.
    request = urllib.request.Request(  # noqa: S310
        settings.turnstile_verify_url,
        data=urllib.parse.urlencode(form).encode("utf-8"),
        headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": "ArabDev/1.0"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=settings.turnstile_timeout_seconds) as response:  # noqa: S310
        raw = response.read(MAX_RESPONSE_BYTES + 1)
        if response.status != 200 or len(raw) > MAX_RESPONSE_BYTES:
            raise ValueError("Invalid Siteverify response")
        result = json.loads(raw)
        if not isinstance(result, dict) or not isinstance(result.get("success"), bool):
            raise ValueError("Malformed Siteverify response")
        return result


def siteverify(token: str, *, remote_ip: str | None = None) -> dict:
    """Ask Cloudflare about a token, retrying once on a network error.

    The same idempotency key is used for both attempts, so a retry after a timeout is not
    mistaken for someone replaying the token.
    """
    idempotency_key = str(uuid.uuid4())
    for attempt in range(2):
        try:
            return _post(token, remote_ip, idempotency_key)
        except (HTTPException, OSError, ValueError):
            logger.warning("Turnstile verification attempt %d failed", attempt + 1)
    raise TurnstileUnavailable()


def _valid_host(hostname: object) -> bool:
    if not isinstance(hostname, str) or not hostname:
        return False
    allowed = settings.turnstile_hostnames
    if allowed:
        return hostname.lower() in {host.lower() for host in allowed}
    if settings.environment == "production":
        expected = (urllib.parse.urlparse(settings.frontend_url).hostname or "").lower()
        return bool(expected) and hostname.lower() == expected
    return True


def _fresh(timestamp: object) -> bool:
    if not isinstance(timestamp, str):
        return False
    try:
        solved = datetime.fromisoformat(timestamp)
    except ValueError:
        return False
    return solved.tzinfo is not None and -CLOCK_SKEW <= utcnow() - solved < MAX_AGE


def verify(token: str | None, *, action: str, remote_ip: str | None = None) -> None:
    """Siteverify enforces single use across workers, including concurrent submissions."""
    if not required():
        return
    if not token or not token.strip() or len(token) > MAX_TOKEN_LENGTH:
        raise UnprocessableEntity(
            "Please complete the security check and try again.", "turnstile_missing", field="turnstile_token"
        )

    result = siteverify(token, remote_ip=remote_ip)
    if result.get("success") is True:
        if result.get("action") != action or not _valid_host(result.get("hostname")):
            raise UnprocessableEntity(
                "Please complete the security check and try again.", "turnstile_failed", field="turnstile_token"
            )
        if _fresh(result.get("challenge_ts")):
            return
    else:
        codes = result.get("error-codes", [])
        if not isinstance(codes, list) or not all(isinstance(code, str) for code in codes):
            raise TurnstileUnavailable()
        if any(code.endswith("input-secret") or code == "internal-error" for code in codes):
            raise TurnstileUnavailable()
        if not _RETRYABLE.intersection(codes):
            raise UnprocessableEntity(
                "Please complete the security check and try again.", "turnstile_failed", field="turnstile_token"
            )
    raise UnprocessableEntity(
        "That security check expired. Please try again.", "turnstile_expired", field="turnstile_token"
    )


def guard(action: str) -> Callable[..., None]:
    """Route dependency: `dependencies=[Depends(turnstile_service.guard("login"))]`.

    The browser sends the widget's token in the X-Turnstile-Token header, which keeps
    request bodies (including multipart uploads) unchanged.
    """

    def dependency(
        request: Request,
        x_turnstile_token: Annotated[str | None, Header(description="Cloudflare Turnstile token")] = None,
    ) -> None:
        verify(x_turnstile_token, action=action, remote_ip=client_ip(request))

    return dependency
