# ArabDev 2.0 — Deployment Guide

## Architecture Snapshot
- **Hosting**: Vercel (`fra1`, Node 24.x, Fluid Compute) — project `prj_ZaU2Frho0kqRhEOO7FpqLTrcsX32`
- **Database**: Neon PostgreSQL (`DATABASE_URL` pooled runtime, `DATABASE_URL_UNPOOLED` for Alembic migrations)
- **Cache / Rate Limits**: Upstash Redis (`REDIS_URL`)
- **DNS**: Cloudflare zone `arabdev.site` — **DNS-only** CNAME pointing to `ef35f35c9419f2ff.vercel-dns-017.com`

> **Do not enable Cloudflare proxy (orange cloud) on `arabdev.site`.** Keeping `arabdev.site` DNS-only preserves Vercel's CDN performance, TLS termination, and accurate client IP headers (`TRUSTED_PROXY_HOPS=1`).

## Pre-Release Checklist
1. **Run Alembic migration on a Neon branch first**, then production (see [`DATABASE_MIGRATIONS.md`](./DATABASE_MIGRATIONS.md)).
2. **Add missing OAuth environment variables** in Vercel (see [`ENVIRONMENT_VARIABLES.md`](./ENVIRONMENT_VARIABLES.md)):
   - `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - Optional: `TOKEN_ENCRYPTION_KEY`
   - Optional (recommended): `TURNSTILE_*` test/preview keys on Preview environment.
3. **Verify checks pass** before deploying:
   - Backend: `backend/.venv/bin/pytest backend/tests` and `backend/.venv/bin/ruff check backend/app backend/tests`
   - Frontend: `npm run typecheck --prefix frontend`, `npm run lint --prefix frontend`, `npm test --prefix frontend`, `npm run build --prefix frontend`
4. **Verify preview deployment** (routes `/`, `/explore`, `/projects`, `/login`, `/register`, `/posts/<public_id>`, legacy `/posts/<id>` 301 redirect, `/u/<username>`, `/settings/connected-accounts`, `/admin/reports?tab=security`).

## Recommended Edge Hardening (Manual)
These items were observed during the infrastructure audit and should be updated deliberately by the site owner:

1. **Cloudflare TLS minimum version**: Raise `min_tls_version` from `1.0` to `1.2` (affects proxied subdomains such as `mail`/`cpanel`/`ink`).
2. **DMARC policy**: After monitoring aggregate reports for legitimate SPF/DKIM alignment, gradually tighten `v=DMARC1; p=none;` to `p=quarantine;` and eventually `p=reject;`.
3. **Vercel Firewall**: Configure narrow custom rules in Vercel Firewall for abusive auth/publishing bursts (currently `configured: false`, default Vercel DDoS protection only).
4. **Turnstile on Preview**: Add Cloudflare Turnstile test keys or preview hostname allowlist so preview deployments can exercise protected forms.

## Production Deployment & Rollback
- **Git-driven deploys**: Pushing to `main` triggers an automatic Vercel production deployment.
- **Database safety**: Migration `ad20261231` is strictly additive and does **not** remove `github_identities` or alter integer primary keys.
- **Application rollback**: Promote the previous ready deployment in Vercel (`dpl_EQqne3h2bafvX1AVxwd3j15EYre1`, commit `4a8ac6a`).
- **Schema rollback** (only if required): Run `alembic -c backend/alembic.ini downgrade ad1411123` using `DATABASE_URL_UNPOOLED`.
