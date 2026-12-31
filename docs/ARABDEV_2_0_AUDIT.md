# ArabDev 2.0 — Repository, Infrastructure & Live Site Audit

**Date:** 2026-12-31  
**Baseline:** `main` at `4a8ac6a` (ArabDev 1.5.0)  
**Production URL:** `https://arabdev.site`

---

## 1. Existing Architecture (Verified from Source)

| Layer | Technology | Location / Configuration |
| --- | --- | --- |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.x, Alembic, Pydantic v2, Argon2id, PyJWT, cryptography (Fernet), Pillow, nh3, segno, redis-py | `backend/app/`, Vercel entrypoint `api/index.py` |
| **Database** | PostgreSQL (Neon, pooled + unpooled URLs) in prod/preview; SQLite in local dev/tests | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`; Alembic auto-migrates on cold start with Postgres advisory lock `7_274_331` (`backend/app/core/bootstrap.py`) |
| **Cache / Rate Limit** | Redis (Upstash) with process-local fallback | `REDIS_URL`, `backend/app/core/redis_client.py`, `backend/app/core/rate_limit.py`, `backend/app/core/cache.py` |
| **Frontend** | React 19, Vite 8, React Router 8, TanStack Query 5, Base UI, React Suite 6, TipTap 3, highlight.js, DOMPurify, i18next (AR/EN), Font Awesome 4.7 + Bootstrap 3 Glyphicons | `frontend/src/`, static build to `frontend/dist` with `scripts/prerender.mjs` |
| **Hosting & CDN** | Vercel (`prj_ZaU2Frho0kqRhEOO7FpqLTrcsX32`, region `fra1`, Node 24.x, Fluid Compute) | `arabdev.site` CNAME → `ef35f35c9419f2ff.vercel-dns-017.com` (**DNS-only**, direct to Vercel) |
| **DNS & Email** | Cloudflare (Free plan) DNS + Email Routing (`route1/2/3.mx.cloudflare.net`), SMTP via env vars | Zone `96d55a76dc94ef4e9c6636d288f6664b`; SPF includes Cloudflare + Google; DMARC `p=none` |
| **Media Storage** | `database` backend on Vercel (`media.data` bytea), `local` in dev, optional `s3` | `backend/app/services/storage.py`, `backend/app/services/media_service.py` (Pillow re-encodes all uploads to WebP, strips EXIF/metadata) |
| **Bot Protection** | Cloudflare Turnstile (production only) + signed 30-min human pass (`X-ArabDev-Human`) + honeypot (`homepage`) + disposable email blocklist | `turnstile_service.py`, `human_check.py`, `spam_guard.py` |
| **Auth** | Email/password (Argon2id), email 6-digit codes, TOTP 2FA + recovery codes, refresh-token cookie rotation with reuse detection, HIBP breach check, partial GitHub OAuth | `auth_service.py`, `two_factor_service.py`, `github_service.py` (not configured in Vercel env) |

### Environment Variables Present on Vercel (Names Only)
- **Production & Preview:** `CRON_SECRET`, `DATABASE_*` (Neon Postgres), `REDIS_URL`, `SECRET_KEY`.
- **Production only:** `ADMIN_USERNAMES`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PASSWORD`, `SMTP_PORT`, `SMTP_STARTTLS`, `SMTP_USERNAME`, `TURNSTILE_HOSTNAMES`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_SITE_KEY`.
- **Missing (required for OAuth / GitHub integration):** `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, optional `TOKEN_ENCRYPTION_KEY`.
- **Not configured:** Vercel custom Firewall (`configured: false`, default firewall only).

---

## 2. Already Implemented Features

- Rich-text publishing (`article`, `question`, `project`, `note`), drafts with optimistic locking (`revision`), series, bookmark collections & private notes, tags, tag follows, accepted answers, featured posts.
- Server-side SSR shell injection for crawlers (`pages.py` / `page_service.py`), dynamic `sitemap.xml`, RSS feeds (`/rss.xml`, `/u/:username/rss.xml`, `/tags/:slug/rss.xml`), IndexNow integration.
- Security foundations: Argon2id, HttpOnly/Secure/SameSite refresh cookies, CSRF custom header (`X-ArabDev-Client`), refresh-token family rotation + reuse detection, TOTP 2FA with Fernet-encrypted secrets and hashed recovery codes, HIBP k-anonymity password check, `nh3` HTML sanitizer, Pillow WebP re-encoding, Turnstile server-side validation, report auto-hide threshold (3 trusted accounts).
- Arabic-first RTL/LTR interface, Font Awesome 4.7 + Bootstrap 3 Glyphicons (`Icon.jsx`), custom SVG illustrations, appearance customization (`/appearance`), BiDi Unicode inspector (`/tools/bidi`).

---

## 3. Security Findings

| Severity | Finding | Location | Remediation |
| --- | --- | --- | --- |
| **CRITICAL** | Rate limiter silently falls back to per-instance in-memory counters in production if Redis is down/errors; serverless horizontal scaling bypasses limits completely. | `backend/app/core/rate_limit.py:94-102` | Use atomic Redis sliding-window Lua script; add circuit-breaker + `_client = None` reset on error in `redis_client.py`; fail-closed (503) or stricter degraded guard for high-risk auth/publish endpoints in production when Redis is down; log structured security events. |
| **CRITICAL** | No permanent per-user rate limits after an account's first 24 hours; fixed-window limiter allows 2× burst at window boundaries. | `backend/app/services/spam_guard.py:34-37`, `rate_limit.py:29-58` | Enforce sliding-window limits permanently: posts 2/24h (new) / 5/24h (established) / 8/24h (trusted); comments 5/h (new) / 20/h (established) / 30/h (trusted). Keep strict IP limits and `Retry-After` headers. |
| **CRITICAL** | `update_post` bypasses spam scoring, duplicate detection, and established-account link analysis — attackers can publish a clean post and immediately edit it to inject promotional/affiliate/malware links. | `backend/app/services/post_service.py:224-247` | Run link/SEO spam scoring and risky-link checks on both `create_post` and `update_post` (and comments). |
| **HIGH** | No explainable link/SEO spam detection, domain repetition tracking, UTM/affiliate detection, or near-duplicate content similarity checks. Exact `Post.content_text == text` is trivially bypassed by adding 1 character. | `backend/app/services/spam_guard.py:103-140` | Add deterministic `spam_score` engine: normalized URLs/domains, risky downloads/IPs for all non-admins, repeated external domains across posts, affiliate/UTM density, near-duplicate title/text similarity (difflib/Jaccard token shingles), posting velocity, and account risk. Quarantine high-score posts (`hidden_at = now`) for human review and record `SecurityEvent` rows. |
| **HIGH** | `auth_service.authenticate()` increments `login_email` rate limit even on **successful** logins, letting legitimate users lock themselves out by signing in 9 times in 15 min. | `backend/app/services/auth_service.py:129` | Check limit before authenticating, increment **only** on failure, and clear/decrement failure counter on success. |
| **HIGH** | No account trust/reputation model (`new` / `regular` / `trusted`), no moderation audit log, and no Admin Security & Abuse Center for inspecting flagged accounts, repeated domains, or security events. | `backend/app/models/user.py`, `backend/app/api/v1/moderation.py`, `ModerationPage.jsx` | Compute transparent trust tier from age, verified email, accepted/clean posts, participation, and confirmed violations. Add `SecurityEvent` & `ModerationAuditLog` tables and `/admin/security/*` API + UI tab. |
| **HIGH** | No Google Sign-In; existing GitHub OAuth lacks generalized `user_identities` table, lacks unlink protection (last auth method), doesn't persist public profile/repo/contribution data, and `GitHubButton` is missing on `RegisterPage`. | `backend/app/models/community.py`, `github_service.py`, `RegisterPage.jsx` | Add `user_identities` table (unique `(provider, provider_user_id)`), keep `github_identities` backward-compatible via migration backfill, implement Google OIDC (state + PKCE + nonce + verified ID token signature/iss/aud/exp), add `Settings → Connected Accounts`, prevent unlinking last login method, store encrypted GitHub token for public profile/repo/contribution sync cached in Redis. |
| **HIGH** | Sequential numeric post IDs in public URLs (`/posts/60`) expose post volume and encourage scraping. | `backend/app/models/post.py`, `pages.py`, `seo.py`, `feeds.py`, `vercel.json` | Add cryptographically random `public_id` (unique, URL-safe, 10 chars), backfill all existing rows, return in API schemas, update canonical/sitemap/RSS/IndexNow/frontend links, and issue **301 permanent redirects** from `/posts/<numeric_id>` → `/posts/<public_id>` while preserving internal integer PKs and full authorization/IDOR checks. |
| **MEDIUM** | Redis client never invalidates `_client` on runtime failure after initial connect. | `backend/app/core/redis_client.py:27-50` | Add `reset_redis()` called on connection/timeout errors with backoff. |
| **MEDIUM** | `turnstile_service._valid_host()` calls `urlparse(settings.frontend_url).hostname` without null-safety. Also `TURNSTILE_*` env vars are absent on Vercel `preview`. | `backend/app/services/turnstile_service.py:98` | Null-safe `(urlparse(...).hostname or "").lower()`. Document preview Turnstile setup. |
| **MEDIUM** | Cloudflare zone `min_tls_version` is `1.0` (affects proxied subdomains such as `mail`/`cpanel`/`ink`), DMARC policy is `p=none`, and Vercel has no custom Firewall rules. | Cloudflare & Vercel settings | Document recommendations (bump TLS to `1.2`, evaluate DMARC `p=quarantine`, add narrow Vercel Firewall rate limits for `/api/v1/auth/*` and `/api/v1/posts`). Do not modify DNS/proxy blindly. |
| **MEDIUM** | `DisplayName` allows deceptive Unicode badge characters (observed live: `@thasayed` using `✓⃝` U+20DD). | `backend/app/schemas/user.py:16`, live site | Reject combining enclosing badge symbols / deceptive checkmark glyphs on new/updated display names without mutating existing user records automatically. |
| **MEDIUM** | CSP Report-Only in `vercel.json` misses Google AdSense frames (`ep2.adtrafficquality.google`, `www.google.com`) and Google Sign-In (`accounts.google.com`). | `vercel.json:23` | Add those exact origins cleanly to `Content-Security-Policy-Report-Only`. |
| **LOW** | `github_service.py` sends outdated `User-Agent: ArabDev/1.4`; `main.py` reports API version `1.5.0`. | `github_service.py:67`, `main.py:103` | Bump to `ArabDev/2.0` / `2.0.0`. |
| **LOW** | Register form honeypot field label `"Homepage"` with `name="homepage"` risks rare autofill collision. | `RegisterPage.jsx:116-119`, `schemas/auth.py` | Keep `homepage` accepted server-side for backward compatibility and also add `company_fax` / `autoComplete="new-password"` non-autofill protection with clear `aria-hidden` + `tabIndex={-1}`. |

---

## 4. Database Findings

- Existing 7 Alembic migrations (`20260919` → `ad1411123`) are clean and linear.
- All new schema changes MUST be additive and reversible so production PostgreSQL data is never dropped or corrupted:
  1. `posts.public_id` (String(16), unique, indexed, backfilled for all existing posts).
  2. `users.has_password` (Boolean, default True — accurately tracks OAuth-only users created via Google/GitHub).
  3. `users.trust_override` (String(16), nullable — optional admin trust override).
  4. `profiles` extensions: `banner_color`, `banner_preset`, `banner_media_id` (FK `media.id` SET NULL), `github_url`, `linkedin_url`, `twitter_url`, `skills` (JSON list of normalized slugs), `availability` (`open_to_work`, `freelance`, `open_source`, `mentoring`, `busy`, or null).
  5. `posts.project_status` (`in_development`, `active`, `completed`, `archived`, nullable — for project showcase).
  6. `user_identities` table (`id`, `user_id`, `provider`, `provider_user_id`, `provider_username`, `provider_email`, `access_token_enc`, `scopes`, `created_at`, `updated_at`, `last_verified_at`), unique `(provider, provider_user_id)`, unique `(user_id, provider)`. Backfilled from existing `github_identities` (which stays intact for rollback safety).
  7. `github_profiles` table (`user_id` PK/FK, `github_username`, `avatar_url`, `bio`, `profile_url`, `pinned_repos` JSON, `selected_repos` JSON, `show_on_profile` bool, `synced_at`).
  8. `security_events` table (`id`, `user_id` nullable, `post_id` nullable, `event_type`, `severity`, `score`, `domain`, `reasons` JSON, `ip_hash`, `created_at`).
  9. `moderation_audit_logs` table (`id`, `moderator_id` nullable, `target_user_id` nullable, `target_post_id` nullable, `action`, `reason`, `metadata_json` JSON, `created_at`).

---

## 5. Live Production Site & UI Findings (`https://arabdev.site`, 2026-12-31)

- **Overall:** Arabic-first RTL layout works well across desktop (`1280×712`) and mobile (`375×812`) with zero horizontal overflow. Homepage, Explore, Developers, Search, About, Contact, BiDi tool, and `/posts/46` render cleanly. Font Awesome 4.7 + Bootstrap 3 Glyphicons are intact.
- **Spam/promo content observed live:** `@rbkanewsai` (`/posts/48`), `@whats360` (`/posts/58`), `@alinkgram` (`/posts/38`), `@humanpen` (`/posts/32`), `@ahmedabdelhamedcom` (`/posts/27`). Note: we will NOT delete any production posts automatically; these inform our scoring heuristics and moderation queue.
- **Bug — Empty `/projects` page:** Shows `"لا توجد نتائج بهذه الخيارات"` even with no filters because existing project posts were published as `kind="article"`.
- **Bug — Sidebar truncation:** Inner vertical scrollbar on `.shell-context` narrows `UserCard` and truncates `"Zyad Mohamed"` to `"...ad Mohamed"`.
- **Bug — Duplicate `contentinfo` landmarks:** Both `RightSidebar` mini-footer and global `SiteFooter` render `<footer>`.
- **Bug — BiDi glitches in Article TOC:** In `/posts/46`, headings mixing Arabic and English (`6. VS Code والمحررات...`, `7. Claude Code`) flip visually inside the `<ol>` TOC.
- **Bug — Raw Markdown pasted into TipTap (`/posts/60`):** Renders literal hashes and fences with broken BiDi; an editor hint will help authors paste code properly.
- **Bug — Duplicate checkbox a11y node on `/login`:** Base UI checkbox + label emits duplicate accessible checkbox nodes.
- **Console errors (Report-Only):** Two CSP `frame-src` violations for Google AdSense frames (`ep2.adtrafficquality.google`, `www.google.com`).
- **Missing UI features:** Connected Accounts settings page, Google Sign-In button, GitHub button on Register page, Profile banner & social/skills/availability customization, GitHub repos & contribution calendar on profiles, Admin Security & Abuse Center tab, Project status selector/badge.

---

## 6. Implementation Priorities

1. **P0 (Security & Auth):** Redis circuit-breaker + sliding-window rate limits + permanent post/comment limits + failed-login-only throttling + explainable link/SEO/similarity spam scoring + post-edit spam checks + Google OIDC & generalized `user_identities` + GitHub OAuth upgrade + Connected Accounts settings + unlink guard.
2. **P1 (Product & UX):** Random `public_id` post URLs + 301 redirects (API, SSR, sitemap, RSS, IndexNow, frontend) + GitHub public profile sync, repo showcase & GraphQL contribution calendar (Redis-cached) + Profile customization (banner color/preset/upload, social links, normalized skills, availability) + Project showcase status + Admin Security & Abuse Center (flagged accounts, suspicious posts, repeated domains, security events, audit log) + live-site UI/BiDi/a11y/CSP fixes.
3. **P2 (Documented for future releases):** Saved reading history, weekly digest expansion, developer badges, mentorship matching, collaboration boards, community events.
