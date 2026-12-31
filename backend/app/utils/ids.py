"""Cryptographically secure random public identifiers for user-facing URLs.

Public IDs prevent enumeration of sequential database primary keys while internal integer
primary keys and foreign keys stay intact. They are NOT authorization tokens: every
read, edit, delete, and moderation endpoint still enforces full permission checks.
"""

import re
import secrets

# Unambiguous lowercase alphanumeric alphabet (36 symbols):
# 10 chars => ~51.7 bits of entropy (3.65e15 possible IDs).
_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz"
PUBLIC_ID_LENGTH = 10
PUBLIC_ID_RE = re.compile(r"^[0-9a-z]{8,16}$")


def generate_public_id(length: int = PUBLIC_ID_LENGTH) -> str:
    """Return a URL-safe random identifier guaranteed not to be purely numeric."""
    while True:
        value = "".join(secrets.choice(_ALPHABET) for _ in range(length))
        # Ensure a public_id can never be confused with a legacy numeric post ID.
        if not value.isdigit():
            return value


def is_public_id(value: str) -> bool:
    return bool(value) and not value.isdigit() and bool(PUBLIC_ID_RE.fullmatch(value))
