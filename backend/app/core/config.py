"""Application settings, loaded from environment variables and `backend/.env`."""

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlparse

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]

_INSECURE_DEFAULT_SECRET = "dev-only-insecure-secret-change-me-0123456789"  # noqa: S105 - refused in production
# The built-in secret and the placeholders from the .env.example files. Anyone can read these,
# so a server using one would let anyone sign valid access tokens.
_PLACEHOLDER_SECRETS = {_INSECURE_DEFAULT_SECRET, "change-me", "change_me", "changeme", "secret", ""}


def _normalize_database_url(url: str) -> str:
    """Hosted Postgres providers (Neon, Vercel) hand out postgres:// or postgresql:// URLs;
    point them at the psycopg 3 driver that ArabDev installs."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ArabDev API"
    environment: Literal["development", "production", "test"] = "development"
    api_v1_prefix: str = "/api/v1"

    # SQLite file for local development (backend/arabdev.db by default), or a PostgreSQL URL
    # in production, e.g. the one Neon adds to a Vercel project.
    database_url: str = "sqlite:///" + (BASE_DIR / "arabdev.db").as_posix()
    # Optional direct (non-pooled) PostgreSQL URL, used for migrations when available.
    database_url_unpooled: str | None = None
    database_echo: bool = False
    # Apply migrations and reference data when the app starts (see app/core/bootstrap.py).
    auto_migrate: bool = True

    # Set to 1 automatically by Vercel. Switches on the settings serverless hosting needs.
    vercel: bool = False
    # Vercel sends this as a bearer token when it calls the scheduled clean-up endpoint.
    cron_secret: str | None = None

    # Optional. When unset, rate limiting and caching fall back to in-process memory.
    redis_url: str | None = None

    secret_key: str = _INSECURE_DEFAULT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    refresh_token_session_hours: int = 12
    refresh_reuse_grace_seconds: int = 20
    password_reset_expire_minutes: int = 30

    refresh_cookie_name: str = "arabdev_refresh"
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    # Public address of the app, used in emails. Production: https://arabdev.site
    frontend_url: str = "http://localhost:5173"
    support_email: str = "support@arabdev.site"
    hello_email: str = "hi@arabdev.site"
    # The built app shell (the frontend's app.html) that server-rendered pages are written
    # into; see services/page_service.py. Unset, it is read from backend/spa_shell.html or
    # frontend/dist/app.html when one exists, and otherwise fetched from spa_shell_url,
    # which defaults to FRONTEND_URL/app.html.
    spa_shell_path: Path | None = None
    spa_shell_url: str | None = None
    # Sender of outgoing mail. Replies go to support, since nobody reads noreply@.
    mail_from: str = "ArabDev <noreply@arabdev.site>"

    # SMTP delivery status is logged without addresses or message contents.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_starttls: bool = True
    smtp_ssl: bool = False
    smtp_timeout_seconds: float = 10.0

    # Six-digit codes emailed when signing in, signing up and changing an email or password.
    verification_code_ttl_minutes: int = 10
    verification_max_attempts: int = 5
    verification_resend_seconds: int = 60
    # Local/test override only. A production outage cannot silently remove verification.
    email_codes_enabled: bool | None = None

    # Refuse new passwords found in public breaches (services/password_check.py). Only five
    # characters of the password's hash leave the server. Always on in production.
    pwned_passwords_enabled: bool = True

    # Tell Bing, Yandex and the other IndexNow engines when a post is published, edited or
    # deleted (services/indexnow.py). Leave unset to do it in production only.
    indexnow_enabled: bool | None = None

    # Cloudflare Turnstile. Both keys must be present for the checks to run.
    turnstile_site_key: str | None = None
    turnstile_secret_key: str | None = None
    turnstile_verify_url: str = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
    turnstile_timeout_seconds: float = 8.0
    # Exact hostnames. In production the fallback is the public frontend hostname.
    turnstile_hostnames: Annotated[list[str], NoDecode] = []

    # Moderation. These usernames can review reports, on top of accounts marked admin in the
    # database (see `python -m app.cli make-admin`). Comma-separated in the environment.
    admin_usernames: Annotated[list[str], NoDecode] = []
    # Where new reports are emailed. Defaults to the support address.
    moderation_email: str | None = None
    # This many open reports from different people hide a post until a moderator decides.
    report_auto_hide_threshold: int = 3
    report_trusted_age_days: int = 7
    # Resolved reports are deleted after this many days.
    report_retention_days: int = 365

    # "local" writes files under media_root; "database" keeps them in the media table, for
    # hosts without a persistent disk such as Vercel.
    storage_backend: Literal["local", "database", "s3"] = "local"
    s3_endpoint_url: str | None = None
    s3_region: str = "auto"
    s3_bucket: str | None = None
    s3_public_url: str | None = None
    s3_access_key_id: str | None = None
    s3_secret_access_key: str | None = None
    weekly_digest_enabled: bool = False
    github_client_id: str | None = None
    github_client_secret: str | None = None
    github_redirect_uri: str | None = None
    google_client_id: str | None = None
    google_client_secret: str | None = None
    google_redirect_uri: str | None = None
    # Optional dedicated encryption key for stored OAuth provider tokens (falls back to HKDF/HMAC from SECRET_KEY).
    token_encryption_key: str | None = None
    # When True in production and Redis is unavailable, critical auth/publish limits fail closed (503)
    # instead of silently falling back to per-instance process memory.
    rate_limit_fail_closed: bool = True
    media_root: Path = BASE_DIR / "media"
    media_url: str = "/media"
    max_upload_bytes: int = 5 * 1024 * 1024

    rate_limit_enabled: bool = True
    # How many reverse proxies in front of the API append to X-Forwarded-For. Rate limits key on
    # the address the outermost of them saw; entries further left come from the client and can be
    # forged. 1 fits Vercel (which replaces the header) and the nginx in docker-compose; add one for
    # each further proxy in front, such as Cloudflare's orange-cloud proxy. 0 ignores the header.
    trusted_proxy_hops: int = 1

    @field_validator("cors_origins", "turnstile_hostnames", "admin_usernames", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("database_url", "database_url_unpooled")
    @classmethod
    def _normalize_urls(cls, value: str | None) -> str | None:
        return _normalize_database_url(value) if value else value

    @model_validator(mode="after")
    def _serverless_defaults(self) -> "Settings":
        if self.vercel:
            explicit = self.model_fields_set
            if "environment" not in explicit:
                self.environment = "production"
            if "storage_backend" not in explicit:
                self.storage_backend = "database"
            if "cookie_secure" not in explicit:
                self.cookie_secure = True
            if "frontend_url" not in explicit:
                self.frontend_url = "https://arabdev.site"
            if self.is_sqlite:
                raise ValueError(
                    "DATABASE_URL must point to PostgreSQL on Vercel: add a Neon database "
                    "under the project's Storage tab"
                )
        return self

    # COOKIE_SECURE also gates the HSTS header in main.py, so forcing it on here turns HSTS on too.
    @model_validator(mode="after")
    def _check_production_cookie_secure(self) -> "Settings":
        if self.environment == "production" and not self.cookie_secure:
            host = (urlparse(self.frontend_url).hostname or "").lower()
            if host not in {"localhost", "127.0.0.1", "::1"}:
                raise ValueError(
                    f"COOKIE_SECURE must be true in production when FRONTEND_URL host is {host!r} "
                    "(not localhost): refresh cookies would travel over plain HTTP and no HSTS header "
                    "is sent. Set COOKIE_SECURE=true, or set FRONTEND_URL to a localhost URL for a "
                    "local-only run."
                )
        return self

    @model_validator(mode="after")
    def _check_production_secret(self) -> "Settings":
        if self.environment == "production" and self.secret_key.lower() in _PLACEHOLDER_SECRETS:
            raise ValueError("SECRET_KEY must be set in production")
        return self

    @model_validator(mode="after")
    def _check_production_cors(self) -> "Settings":
        if self.environment == "production":
            bad = [o for o in self.cors_origins if o.strip().lower() in {"*", "null"} or "*" in o]
            if bad:
                raise ValueError(
                    f"CORS_ORIGINS {bad} must not be used with allow_credentials=True in production: "
                    'a wildcard reflects any origin and the literal "null" origin is sent by sandboxed '
                    "iframes and file:// pages. List each real origin explicitly, "
                    "e.g. CORS_ORIGINS=https://arabdev.site"
                )
        return self

    @property
    def github_configured(self) -> bool:
        return bool(self.github_client_id and self.github_client_secret)

    @property
    def google_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def resolved_github_redirect_uri(self) -> str:
        return (self.github_redirect_uri or (self.frontend_url.rstrip("/") + "/auth/github/callback")).strip()

    @property
    def resolved_google_redirect_uri(self) -> str:
        return (self.google_redirect_uri or (self.frontend_url.rstrip("/") + "/auth/google/callback")).strip()

    @model_validator(mode="after")
    def _check_storage(self) -> "Settings":
        if self.storage_backend == "s3" and not all(
            (self.s3_bucket, self.s3_public_url, self.s3_access_key_id, self.s3_secret_access_key)
        ):
            raise ValueError("S3 storage requires bucket, public URL and credentials")
        if self.s3_public_url and not self.s3_public_url.startswith("https://"):
            raise ValueError("S3_PUBLIC_URL must use HTTPS")
        if self.s3_endpoint_url and not self.s3_endpoint_url.startswith("https://"):
            raise ValueError("S3_ENDPOINT_URL must use HTTPS")
        return self

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host)

    @property
    def turnstile_configured(self) -> bool:
        keys = (self.turnstile_site_key, self.turnstile_secret_key)
        if not all(key and key.strip() for key in keys):
            return False
        # Cloudflare's public dummy keys are for local testing only.
        return self.environment != "production" or not any(
            key and key.startswith(("1x00000000", "2x00000000", "3x00000000")) for key in keys
        )

    @property
    def indexnow_active(self) -> bool:
        if self.indexnow_enabled is not None:
            return self.indexnow_enabled
        return self.environment == "production"

    @property
    def email_codes_required(self) -> bool:
        """Whether sign-in, sign-up and account changes ask for an emailed code."""
        if self.environment == "production":
            return True
        if self.email_codes_enabled is not None:
            return self.email_codes_enabled
        return self.smtp_configured

    @property
    def migration_url(self) -> str:
        return self.database_url_unpooled or self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
