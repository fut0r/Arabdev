"""Vercel entry point.

MAINTENANCE MODE IS ACTIVE until Friday, 1 January 2027 at 15:00 GMT+3 (12:00 UTC).
While active, this handler does NOT import FastAPI, SQLAlchemy, Redis, or any secrets,
and returns HTTP 503 with strict no-store/security headers for all routes.
Set MAINTENANCE_MODE=0 only together with restoring vercel.json (or revert this commit).
"""

import json
import os
from pathlib import Path

_MAINTENANCE_ENABLED = os.environ.get("MAINTENANCE_MODE", "1").strip().lower() not in {"0", "false", "no", "off"}

if _MAINTENANCE_ENABLED:
    _ROOT = Path(__file__).resolve().parent.parent
    _HTML_PATH = _ROOT / "maintenance" / "index.html"
    _FAVICON_PATH = _ROOT / "frontend" / "public" / "favicon.svg"

    _HTML_BYTES = _HTML_PATH.read_bytes() if _HTML_PATH.exists() else (
        b"<!doctype html><meta charset='utf-8'><title>ArabDev Maintenance</title>"
        b"<p>ArabDev is under maintenance until 3:00 PM Saudi Arabia Time (GMT+3). "
        b"Contact: support@arabdev.site | hi@arabdev.site</p>"
    )
    _FAVICON_BYTES = _FAVICON_PATH.read_bytes() if _FAVICON_PATH.exists() else b""

    _JSON_BYTES = json.dumps(
        {
            "error": {
                "code": "maintenance",
                "message": (
                    "ArabDev is temporarily under maintenance for security reasons until "
                    "Friday, 1 January 2027 at 3:00 PM Saudi Arabia Time (GMT+3). "
                    "For help, email support@arabdev.site or hi@arabdev.site."
                ),
                "retry_after": "2027-01-01T12:00:00Z",
                "contact": ["support@arabdev.site", "hi@arabdev.site"],
                "available": [
                    "https://wiki.arabdev.site",
                    "https://privacy.arabdev.site",
                    "https://patch.arabdev.site",
                ],
            }
        }
    ).encode("utf-8")

    _COMMON_HEADERS = [
        (b"retry-after", b"Fri, 01 Jan 2027 12:00:00 GMT"),
        (b"cache-control", b"no-store, no-cache, must-revalidate, max-age=0"),
        (b"x-robots-tag", b"noindex, nofollow"),
        (b"x-content-type-options", b"nosniff"),
        (b"x-frame-options", b"DENY"),
        (b"referrer-policy", b"strict-origin-when-cross-origin"),
        (b"strict-transport-security", b"max-age=63072000; includeSubDomains"),
    ]

    async def app(scope, receive, send):
        if scope["type"] == "lifespan":
            while True:
                msg = await receive()
                if msg["type"] == "lifespan.startup":
                    await send({"type": "lifespan.startup.complete"})
                elif msg["type"] == "lifespan.shutdown":
                    await send({"type": "lifespan.shutdown.complete"})
                    return
        if scope["type"] != "http":
            return

        path = scope.get("path") or "/"
        method = (scope.get("method") or "GET").upper()

        if path == "/favicon.svg" and _FAVICON_BYTES:
            await send(
                {
                    "type": "http.response.start",
                    "status": 200,
                    "headers": [
                        (b"content-type", b"image/svg+xml"),
                        (b"cache-control", b"public, max-age=3600"),
                        (b"x-content-type-options", b"nosniff"),
                    ],
                }
            )
            await send({"type": "http.response.body", "body": b"" if method == "HEAD" else _FAVICON_BYTES})
            return

        if path.startswith("/api/"):
            body = _JSON_BYTES
            headers = _COMMON_HEADERS + [
                (b"content-type", b"application/json; charset=utf-8"),
                (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
            ]
        else:
            body = _HTML_BYTES
            headers = _COMMON_HEADERS + [
                (b"content-type", b"text/html; charset=utf-8"),
                (
                    b"content-security-policy",
                    (
                        b"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
                        b"img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
                    ),
                ),
            ]

        await send({"type": "http.response.start", "status": 503, "headers": headers})
        await send({"type": "http.response.body", "body": b"" if method == "HEAD" else body})
else:
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

    from app.core.config import settings

    if settings.auto_migrate:
        from app.core.bootstrap import prepare_database

        prepare_database()

    from app.main import app  # noqa: F401
