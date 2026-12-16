"""Check new passwords locally, then via Have I Been Pwned's padded range API."""

import hashlib
import logging
import re
import urllib.request
from http.client import HTTPException
from unicodedata import normalize

from app.core.config import settings
from app.core.errors import ServiceUnavailable, UnprocessableEntity

logger = logging.getLogger("arabdev.passwords")

RANGE_URL = "https://api.pwnedpasswords.com/range/"
TIMEOUT_SECONDS = 3
MAX_RESPONSE_BYTES = 512 * 1024
_RANGE_ROW = re.compile(r"([A-F0-9]{35}):([0-9]{1,12})", re.ASCII | re.IGNORECASE)

# A small offline first pass for common passwords, keyboard walks and site-name
# variants. Match the whole password only (NIST SP 800-63B §3.1.1.2). None of
# these comparisons change the password used for HIBP, hashing or sign-in.
_COMMON = frozenset(
    [
        "12345678",
        "123456789",
        "1234567890",
        "0123456789",
        "12344321",
        "12341234",
        "11223344",
        "12121212",
        "00000000",
        "11111111",
        "88888888",
        "99999999",
        "87654321",
        "987654321",
        "0987654321",
        "password",
        "password1",
        "password12",
        "password123",
        "password1234",
        "password12345",
        "password!",
        "password1!",
        "password123!",
        "password@123",
        "p@ssword",
        "p@ssw0rd",
        "p@ssw0rd!",
        "passw0rd",
        "passw0rd!",
        "passw0rd123",
        "changeme",
        "changeme123",
        "admin123",
        "admin1234",
        "admin12345",
        "admin@123",
        "adminadmin",
        "administrator",
        "root1234",
        "default123",
        "qwertyui",
        "qwertyuiop",
        "qwerty12",
        "qwerty123",
        "qwerty1234",
        "qwerty!23",
        "asdfghjk",
        "asdfghjkl",
        "zxcvbnm123",
        "1q2w3e4r",
        "1q2w3e4r5t",
        "1qaz2wsx",
        "qwer1234",
        "qwerty00",
        "abc12345",
        "abc123456",
        "abc123456789",
        "abcd1234",
        "abcdefgh",
        "abcdefghij",
        "123456abc",
        "welcome1",
        "welcome123",
        "welcome123!",
        "letmein1",
        "iloveyou",
        "iloveyou1",
        "iloveyou123",
        "sunshine",
        "princess",
        "football",
        "baseball",
        "superman",
        "computer",
        "internet",
        "whatever",
        "arabdev1",
        "arabdev12",
        "arabdev123",
        "arabdev1234",
        "arabdev123!",
        "arabdev@123",
        "arabdev.site",
    ]
)


def breach_count(password: str) -> int | None:
    """Return None for an incomplete or unavailable check. Zero requires a valid range."""
    digest = hashlib.sha1(password.encode("utf-8"), usedforsecurity=False).hexdigest().upper()
    prefix, suffix = digest[:5], digest[5:]
    request = urllib.request.Request(  # noqa: S310 - a fixed https address
        RANGE_URL + prefix, headers={"Add-Padding": "true", "User-Agent": "ArabDev-password-check"}
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:  # noqa: S310
            if response.status != 200:
                return None
            raw = response.read(MAX_RESPONSE_BYTES + 1)
            if len(raw) > MAX_RESPONSE_BYTES:
                return None
            body = raw.decode("ascii")
    except (HTTPException, OSError, ValueError):
        # Network exceptions may include the requested URL and hash prefix.
        return None

    found = 0
    has_real_rows = False
    for line in body.splitlines():
        match = _RANGE_ROW.fullmatch(line)
        if not match:
            return None
        candidate, count = match.groups()
        hits = int(count)
        if hits:  # Padded entries have count zero.
            has_real_rows = True
            if candidate.upper() == suffix:
                found = hits
    return found if has_real_rows else None


def ensure_not_breached(password: str, field: str = "password") -> None:
    if normalize("NFKC", password).strip().casefold() in _COMMON:
        raise UnprocessableEntity(
            "This password is too common. Choose a different one.", "password_too_common", field=field
        )
    if settings.environment != "production" and not settings.pwned_passwords_enabled:
        return
    count = breach_count(password)
    if count is None:
        logger.warning("Pwned Passwords check unavailable")
        raise ServiceUnavailable(
            "We couldn't check this password for known breaches. Please try again shortly.",
            "password_check_unavailable",
            headers={"Retry-After": "30"},
        )
    if count:
        raise UnprocessableEntity(
            "This password has appeared in a data breach, so attackers already try it. Choose another one.",
            "password_breached",
            field=field,
        )
