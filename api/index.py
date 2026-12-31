"""Vercel entry point — TEMPORARY SECURITY MAINTENANCE MODE.

Active until Friday, 1 January 2027 at 15:00 GMT+3 (12:00 UTC).
Does NOT import backend config, database, Redis, or any secrets.
Returns HTTP 503 with strict no-store and security headers for every route on arabdev.site.
Revert this maintenance commit (api/index.py, vercel.json, maintenance/) to restore ArabDev 2.1.0.
"""

import json
from pathlib import Path

from fastapi import FastAPI, Request, Response

_ROOT = Path(__file__).resolve().parent.parent
_HTML_PATH = _ROOT / "maintenance" / "index.html"
_HTML_BYTES = (
    _HTML_PATH.read_bytes()
    if _HTML_PATH.exists()
    else (
        b"<!doctype html><meta charset='utf-8'><title>ArabDev Maintenance</title>"
        b"<p>ArabDev is under maintenance until 3:00 PM Saudi Arabia Time (GMT+3). "
        b"Contact: support@arabdev.site | hi@arabdev.site</p>"
    )
)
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

_COMMON_HEADERS = {
    "Retry-After": "Fri, 01 Jan 2027 12:00:00 GMT",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
}

_HTML_CSP = (
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
    "img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
)

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)


@app.middleware("http")
async def maintenance_middleware(request: Request, call_next):
    del call_next
    path = request.url.path or "/"
    is_head = request.method.upper() == "HEAD"
    if path.startswith("/api/"):
        headers = {**_COMMON_HEADERS, "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'"}
        return Response(
            content=b"" if is_head else _JSON_BYTES,
            status_code=503,
            media_type="application/json; charset=utf-8",
            headers=headers,
        )
    headers = {**_COMMON_HEADERS, "Content-Security-Policy": _HTML_CSP}
    return Response(
        content=b"" if is_head else _HTML_BYTES,
        status_code=503,
        media_type="text/html; charset=utf-8",
        headers=headers,
    )
