# ArabDev 2.0 — Database Migrations

All ArabDev 2.0 schema changes are delivered in a single strictly **additive and reversible** Alembic revision so existing production accounts, posts, comments, media, and relationships are preserved.

## Revision 1 — `ad20261231`

- **File**: [`backend/alembic/versions/20261231_arabdev_2_0.py`](../backend/alembic/versions/20261231_arabdev_2_0.py)
- **Revision ID**: `ad20261231`
- **Down revision**: `ad1411123`

## Revision 2 — `ad20261232`

- **File**: [`backend/alembic/versions/20261231_arabdev_2_1_complete.py`](../backend/alembic/versions/20261231_arabdev_2_1_complete.py)
- **Revision ID**: `ad20261232`
- **Down revision**: `ad20261231`
- **Additive changes**:
  - `profiles.pinned_post_ids` (JSON, nullable) — up to 4 pinned post/project IDs.
  - `profiles.privacy_settings` (JSON, nullable) — per-field visibility toggles.
  - `posts.contributors` & `drafts.contributors` (JSON, nullable) — up to 10 project contributor handles.
  - `moderation_appeals` table (in-app appeals linked to `users`/`posts` with status & audit resolution).

## Schema Changes

### Altered Tables
- **`posts`**:
  - `public_id` (`VARCHAR(16)`, unique index `ix_posts_public_id`) — backfilled for all existing posts using CSPRNG 10-char lowercase alphanumeric IDs (`app.utils.ids.generate_public_id`).
  - `project_status` (`VARCHAR(32)`, nullable) — `in_development` | `active` | `completed` | `archived`.
- **`drafts`**:
  - `project_status` (`VARCHAR(32)`, nullable).
- **`users`**:
  - `has_password` (`BOOLEAN`, default `true`) — tracks whether the account has a password login configured.
  - `trust_override` (`VARCHAR(16)`, nullable) — explicit admin trust tier override (`new` | `regular` | `trusted`).
- **`profiles`**:
  - `github_url`, `linkedin_url`, `twitter_url` (nullable strings)
  - `skills` (JSON list, nullable)
  - `availability` (nullable string)
  - `banner_color`, `banner_preset` (nullable strings)
  - `banner_media_id` (FK → `media.id`, `ON DELETE SET NULL`)

### New Tables
- **`user_identities`**: normalized OAuth identity links (`provider`, `provider_user_id`, `provider_username`, `provider_email`, `access_token_encrypted`, timestamps) with unique `(provider, provider_user_id)` and `(user_id, provider)`. Existing `github_identities` rows are **copied** into `user_identities` while keeping `github_identities` intact.
- **`github_profiles`**: cached public GitHub snapshot metadata and selected showcase repositories (`selected_repos` JSON).
- **`security_events`**: structured security telemetry (severity, event type, score, normalized domain, reasons JSON, keyed SHA-256 IP hash).
- **`moderation_audit_logs`**: immutable audit trail for admin security actions.

## Verification

Tested locally against an isolated SQLite database:

```bash
DATABASE_URL="sqlite:///$SCRATCH_DB" backend/.venv/bin/alembic -c backend/alembic.ini upgrade head
DATABASE_URL="sqlite:///$SCRATCH_DB" backend/.venv/bin/alembic -c backend/alembic.ini downgrade -1
DATABASE_URL="sqlite:///$SCRATCH_DB" backend/.venv/bin/alembic -c backend/alembic.ini upgrade head
```

Result: Clean upgrade from base through `ad20261231`, clean downgrade back to `ad1411123`, and clean re-upgrade to `ad20261231`.

## Safe Production Rollout (Neon)

1. Create a **Neon database branch** from `main` (production) first.
2. Run `alembic -c backend/alembic.ini upgrade head` against the **branch** unpooled connection string (`DATABASE_URL_UNPOOLED`).
3. Verify row counts (`users`, `posts`, `comments`), confirm zero `NULL` values in `posts.public_id`, and confirm `github_identities` rows copied to `user_identities`.
4. Only after verification, run `alembic upgrade head` against production using `DATABASE_URL_UNPOOLED`.
5. **Rollback**: Because `ad20261231` is strictly additive and does not drop `github_identities` or alter integer primary keys, `alembic downgrade ad1411123` restores the previous schema cleanly.
