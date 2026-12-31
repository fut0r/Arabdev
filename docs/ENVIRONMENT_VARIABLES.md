# ArabDev 2.0 — Environment Variables

Never commit real secrets or print secret values in logs or reports. Configure environment-specific values in Vercel Project Settings (and local `.env` for development).

## Currently Configured in Vercel (Keys Only Verified)

| Variable | Preview | Production | Notes |
|---|:---:|:---:|---|
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | Yes | Yes | Neon PostgreSQL (pooled runtime + unpooled migrations) |
| `REDIS_URL` | Yes | Yes | Upstash Redis for sliding-window rate limits and GitHub caching |
| `SECRET_KEY` | Yes | Yes | Session signing & HMAC fallback key derivation |
| `CRON_SECRET` | Yes | Yes | Scheduled job authentication |
| `ADMIN_USERNAMES` | No | Yes | Comma-separated moderator usernames |
| `MAIL_FROM`, `SMTP_*` | No | Yes | Transactional email delivery |
| `TURNSTILE_SITE_KEY` | No | Yes | **Action recommended**: add test or preview-scoped keys on Preview |
| `TURNSTILE_SECRET_KEY` | No | Yes | **Action recommended**: add on Preview |
| `TURNSTILE_HOSTNAMES` | No | Yes | Exact allowed hostnames (comma-separated) |

## New / Missing Variables Required for Full ArabDev 2.0 Features

| Variable | Required For | Default / Behavior if Unset |
|---|---|---|
| `GITHUB_CLIENT_ID` | GitHub Sign-In & showcase | `github_enabled: false` (UI shows "Not configured") |
| `GITHUB_CLIENT_SECRET` | GitHub Sign-In & showcase | `github_enabled: false` |
| `GITHUB_REDIRECT_URI` | GitHub OAuth callback | Derived from `FRONTEND_URL` + `/auth/github/callback` |
| `GOOGLE_CLIENT_ID` | Google Sign-In (OIDC) | `google_enabled: false` (UI shows "Not configured") |
| `GOOGLE_CLIENT_SECRET` | Google Sign-In (OIDC) | `google_enabled: false` |
| `GOOGLE_REDIRECT_URI` | Google OAuth callback | Derived from `FRONTEND_URL` + `/auth/google/callback` |
| `TOKEN_ENCRYPTION_KEY` | Dedicated Fernet key for OAuth tokens | Optional; falls back to domain-separated HMAC-SHA256 key derived from `SECRET_KEY` |
| `RATE_LIMIT_FAIL_CLOSED` | Fail closed (`503`) on Redis outage in prod | Defaults to `true` |

## Additional Optional Existing Variables

- `TRUSTED_PROXY_HOPS` (default `1` — correct for Vercel direct DNS-only setup).
- `STORAGE_BACKEND` (`database` default on Vercel; supports `local` or `s3` / Cloudflare R2 if configured later).
- `S3_ENDPOINT_URL`, `S3_REGION`, `S3_BUCKET`, `S3_PUBLIC_URL`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- `MODERATION_EMAIL`, `REPORT_AUTO_HIDE_THRESHOLD` (default `3`), `REPORT_TRUSTED_AGE_DAYS` (default `7`).
- `WEEKLY_DIGEST_ENABLED` (default `false`).
- `INDEXNOW_ENABLED` (defaults to enabled in production only).
