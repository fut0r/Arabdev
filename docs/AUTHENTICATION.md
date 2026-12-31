# ArabDev 2.0 — Authentication & Account Linking

ArabDev 2.0 supports three authentication methods while preserving existing email/password accounts and sessions:

1. **Email & Password** (with optional 6-digit email verification codes in production).
2. **GitHub OAuth 2.0** (Authorization Code + CSRF `state`).
3. **Google Sign-In (OpenID Connect)** (Authorization Code + `S256` PKCE + CSRF `state` + `nonce` + RS256 JWKS verification).

## Data Model: `user_identities`

Defined in `backend/app/models/identity.py`:

- `id` (integer PK)
- `user_id` (FK → `users.id`, `ON DELETE CASCADE`)
- `provider` (`"github"` or `"google"`)
- `provider_user_id` (immutable provider ID: GitHub numeric user ID or Google `sub`)
- `provider_username` (mutable display handle)
- `provider_email` (informational only — never used as the immutable key)
- `access_token_encrypted` (Fernet-encrypted when stored, never returned to clients)
- `created_at`, `updated_at`, `last_verified_at`

Constraints:
- `UNIQUE (provider, provider_user_id)`
- `UNIQUE (user_id, provider)`

`users.has_password` distinguishes password-backed accounts (`true`) from OAuth-only accounts (`false`).

## Account Linking Security Rules

- **No silent email-based merging**: If an OAuth sign-in returns an email matching an existing ArabDev account with no linked identity for that provider, ArabDev does **not** automatically merge the accounts. The user must sign in to their existing account and explicitly link the provider from **Settings → Connected Accounts**.
- **Last-method lockout protection** (`backend/app/services/identity_service.py`): Disconnecting a provider is blocked with HTTP `409` (`last_auth_method`) if `user.has_password` is `false` and the provider is the user's sole linked identity.
- **Passwordless linking**: OAuth-only users (`has_password=false`) can link a second provider while authenticated without being asked for a non-existent password.

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/auth/config` | Public flags (`turnstile_site_key`, `email_codes`, `github_enabled`, `google_enabled`, `weekly_digest_enabled`) |
| `POST` | `/api/v1/auth/github/start` | Begins GitHub OAuth flow and sets short-lived state cookie |
| `POST` | `/api/v1/auth/github/complete` | Validates state, exchanges code server-side, verifies identity, creates session or links account |
| `POST` | `/api/v1/auth/google/start` | Begins Google OIDC + PKCE flow and sets short-lived state/verifier/nonce cookie |
| `POST` | `/api/v1/auth/google/complete` | Validates state, exchanges code with PKCE verifier, verifies ID token via Google JWKS (`iss`, `aud`, `exp`, `nonce`), creates session or links account |
| `GET` | `/api/v1/users/me/identities` | Lists connected OAuth providers for the current user |
| `DELETE` | `/api/v1/users/me/identities/{provider}` | Disconnects a provider (guards last remaining auth method) |

Both `complete` endpoints clear the transient OAuth cookie inside a `finally` block so stale state cookies cannot linger.

## Provider Setup

### Google Cloud Console
1. Create an **OAuth 2.0 Client ID** (Web application).
2. Add authorized redirect URI:
   - Production: `https://arabdev.site/auth/google/callback`
   - Local dev: `http://localhost:5173/auth/google/callback`
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and (optionally) `GOOGLE_REDIRECT_URI` in Vercel / local `.env`.

### GitHub OAuth App
1. Create a **GitHub OAuth App**.
2. Set Authorization callback URLs (Redirect URIs):
   - Production: `https://arabdev.site/auth/github/callback`
   - Local dev: `http://localhost:5173/auth/github/callback`
3. Uncheck **Expire user access tokens** (ArabDev stores only the Fernet-encrypted `access_token` without `refresh_token` rotation).
4. Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and (optionally) `GITHUB_REDIRECT_URI` and `TOKEN_ENCRYPTION_KEY` in Vercel / local `.env`.

### Sign-In / Sign-Up UX (`OAuthButtons`)
- **`/login`** renders full-width `Sign in with Google` and `Sign in with GitHub` buttons (`تسجيل الدخول باستخدام Google / GitHub`) above an `or continue with email` (`أو عبر البريد الإلكتروني`) divider.
- **`/register`** renders full-width `Create account with Google` and `Create account with GitHub` buttons (`إنشاء حساب باستخدام Google / GitHub`) above the divider.
- `authApi.githubStart` accepts an explicit `link` boolean so passwordless Google-only users can safely link GitHub from **Settings → Connected Accounts**.
- `frontend/src/router/guards.jsx` pauses session restoration on both `/auth/github/callback` and `/auth/google/callback` so OAuth completion never races token refresh.

> When a provider's env vars are missing, `/auth/config` reports `*_enabled: false`, and the UI cleanly hides the OAuth section/divider on auth pages and shows "Not configured" in Connected Accounts. On production `arabdev.site`, both `github_enabled` and `google_enabled` are active.
