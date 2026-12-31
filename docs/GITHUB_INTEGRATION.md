# ArabDev 2.0 — GitHub Developer Integration

GitHub developer showcase integration is decoupled from GitHub sign-in: users can register with email, connect GitHub later, display public developer activity on their profile, and disconnect GitHub at any time without losing their ArabDev account.

## Permissions & Privacy

- Requests **read-only public profile and email scopes** (`read:user user:email`).
- Does **not** request private repository access (`repo`) or any write scopes.
- Access tokens are encrypted at rest on the backend using Fernet (`backend/app/core/crypto.py`) and are never exposed to the browser or stored in `localStorage`. In the GitHub OAuth App settings, keep **Expire user access tokens** unchecked because ArabDev does not rotate GitHub `refresh_token` values.
- Disconnecting GitHub removes the `user_identities` link and clears the encrypted token.

## Data Model & Caching

- Snapshot table: `github_profiles` (`backend/app/models/identity.py`) stores public metadata (`username`, `avatar_url`, `bio`, `profile_url`, `public_repos`, `followers`, `selected_repos` JSON list, `synced_at`).
- Service: `backend/app/services/github_profile_service.py`.
- Redis cache lifetimes (via `app.core.cache`):
  - Public profile metadata: **1 hour** (`_PROFILE_TTL = 3600`)
  - Public repositories: **1 hour** (`_REPOS_TTL = 3600`)
  - Contribution calendar (GraphQL `contributionsCollection.contributionCalendar`): **6 hours** (`_CONTRIB_TTL = 21600`)
- Profile rendering never depends solely on a live GitHub API request. If GitHub is unreachable or rate-limited, the API degrades gracefully with `available: false` and preserves cached/stored snapshot metadata.

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/users/{username}/github` | Public GitHub showcase data (profile, selected repos, contribution calendar) |
| `POST` | `/api/v1/users/me/github/sync` | Refreshes public profile snapshot and invalidates Redis cache |
| `PATCH` | `/api/v1/users/me/github/preferences` | Saves up to 12 selected public repository names for showcase |

## Contribution Calendar

- Uses GitHub's official GraphQL API (`https://api.github.com/graphql`) querying `user(login: $login).contributionsCollection(from: $from, to: $to).contributionCalendar`.
- Requires an encrypted user token for GraphQL authorization; falls back gracefully when absent or expired.
- No HTML scraping and no fabricated contribution counts.

## Frontend Component

- [`frontend/src/features/profile/GitHubShowcase.jsx`](../frontend/src/features/profile/GitHubShowcase.jsx) renders:
  - Public GitHub header (avatar, username, bio, stats, link)
  - Contribution heatmap calendar (genuine counts and intensity levels)
  - Selected public repository cards (name, description, language, stars, forks, link)
  - Owner repository picker dialog (up to 12 repos) and manual sync button
