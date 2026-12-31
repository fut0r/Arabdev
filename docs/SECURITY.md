# ArabDev 2.0 — Security Architecture

This document describes the layered anti-abuse, rate-limiting, verification, and authorization controls implemented in ArabDev 2.0.

## Defense Layers

### 1. Cloudflare Turnstile (Server-Side Verification)
- Implemented in `backend/app/services/turnstile_service.py`.
- Validates every protected submission server-side via Cloudflare Siteverify (`TURNSTILE_VERIFY_URL`).
- Checks `success`, expected `action`, exact hostname (`TURNSTILE_HOSTNAMES`, falling back safely to the production `FRONTEND_URL` hostname), expiry, and replay rejection.
- Never trusts client-provided pass/fail flags.
- Protected operations include registration, login, password reset, article publishing, comment submission, and sensitive admin actions.

### 2. Permanent Sliding-Window Rate Limiting
- Implemented in `backend/app/core/rate_limit.py` and backed by Upstash Redis (`backend/app/core/redis_client.py`).
- Uses an atomic Redis Lua script against sorted sets (`ZREMRANGEBYSCORE`, `ZCARD`, `ZADD`, `PEXPIRE`) for accurate sliding-window enforcement shared across all serverless instances.
- Failed login limits (`login_email`) inspect without consuming, consume only on incorrect credentials, and reset on successful sign-in (`auth_service.py`).
- **Fail-closed production behavior**: When `RATE_LIMIT_FAIL_CLOSED=true` (default) in production and Redis is unavailable, critical auth and publishing limits fail closed with HTTP `503` instead of silently falling back to per-instance process memory.
- `reset_redis()` clears stale sockets after errors with retry backoff and `health_check_interval=30`.

### 3. Account Trust & Reputation System
- Implemented in `backend/app/services/trust_service.py`.
- Computes transparent trust scores (0–100) and levels from multiple signals rather than account age alone:
  - Verified email (+20)
  - Account age: 1d+ (+5), 7d+ (+15), 30d+ (+25)
  - Clean published posts: 1+ (+8), 2+ (+15), 5+ (+25)
  - Meaningful comments: 3+ (+10), 10+ (+20)
  - Confirmed moderation violations in last 180 days (up to −60)
  - Active restriction (−30)
- Administrators can apply an explicit `trust_override` (`new`, `regular`, `trusted`), recorded in `ModerationAuditLog`.

| Trust Tier | Posts / 24h | Comments / hr | Max Links / Post |
|---|---:|---:|---:|
| `new` | 2 | 5 | 2 |
| `regular` | 5 | 20 | 8 |
| `trusted` | 8 | 30 | 16 |

Administrators are exempt from regular trust throttling while still subject to audit logging.

### 4. Link, SEO Spam & Similarity Guard
- Implemented in `backend/app/services/spam_guard.py`.
- Normalizes URLs and domains before comparing.
- Flags/scores explainable signals:
  - Risky executable/direct-IP URLs (blocked for all non-admins).
  - Excessive tracking / UTM / affiliate query parameter density.
  - Repeated posts to the same external domain by the same account.
  - Deterministic content similarity (shingled Jaccard + `SequenceMatcher`) against recent posts from the same author; short posts (`< 40` chars or `< 6` words) are excluded to avoid false positives.
  - Account trust risk and posting velocity.
- Outcomes: `allow`, `monitor`, or `review` (quarantines post via `hidden_at = utcnow()` for human moderation review). No account is permanently banned automatically by score alone.

### 5. Honeypot & Spoofing Protection
- Auth/registration forms include an off-screen honeypot field with `autoComplete="new-password"` to avoid browser autofill false positives.
- Display names reject deceptive badge/combining Unicode characters (e.g., `U+20DD` enclosing circle) in `backend/app/schemas/user.py`.

### 6. Security Event Log & Audit Trail
- `security_events`: stores severity, event type, numeric score, normalized domain, JSON reasons, hashed IP (`hash_ip()` using SHA-256 keyed with `SECRET_KEY`), and timestamps — never raw IP addresses or tokens.
- `moderation_audit_logs`: records every admin security action with moderator ID, target user/post ID, action, reason, and structured metadata.
- Admin dashboard tab: **Moderation → Security & Abuse** (`/admin/security/*`, requiring `AdminUser` + `RequireHuman`).

### 7. Object Authorization & Random Public IDs
- Random 10-character alphanumeric `public_id` values prevent sequential enumeration of public post URLs.
- Public IDs are **not** authorization: every read, update, delete, and moderation endpoint strictly checks ownership or moderator permissions (preventing IDOR).

### 8. Secrets & Token Encryption
- OAuth provider access tokens are encrypted at rest with Fernet (`backend/app/core/crypto.py`), using `TOKEN_ENCRYPTION_KEY` when set or a domain-separated HMAC-SHA256 derived key from `SECRET_KEY`.
- Tokens are never returned to the frontend or stored in `localStorage`.
- `SESSION`/auth cookies use `HttpOnly`, `Secure` (enforced in production), and `SameSite`.

## Infrastructure Security Notes
- `arabdev.site` stays **DNS-only** on Cloudflare pointing directly to Vercel CDN, avoiding double-proxy latency and preserving accurate client IPs for `TRUSTED_PROXY_HOPS=1`.
- Recommended optional edge hardening is tracked in [`DEPLOYMENT.md`](./DEPLOYMENT.md).
- Known non-secret frontend dependency vulnerabilities identified by `npm audit` (`axios`, `parse5`, `entities`) were remediated to `0 vulnerabilities`.
