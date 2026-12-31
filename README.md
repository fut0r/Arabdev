<p align="center">
  <img src="Screenshot 2026-10-17 193020.png" width="780" height="264" alt="ArabDev logo">
</p>

<h1 align="center">ArabDev</h1>

<p align="center">
  A social platform for Arabic-speaking developers.<br>
  Technical posts, in Arabic and English. Free and open source.
</p>

[![GitHub Actions](https://github.com/fut0r/Arabdev/actions/workflows/ci.yml/badge.svg)](https://github.com/fut0r/Arabdev/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/package-json/v/fut0r/Arabdev?filename=frontend%2Fpackage.json&label=version&color=205747)](https://patch.arabdev.site)
[![GPL v3](https://img.shields.io/badge/code-GPL_3.0_or_later-205747)](LICENSE)
[![Local checks](https://img.shields.io/badge/checks-Backend_%C2%B7_Frontend_%C2%B7_Security-205747)](docs/ARABDEV_2_0_IMPLEMENTATION.md)
[![Build targets](https://img.shields.io/badge/targets-Web_%C2%B7_Vercel_%C2%B7_Docker-526259)](README.md#deployment)
[![Website](https://img.shields.io/badge/website-arabdev.site-205747)](https://arabdev.site)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Languages](https://img.shields.io/badge/languages-Arabic_%C2%B7_English-526259)](https://arabdev.site)
[![Contributions](https://img.shields.io/badge/contributions-welcome-205747)](CONTRIBUTING.md)
[![GitHub Stars](https://img.shields.io/github/stars/fut0r/Arabdev)](https://github.com/fut0r/Arabdev/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/fut0r/Arabdev)](https://github.com/fut0r/Arabdev/issues)
[![Last Commit](https://img.shields.io/github/last-commit/fut0r/Arabdev)](https://github.com/fut0r/Arabdev/commits/main/)

<p align="center">
  <a href="https://arabdev.site">arabdev.site</a> ·
  <a href="https://wiki.arabdev.site">Wiki</a> ·
  <a href="https://privacy.arabdev.site">Privacy policy</a> ·
  <a href="https://patch.arabdev.site">Patch notes</a>
</p>

<p align="center">
  <img src="frontend/public/screenshots/dashboard.webp" width="880" alt="ArabDev feed in Arabic with local demo posts">
</p>

---

ArabDev is where developers who speak Arabic write about their work: posts with code, tables and
images, a feed of the people and topics they follow, and discussion in the comments. The interface
is Arabic first and right to left, with a complete English version, and one post can mix both
languages because every paragraph takes its own direction.

Anyone can read without an account. Data is never sold, there are no analytics of our own, and all
of it is open source, so you can check what it does.

## Features

- **Writing.** A TipTap editor with headings, lists, quotes, tables, links, code blocks, three
  fonts, six sizes and five colours that stay readable in dark mode. Drafts, a preview, an attached
  image and link, project status (`in_development`, `active`, `completed`, `archived`), contributor
  handles, and up to five tags per post. Markdown-style shortcuts such as `##` for a heading, and
  random public post URLs (`/posts/{public_id}`) with `301` redirects from legacy numeric IDs.
- **Text direction inspector.** [Check pasted text or code](https://arabdev.site/tools/bidi) for invisible
  characters and bidirectional controls. The tool works in browser memory without uploading the input.
- **Feeds.** _For you_ ranks recent posts by who you follow, the interests you picked, who you
  interact with, how much discussion a post starts and how new it is, and spreads authors out.
  _Following_ and _Latest_ are newest first. Every feed has 20 posts a page and numbered pages, never
  endless scrolling. _Trending_ ranks the week by how fast posts gather reactions.
- **People & GitHub showcase.** Profiles with custom or preset banners, bio, skills, social links,
  availability, privacy toggles, pinned posts, replies and saved posts; an optional read-only public
  GitHub showcase (up to 12 selected public repositories and GraphQL contribution calendar); follow
  lists that can be hidden; suggestions based on interests; mentions with `@username`; blocking.
- **Discovery.** PostgreSQL full-text search ranking across posts, people, projects and tags, tag
  pages, popular tags, and RSS feeds for the whole site, every tag and every profile.
- **Notifications** for likes, comments, follows, reposts and mentions, each with its own switch, and
  emails only for things that matter to your account.
- **Moderation & appeals.** Any post can be reported with a reason. Three reports from different
  verified accounts hide it until a moderator reviews it in the audited **Security & Abuse Center**
  (`/admin/reports?tab=security`). Authors can submit in-app appeals for quarantined posts, everyone
  involved is emailed, and authors never learn who reported them.
- **Accounts & OAuth.** Sign in or create an account with **email/password**, **Google (OIDC + PKCE)**,
  or **GitHub OAuth**; link or unlink providers in **Settings → Connected Accounts** (with last-method
  lockout protection and no silent email merging). Includes emailed six-digit codes or authenticator
  app 2FA (with ten one-time recovery codes), active device management, security alerts, full data
  export, and account deletion.
- **Arabic and English**, switchable at any time, with correct Arabic plural forms and a fully
  mirrored layout. Light, dark and system themes, and a reduced-motion setting.
- **Readable everywhere.** Public pages arrive with their title and text already in the HTML, so
  search engines, link previews and readers without JavaScript see the real page.
- **Documentation**: a 30-article wiki, a privacy policy (v2.1) in 29 sections and patch notes for
  every release up to 2.1.0, all in Arabic and English, in plain HTML served via GitHub Pages.

## Security and privacy

- **Passwords** are hashed with Argon2id. A local blocklist rejects common choices. The server then sends
  only the first five hexadecimal characters of a SHA-1 hash to Have I Been Pwned and compares
  the remaining characters locally. An unavailable check returns 503 so the visitor can retry.
- **Sessions & OAuth.** The access token lives only in memory for 15 minutes. The refresh token sits in an
  `httpOnly` cookie scoped to `/api/v1/auth`, is stored hashed and rotates on every use, so a
  replayed one ends the whole session. Changing the password signs every other device out. Google
  sign-in uses Authorization Code + `S256` PKCE + `nonce` + RS256 JWKS verification; GitHub OAuth uses
  `state` + PKCE and Fernet-encrypted read-only tokens (`read:user user:email`) stored only on the
  backend. Matching emails never auto-merge accounts.
- **Bots.** Cloudflare Turnstile checks sign-up, sign-in, OAuth start, password resets, account
  changes, publishing and commenting. Profile and post edits, follows, uploads, drafts, account
  exports and moderation use a separate human pass bound to the account and browser session for up to
  30 minutes. Production requires both Turnstile keys and restricts challenges to the frontend
  hostname or the exact names in `TURNSTILE_HOSTNAMES`. Protected actions fail closed.
- **Spam & trust tiers.** Permanent sliding-window Redis rate limits apply per account trust tier
  (`new`, `regular`, `trusted`), failing closed (`503`) in production if Redis is unavailable
  (`RATE_LIMIT_FAIL_CLOSED=true`). A multi-signal spam guard checks normalized URLs/domains,
  affiliate/UTM density, risky downloads or bare IPs, repeated external domains, disposable email
  inboxes, honeypot fields, and deterministic content similarity.
- **Content.** Every post is cleaned on the server with nh3 against an allow-list that mirrors the
  toolbar, and again in the browser with DOMPurify. Uploaded images and banners are checked,
  size-limited and re-encoded to WebP, which also strips location data and anything hidden in the file.
- **Database.** Every query goes through SQLAlchemy with bound parameters, and search patterns are
  escaped. Tests send SQL injection attempts to search, sign-in, profiles and feeds.
- **Limits and headers.** Sensitive actions are rate limited per network address and per account,
  with counters shared through Redis. Pages are sent with HSTS, frame and content-type protection
  and a permissions policy; API answers and images with a policy that lets them run nothing.
- **Ads.** The website uses Google AdSense only. [Placement rules](frontend/src/features/ads/placements.jsx)
  limit ad requests to selected public lists and articles. Empty slots close without a fallback.
  The current UI does not call the legacy ad API or update its impression and click counters.
  See [the AdSense deployment checklist](ADSENSE.md) and [advertising and privacy](https://privacy.arabdev.site/en/#advertising) for browser data and controls.
- **Search engines.** New and edited posts are announced to Bing, Yandex and the other IndexNow
  engines (`services/indexnow.py`); Google reads the sitemap. Only public addresses are sent, and
  never the profile of an account that asked not to be found.

Found a security problem? Please read [SECURITY.md](SECURITY.md) and report it privately.

## Tech stack

React 19 · JSX · TypeScript 7 · Vite 8 · Base UI · React Suite · React Router · TanStack Query · i18next · TipTap ·
Python 3.12 · FastAPI · Pydantic 2 · SQLAlchemy 2 · Alembic · SQLite or PostgreSQL · Redis (optional)
· pytest · ruff · oxlint · Prettier

## Getting started

Requires Python 3.12 and Node.js 22.

```bash
# Backend, on http://localhost:8000 (API docs at /api/docs)
cd backend
python -m venv .venv
.venv/Scripts/activate            # macOS and Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env              # then set SECRET_KEY
alembic upgrade head              # creates backend/arabdev.db
python -m app.cli seed --demo     # reference data, plus fictional demo accounts and posts
uvicorn app.main:app --reload --port 8000

# Frontend, on http://localhost:5173 (it passes /api and /media through to port 8000)
cd frontend
npm install
npm run dev
```

The demo accounts are fictional: `<username>@demo.arabdev.site` with the password `ArabDev2026`, for
example `layla_dev@demo.arabdev.site`. Never seed them into a real database. The dev server also
serves the documentation sites at `/wiki/`, `/privacy/` and `/patch-notes/`.

| Command                                   | What it does                                                     |
| ----------------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                             | Start the frontend development server                            |
| `npm run build`                           | Type-check, build into `frontend/dist/` and prerender the pages  |
| `npm run preview`                         | Serve the production build locally                               |
| `npm run lint`                            | Lint the frontend with oxlint                                    |
| `npm run format` / `format:check`         | Format the frontend with Prettier, or check that it is formatted |
| `pytest`                                  | Run the backend tests, each on a fresh in-memory database        |
| `ruff check .` / `ruff format .`          | Lint and format the backend                                      |
| `alembic upgrade head`                    | Apply database migrations                                        |
| `python -m app.cli seed [--demo]`         | Seed interests and optionally add demo accounts and posts        |
| `python -m app.cli make-admin <username>` | Make an account a moderator                                      |
| `python -m app.cli purge-tokens`          | Delete ended sessions and old password reset links               |
| `python -m app.cli indexnow`              | Send every page in the sitemap to the IndexNow search engines    |

Run the backend commands in `backend/` and the npm commands in `frontend/`. CI runs the tests,
both linters, both format checks, the build, `pip-audit` and `npm audit` on every pull request.

**Docker.** `cp .env.example .env`, set `SECRET_KEY`, then `docker compose up --build`. The app is on
http://localhost:8080, with nginx serving the frontend and passing the API to FastAPI.

### Configuration

Backend settings come from environment variables or `backend/.env`; `backend/.env.example` lists
all of them.

| Variable                                                   | Default                          | What it does                                                                          |
| ---------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `SECRET_KEY`                                               | development value                | Signs tokens and derives keys. Required in production; changing it signs everyone out |
| `DATABASE_URL`                                             | `backend/arabdev.db`             | SQLite path, or a PostgreSQL URL                                                      |
| `REDIS_URL`                                                | unset                            | Shared rate limits and cache                                                          |
| `FRONTEND_URL`                                             | `http://localhost:5173`          | Public address used in emails, links and the sitemap                                  |
| `CORS_ORIGINS`                                             | local addresses                  | Comma-separated browser origins                                                       |
| `TRUSTED_PROXY_HOPS`                                       | `1`                              | Proxies in front of the API that append to `X-Forwarded-For`                          |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | unset, 587                       | Production verification requires working SMTP. Delivery logs omit addresses and codes. |
| `SMTP_STARTTLS`, `SMTP_SSL`                                 | true, false                      | Production requires STARTTLS or implicit TLS. Port 465 usually uses `SMTP_SSL=true`.    |
| `MAIL_FROM`                                                | `ArabDev <noreply@arabdev.site>` | Sender of every email                                                                 |
| `EMAIL_CODES_ENABLED`                                      | on in production                 | SMTP is required for email challenges. Set `false` for local testing only.                     |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`               | unset                            | Both keys are required for protected production operations.                      |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                 | unset                            | Optional GitHub OAuth sign-in & read-only public GitHub showcase (`read:user user:email`) |
| `GITHUB_REDIRECT_URI`                                      | `<FRONTEND_URL>/auth/github/callback` | Authorized GitHub OAuth redirect URI                                             |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                 | unset                            | Optional Google OpenID Connect sign-in & linking (`openid email profile`)        |
| `GOOGLE_REDIRECT_URI`                                      | `<FRONTEND_URL>/auth/google/callback` | Authorized Google OAuth redirect URI                                             |
| `TOKEN_ENCRYPTION_KEY`                                     | derived from `SECRET_KEY`        | Dedicated Fernet key for encrypting stored OAuth provider tokens                 |
| `RATE_LIMIT_FAIL_CLOSED`                                   | `true`                           | In production, return `503` if Redis is down instead of using in-process memory  |
| `PWNED_PASSWORDS_ENABLED`                                  | `true`                           | Leaked-password checks are mandatory in production.                              |
| `INDEXNOW_ENABLED`                                         | on in production                 | Announce new, edited and deleted posts to the IndexNow engines                        |
| `ADMIN_USERNAMES`                                          | unset                            | Comma-separated moderators, besides accounts with the admin flag                      |
| `MODERATION_EMAIL`                                         | the support address              | Where new reports are emailed                                                         |
| `REPORT_AUTO_HIDE_THRESHOLD`                               | 3                                | Reports from different people before a post is hidden                                 |
| `STORAGE_BACKEND`                                          | `local`                          | `database` keeps images in the database (used on Vercel)                              |
| `CRON_SECRET`                                              | unset                            | Bearer token for the daily clean-up endpoint                                          |
| `COOKIE_SECURE`                                            | `false`                          | `true` behind HTTPS (automatic on Vercel)                                             |

### Deployment

arabdev.site runs on Vercel from this repository, and pushing to `main` deploys it. The frontend is
built to static files, and `api/index.py` serves the API as a Python function in Frankfurt, next to
the Neon PostgreSQL database and Upstash Redis. Each new instance applies pending migrations under a
database lock, and a daily job deletes expired sessions, codes and old reports.

The wiki, privacy policy and patch notes are published with GitHub Pages from their own
repositories ([Wiki](https://github.com/fut0r/Wiki),
[Privacy-policy](https://github.com/fut0r/Privacy-policy),
[Patch-notes](https://github.com/fut0r/Patch-notes)). The folders here are the source, and their
pages and assets are copied there after a change.

## Project structure

```
backend/
  app/
    api/v1/       REST routes, one module per area: auth, users, posts, drafts, media, moderation…
    api/          Served from the site root: readable pages, RSS feeds, sitemap, IndexNow key
    core/         Settings, database, security, permissions, rate limiting, errors, encryption
    services/     The rules: accounts, two-step sign-in, posts, ranking, blocks, reports, spam, email…
    repositories/ Queries that more than one service needs
    models/       SQLAlchemy models (23 tables)
    schemas/      Pydantic request and response models
    utils/        HTML cleaning, validators, pagination, text helpers
  alembic/        Migrations
  tests/          pytest
frontend/
  src/
    api/          HTTP client, endpoints, query keys
    features/     One folder per feature: auth, posts, editor, comments, settings, moderation, ads…
    pages/        One component per route, loaded on demand
    layouts/      The app frame: top bar, side columns, bottom navigation on phones
    components/   Small shared pieces
    i18n/         ar.json and en.json
    theme/        Colour, spacing, typography and reading styles
    ui/           Form controls, overlays and icon primitives
  scripts/        prerender.mjs writes the homepage, About and Contact text into the build
wiki/ privacy/ patch-notes/   The documentation sites, in Arabic and English
api/index.py      The API as a Vercel function
vercel.json       Build, routing, security headers and the daily job
```

A few rules keep it maintainable:

- Routes are thin: they parse the request, call a service and return a schema. The rules live in
  `services/`, so the API refuses anything the interface only hides.
- Every string people see is in both `ar.json` and `en.json`, with all the Arabic plural forms.
  Layout uses logical properties (`marginInlineStart`, `insetInlineEnd`), so it mirrors on its own.
- Errors carry a stable `code` that the frontend translates; a new code gets a translation in both
  languages.
- A route that changes something requires the human pass or a Turnstile check of its own, and
  anything people publish goes through `spam_guard`.
- A schema change comes with an Alembic migration that works on both SQLite and PostgreSQL, and a
  behaviour change comes with a test.
- When behaviour changes for people, the wiki, the privacy policy and the patch notes change with
  it, in both languages and with the same element ids.

## Design

The app uses Base UI primitives, the React Suite tag picker and local CSS in `frontend/src/theme`.
Tajawal, Alexandria and Anton carry the body text, headings and wordmark. Readers choose their
colour scheme, accent, font, density and widths. The feed uses three columns on wide screens and
bottom navigation on phones. Icons come from Font Awesome 4.7 and Glyphicons.
The standalone documentation sites load their own Bootstrap 3.4.1 styles, collapse plugin and jQuery
from local files. See [the ArabDev 2.0/2.1 implementation guide](docs/ARABDEV_2_0_IMPLEMENTATION.md) for verification and architecture notes.

## Credits

- Fonts: Alexandria, Tajawal and Anton, all under the SIL Open Font License 1.1, bundled in
  `frontend/public/fonts`.
- Editor: [TipTap](https://tiptap.dev) and ProseMirror. HTML cleaning:
  [nh3](https://github.com/messense/nh3) on the server and
  [DOMPurify](https://github.com/cure53/DOMPurify) in the browser.
- Passwords and keys: [argon2-cffi](https://github.com/hynek/argon2-cffi),
  [PyJWT](https://github.com/jpadilla/pyjwt),
  [cryptography](https://github.com/pyca/cryptography). QR codes for authenticator apps:
  [segno](https://github.com/heuer/segno). Images: [Pillow](https://python-pillow.org).
- Services: [Have I Been Pwned](https://haveibeenpwned.com/Passwords) for the leaked-password list,
  [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/) for the bot check and
  [IndexNow](https://www.indexnow.org) for search engines.
- The demo accounts and posts in `backend/app/demo_data.py` are fictional and exist only for local
  development.

## Contributing

Bug fixes, translations, docs and features are all welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
first, and follow the [code of conduct](CODE_OF_CONDUCT.md). For anything bigger than a small fix,
open an issue before you start.

## License

ArabDev is free software, released under the
[GNU General Public License v3.0](LICENSE) or later.

Developed by Zyad Mohamed - <https://github.com/fut0r> - <https://fut0r.arabdev.site>

Designed by Malek Ahmed - <https://github.com/GHOSTY-00>

Secured by Sobihi - <https://github.com/Masrofii>


## ArabDev 2.1.0

[Patch notes](https://patch.arabdev.site) · [Wiki](https://wiki.arabdev.site) · [Privacy policy (v2.1)](https://privacy.arabdev.site) · [Implementation guide](docs/ARABDEV_2_0_IMPLEMENTATION.md)

ArabDev 2.1.0 completes the upgrade with full-width **Sign in with Google / GitHub** on `/login` and **Create account with Google / GitHub** on `/register` (with an `or continue with email` divider and live production OAuth enabled), explicit `link` flag support for passwordless Google accounts linking GitHub, `/auth/google/callback` session-restore guarding, in-app moderation appeals, the full **Admin Security & Abuse Center** (`/admin/reports?tab=security`), pinned posts on profiles, profile privacy toggles, project contributors, PostgreSQL full-text search ranking, GitHub pinned repository selection, RTL/BiDi layout fixes, and zero `npm audit` vulnerabilities.

أكمل إصدار **ArabDev 2.1.0** الترقية بإضافة أزرار واضحة لتسجيل الدخول وإنشاء الحساب عبر **Google** و**GitHub** في صفحتي الدخول والتسجيل، وإصلاح ربط GitHub للحسابات بلا كلمة مرور وحراسة مسار عودة Google، وإتاحة الطعون داخل التطبيق، ومركز الأمان ومكافحة الإساءة، وتثبيت المنشورات، وخيارات خصوصية الملف الشخصي، والمساهمين في المشاريع، وتحسين البحث النصي في PostgreSQL.

## ArabDev 2.0.0

[Audit](docs/ARABDEV_2_0_AUDIT.md) · [Implementation](docs/ARABDEV_2_0_IMPLEMENTATION.md) · [Security](docs/SECURITY.md) · [Authentication](docs/AUTHENTICATION.md) · [GitHub Integration](docs/GITHUB_INTEGRATION.md) · [Migrations](docs/DATABASE_MIGRATIONS.md) · [Environment Variables](docs/ENVIRONMENT_VARIABLES.md) · [Deployment](docs/DEPLOYMENT.md) · [Moderation Policy](docs/MODERATION_POLICY.md) · [Competitor Research](docs/COMPETITOR_RESEARCH.md)

ArabDev 2.0.0 introduced sliding-window Redis rate limiting (fail-closed in production), multi-signal account trust tiers, link/SEO spam scoring, Google OIDC + PKCE and upgraded GitHub OAuth account linking (`user_identities`), a read-only public GitHub showcase (repos + GraphQL contribution calendar with Fernet-encrypted backend tokens), profile banners and skills, project statuses, and random public post URLs (`/posts/{public_id}`) with `301` redirects from legacy numeric IDs.

## ArabDev 1.5

[Verification report and rollback](docs/release-1.5.md) · [Feature inventory](docs/feature-inventory-1.5.md)

Review the production configuration before rollout. The production API requires valid Turnstile
credentials, access to Pwned Passwords and encrypted SMTP delivery for verification emails.
The release uses the existing database schema.

## ArabDev 1.4.1

In Bookmarks, filter by private note or read from the oldest save in any collection.

من صفحة المحفوظات يمكنك عرض المنشورات التي أضفت إليها ملاحظة خاصة، أو ترتيب أي مجموعة من الأقدم حفظًا.

The homepage, navigation and feed use a wide layout by default. Choose standard, wide or full width in Appearance.

تستخدم الرئيسية وشريط التنقّل والموجز العرض الواسع افتراضيًا. يمكنك اختيار العرض القياسي أو الواسع أو كامل الشاشة من صفحة التخصيص.

### Features introduced in 1.4

Personal appearance (colors, fonts, size, backgrounds and reading width), explicit discovery filters, developers and projects, question answers, series, followed topics, private reading collections, autosave/recovery, and accessible article tools.

تخصيص الألوان والخطوط والخلفيات، استكشاف أوضح، دليل المطورين والمشاريع، الأسئلة المحلولة والسلاسل، متابعة الوسوم، مجموعات قراءة خاصة، حفظ تلقائي واستعادة الكتابة وأدوات قراءة محسنة.

See the [patch notes](https://patch.arabdev.site) and the [community launch plan](COMMUNITY-LAUNCH.md).
