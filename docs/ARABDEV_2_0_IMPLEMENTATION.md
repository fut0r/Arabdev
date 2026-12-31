# ArabDev 2.0 — Implementation Summary

This document summarizes the engineering, security, authentication, database, and UI upgrades delivered in ArabDev 2.0 on top of the existing production platform (`arabdev.site`, FastAPI + SQLAlchemy + PostgreSQL/Neon + Upstash Redis + React/Vite on Vercel).

All existing internal integer primary keys, user accounts, posts, comments, relationships, brand identity, Font Awesome 4.7 icons, Bootstrap 3 Glyphicons, and SVG assets are preserved.

## Completed Upgrades

### 1. Anti-Abuse & Security Architecture
- **Sliding-window Redis rate limiting** ([`backend/app/core/rate_limit.py`](../backend/app/core/rate_limit.py)): replaced fixed-window counters with an atomic Redis Lua sorted-set sliding-window script, added `check_identifier()` / `reset_identifier()`, and introduced `RATE_LIMIT_FAIL_CLOSED` (default `true`) so production auth/publish limits return `503` instead of silently falling back to process-local memory on Redis outages.
- **Redis reconnect handling** ([`backend/app/core/redis_client.py`](../backend/app/core/redis_client.py)): added `reset_redis()` and `health_check_interval=30`.
- **Login rate-limit correctness** ([`backend/app/services/auth_service.py`](../backend/app/services/auth_service.py)): failed-login counters consume only on failed password attempts and reset on successful authentication.
- **Account trust & reputation** ([`backend/app/services/trust_service.py`](../backend/app/services/trust_service.py)): multi-signal trust tiers (`new`, `regular`, `trusted`) with transparent reasons, admin overrides, and permanent per-tier rate limits.
- **Link, SEO spam & similarity guard** ([`backend/app/services/spam_guard.py`](../backend/app/services/spam_guard.py)): normalized URLs/domains, risky executable/IP blocking, UTM/affiliate tracking density scoring, repeated external domain detection, and deterministic shingled Jaccard + `SequenceMatcher` similarity (skipping short strings `<40` chars / `<6` words to prevent false positives).
- **Security events & moderation audit trail** ([`backend/app/models/security.py`](../backend/app/models/security.py), [`backend/app/services/security_events.py`](../backend/app/services/security_events.py)): hashed-IP `SecurityEvent` timeline and `ModerationAuditLog` records.
- **Admin Security & Abuse Center** ([`backend/app/services/security_admin_service.py`](../backend/app/services/security_admin_service.py), [`frontend/src/features/moderation/SecurityCenter.jsx`](../frontend/src/features/moderation/SecurityCenter.jsx)): surfaced under **Moderation → Security & Abuse** with 7-day event summaries, repeated external domains, suspicious/quarantined posts, flagged accounts, audit log, and confirmed admin actions (`mark_legitimate`, `restrict`, `temp_suspend`, `restore`, post `remove`/`restore`).
- **Deceptive badge character rejection** ([`backend/app/schemas/user.py`](../backend/app/schemas/user.py)): rejects spoofing Unicode characters such as `U+20DD` (⃝) in display names.
- **Turnstile hardening** ([`backend/app/services/turnstile_service.py`](../backend/app/services/turnstile_service.py)): null-safe hostname fallback in production and server-side action/hostname/replay checks.
- **CSP-Report-Only & headers** ([`vercel.json`](../vercel.json)): allowed Google OAuth/ad-quality endpoints in report-only CSP, added `X-Robots-Tag: noindex` for `/auth/google/callback` and `/posts/:id/edit`, and added alphanumeric rewrite `/posts/:id([a-zA-Z0-9_-]+)`.

### 2. Multi-Provider Authentication (Google & GitHub)
- **Normalized identity table** ([`backend/app/models/identity.py`](../backend/app/models/identity.py)): `user_identities` with unique `(provider, provider_user_id)` and `(user_id, provider)` constraints; existing `github_identities` rows are copied during migration and retained for backward compatibility.
- **Google Sign-In (OIDC + PKCE + nonce)** ([`backend/app/services/google_service.py`](../backend/app/services/google_service.py), [`backend/app/api/v1/google.py`](../backend/app/api/v1/google.py)): Auth Code flow with `S256` PKCE, CSRF `state`, `nonce`, RS256 JWKS ID token verification via `pyjwt`/`cryptography`, and no automatic email-based account merging.
- **GitHub Sign-In upgrade** ([`backend/app/services/github_service.py`](../backend/app/services/github_service.py), [`backend/app/api/v1/github.py`](../backend/app/api/v1/github.py)): writes to `user_identities`, encrypts provider tokens at rest via Fernet (`TOKEN_ENCRYPTION_KEY` or domain-separated HMAC-SHA256 fallback from `SECRET_KEY`), supports passwordless OAuth-only account linking, and sets `has_password=False` on OAuth-only signups.
- **Connected Accounts settings** ([`backend/app/services/identity_service.py`](../backend/app/services/identity_service.py), [`frontend/src/features/settings/ConnectedAccountsSection.jsx`](../frontend/src/features/settings/ConnectedAccountsSection.jsx)): view status, connect/reconnect, sync GitHub, and safely disconnect providers (blocks disconnecting the last remaining auth method with HTTP `409`).
- **Frontend OAuth UX**: `GoogleButton`, `GoogleCallbackPage`, updated `GitHubButton` / `GitHubCallbackPage`, `LoginPage`, and `RegisterPage`.

### 3. GitHub Public Developer Showcase
- **Service & caching** ([`backend/app/services/github_profile_service.py`](../backend/app/services/github_profile_service.py)): read-only public profile (`read:user`), public repositories (1h Redis cache), and GraphQL `contributionsCollection.contributionCalendar` (6h Redis cache), with graceful fallback when GitHub is unavailable.
- **User selection**: members choose up to 12 public repositories to display via `PATCH /api/v1/users/me/github/preferences`.
- **UI**: [`frontend/src/features/profile/GitHubShowcase.jsx`](../frontend/src/features/profile/GitHubShowcase.jsx) integrated into `ProfilePage`.

### 4. Profile Customization & Project Status
- **Banners**: optional solid color, CSS presets, or uploaded banner image (`POST/DELETE /api/v1/users/me/banner` with existing media validation pipeline), rendered by [`frontend/src/features/profile/ProfileBanner.jsx`](../frontend/src/features/profile/ProfileBanner.jsx).
- **Extended fields**: `github_url`, `linkedin_url`, `twitter_url`, normalized `skills` (`GET /api/v1/users/skills`), `availability`, and `trust_level`.
- **Project status**: `in_development`, `active`, `completed`, `archived` on `Post` and `Draft`, selectable in `ContentOptions.jsx` and displayed on `PostCard.jsx`.

### 5. Random Public Post Identifiers
- **Generator** ([`backend/app/utils/ids.py`](../backend/app/utils/ids.py)): CSPRNG 10-character lowercase alphanumeric `public_id` (guaranteed never purely numeric).
- **Compatibility**: internal integer primary keys remain unchanged; `/posts/{id}` accepts both legacy numeric IDs and `public_id`. HTML page requests to legacy numeric IDs return **301 Moved Permanently** to `/posts/{public_id}` when the post is visible.
- **SEO & links**: canonical tags, `sitemap.xml`, `rss.xml`, IndexNow, notifications, `PostCard`, `PostActions`, `PostPage`, `EditorPage`, `Comments`, `CaseCard`, and `SecurityCenter` emit public URLs.

### 6. UI Polish & Bug Fixes
- Fixed sidebar truncation of long names (`Zyad Mohamed`) in `frontend/src/layouts/shell.css`.
- Removed duplicate `contentinfo` landmark in `frontend/src/layouts/RightSidebar.jsx`.
- Fixed BiDi ordering in article Table of Contents (`frontend/src/features/posts/ArticleReader.jsx`).
- Added a subtle rich-text hint in `PostEditor.jsx` when raw Markdown syntax is pasted.
- Added an actionable empty state on `/projects` (`ExplorePage.jsx`).
- Hardened registration honeypot with `autoComplete="new-password"`.
- Fixed `ConfirmDialog` prop names (`pending` / `onClose`) in `ConnectedAccountsSection.jsx` and `SecurityCenter.jsx`.
- Resolved `npm audit` vulnerabilities in frontend (`axios`, `parse5`, `entities` → 0 vulnerabilities).

### 7. ArabDev 2.1 & OAuth UX Completion
- **Moderation appeals**: in-app appeal submission for quarantined posts and moderator appeal review queue inside the Admin Security & Abuse Center (`/admin/reports?tab=security`).
- **Pinned posts & profile privacy**: pin favorite posts to profiles, toggle visibility for location/social links/GitHub showcase, and select pinned GitHub repositories.
- **Project contributors & PG full-text search**: contributor handles on project posts and PostgreSQL full-text search ranking boost (with SQLite fallback in tests).
- **OAuth sign-in/sign-up UX (`20709df`)**: reusable `OAuthButtons` component with clear page-specific Arabic/English labels (`Sign in with Google/GitHub` on `/login`, `Create account with Google/GitHub` on `/register`), `44px` buttons, `or continue with email` divider, removal of phantom invisible-Turnstile spacing, explicit `link` flag on `authApi.githubStart` for passwordless Google accounts, and `/auth/google/callback` session-restore guard.
- **Bug fixes**: fixed `posts_repo.visible()` query in `backend/app/api/v1/users.py`, RTL honeypot horizontal overflow, RTL article TOC alignment, and LTR author/score captions in `SecurityCenter`.
- **Production OAuth live**: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `TOKEN_ENCRYPTION_KEY` configured in Vercel (`github_enabled: true`, `google_enabled: true`).


## Verification Scope
See the companion docs for exact setup, policy, migration, and deployment instructions:
- [`ARABDEV_2_0_AUDIT.md`](./ARABDEV_2_0_AUDIT.md)
- [`SECURITY.md`](./SECURITY.md)
- [`AUTHENTICATION.md`](./AUTHENTICATION.md)
- [`GITHUB_INTEGRATION.md`](./GITHUB_INTEGRATION.md)
- [`DATABASE_MIGRATIONS.md`](./DATABASE_MIGRATIONS.md)
- [`ENVIRONMENT_VARIABLES.md`](./ENVIRONMENT_VARIABLES.md)
- [`DEPLOYMENT.md`](./DEPLOYMENT.md)
- [`MODERATION_POLICY.md`](./MODERATION_POLICY.md)
