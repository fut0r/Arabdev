"""Encryption for the few secrets the server has to read back, such as authenticator keys
and optional OAuth access tokens.

Passwords and codes are hashed, never encrypted; this is only for values that must be used
again. For OAuth tokens, a dedicated TOKEN_ENCRYPTION_KEY is used when configured so token
encryption can be rotated independently of JWT signing; otherwise the key is derived from
SECRET_KEY via domain-separated HMAC-SHA256.
"""

import base64
import hashlib
import hmac

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings


def _fernet(purpose: str) -> Fernet:
    master = (
        settings.token_encryption_key
        if purpose.startswith("oauth_") and settings.token_encryption_key
        else settings.secret_key
    )
    key = hmac.new(master.encode(), f"arabdev:{purpose}:v1".encode(), hashlib.sha256).digest()
    return Fernet(base64.urlsafe_b64encode(key))


def encrypt(value: str, purpose: str) -> str:
    return _fernet(purpose).encrypt(value.encode()).decode()


def decrypt(token: str, purpose: str) -> str | None:
    """The plain value, or None when it cannot be read (for example after a key change)."""
    try:
        return _fernet(purpose).decrypt(token.encode()).decode()
    except (InvalidToken, ValueError):
        return None
