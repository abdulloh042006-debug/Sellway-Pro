> Historical deployment notes. For the current archive, use the README authentication settings and acceptance report. The changes in this archive have not been deployed.

# Sellway Pro — staging and release checklist

Updated: 2026-12-08

## Repository and release state

- Repository: `abdulloh042006-debug/Sellway-Pro`
- Active branch: `feature/analytics-gemini`
- Latest deployed branch commit: `2f3cbd6` on `feature/analytics-gemini`; Google/Telegram sign-in, legacy-token cutover and pending-session data privacy hardening are included.
- Google/Telegram auth, legacy-token cutover and pending-session data privacy hardening are deployed to Render staging. GitHub workflows #317/#318 passed for auth code; documentation commit workflows #319/#320 also passed.
- PR #1 remains open and Draft. Do not merge it until the release gates below pass.
- Vercel Production remains intentionally paused. Do not unpause or promote Production before final release approval.

## Current staging deployment

- Render API: https://sellway-pro-staging-zq40.onrender.com
- Render staging service: `srv-dcais00u01pc73db1sc0`
- Current successful Render deploy: `dep-dcbvlmuq1p3s73c10kdg`, commit `2f3cbd6`; status `live`.
- `/up` responds HTTP 200. `GET /api/auth/google/nonce` responds 200; legacy `/api/auth/register` responds 404; unauthenticated `/api/workspaces` responds JSON 401; invalid Google ID-token responds 422.
- CORS preflight succeeds for the Vercel Preview origin and `http://localhost:5173` / `http://localhost:4173`.
- Local frontend is available at `http://localhost:4173/login`, using staging API and the public Google Client ID from `frontend/.env.local`.
- Vercel Preview deployment for commit `2f3cbd6` is `BLOCKED` because the Vercel project is paused. Vercel Production is also paused. Do not unpause the project before external integration tests and release gates.

## Staging database

- Neon project: `sellway-test`
- Project ID: `autumn-fire-71191744`
- Database: `sellway`, default branch `main`
- PostgreSQL 18, Singapore region.
- Render `DB_CONNECTION=pgsql`, `DB_URL` and `DB_SSLMODE=require` are stored as environment secrets. `DB_URL` uses Neon’s direct read-write host, not the PgBouncer pooler.
- All migrations succeeded on the current staging deploy, including `users.google_id`, `telegram_login_challenges` and `restrict_legacy_user_tokens`.
- Read-only Neon audit confirms all three migration entries are present. `personal_access_tokens` currently has zero rows, so there were no previously issued live tokens to downgrade.
- Former Render Free PostgreSQL remains untouched as rollback until staging passes authenticated and integration checks. It expires 2027-01-05.
- Neon Free's instant-restore history is not a substitute for independent backups.

## Implemented feature areas

- Workspace-scoped Uzum analytics, normalized finance order-items, products, stock snapshots, exports and profit analytics.
- Uzum Seller connection flow is read-only. Shop owners enter their own seller token in the authenticated UI.
- Gemini analyst is backend-only and remains disabled until billing, server key and workspace-owner consent are configured.
- Settings read authenticated profile, workspaces, subscriptions and plan catalogue. Workspace owner/admin can view team membership (read-only).
- Telegram integration already supports one-time account linking, signed webhook verification and unlinking.
- Manual direct-to-card subscription requests are workspace scoped, server-priced, pending until bank funds are confirmed, and admin approve/reject commands are audit logged and idempotent. Manual payments remain disabled.
- Finance order-items are read-only financial records, not a fulfilment/shipping queue.

## Google sign-in and Telegram OTP — deployed to staging

- Frontend uses Google Identity Services and `VITE_GOOGLE_CLIENT_ID`.
- Backend uses `GOOGLE_CLIENT_ID`, verifies Google JWT signature and audience using Google's public signing keys, requires verified email and validates a single-use server nonce.
- Existing verified-email account linking is supported; a new Google user gets a default workspace.
- Every Google login receives a restricted pending Sanctum token. The legacy-token cutover migration also downgrades all previously issued user tokens so old sessions cannot bypass OTP. Pending sessions cannot read workspace or linked Telegram profile details; full data is returned only after verification.
- Telegram six-digit code is hashed at rest, single-use, expires after five minutes, and is limited to five verification attempts.
- The Gmail API transport, Gmail-specific config and Gmail transport test have been removed. No Gmail API scope, refresh token or password-reset email is required.
- Backend migrations added: unique nullable `users.google_id`, `telegram_login_challenges`, and legacy user-token restriction.
- Auth/OTP verification on commit `1a2361c`: full PHP suite 88 tests / 417 assertions, Pint 121 files, Vite build passed, and UI smoke suite passed (29 routes, 45 interactions). `git diff --check` passed. GitHub push workflows #313/#315/#317 and PR workflows #314/#316/#318 all passed, including backend and frontend jobs. Documentation-only commit `2f3cbd6` also passed workflows #319/#320.
- Commits `00ad19e`, `f501872`, `1a2361c` and `2f3cbd6` are pushed to `feature/analytics-gemini`; GitHub workflows #313/#314, #315/#316, #317/#318 and #319/#320 all passed. The latest commit is live on Render staging.

## External configuration still required

### Google OAuth

- OAuth client audience: External; currently in Testing mode.
- Authorized JavaScript origins include the Vercel Preview origin and `http://localhost:5173`.
- `GOOGLE_CLIENT_ID` is configured in Render staging and the live API returns the expected validation response for an invalid Google credential (HTTP 422, not a missing-config error).
- `VITE_GOOGLE_CLIENT_ID` has been added to Vercel Preview and Development environment. The Preview build is currently blocked because the project is paused; no Production environment variable was changed.
- The local frontend on port 4173 has been verified to inject the same public Client ID and staging API base URL.
- Add the owner's Google account to OAuth consent screen **Test users** while in Testing mode.
- Do not create Gmail API credentials or send client secrets. The browser client ID is public.

### Existing Telegram bot

- `APP_URL=https://sellway-pro-staging-zq40.onrender.com` is set in Render.
- `TELEGRAM_WEBHOOK_SECRET` is generated and stored in Render.
- `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` are not yet present in the Render service or local `.env`; Render logs report webhook registration skipped because the bot is not configured.
- The existing bot owner must add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` directly in Render.
- Backend auth code is deployed. After adding the two bot values, run `php artisan telegram:webhook:set` in Render Shell and verify account linking, OTP delivery, invalid-code attempts, expiry, successful login and unlink behavior.
- Never paste the bot token into chat or set it as a `VITE_*` variable.

### Manual card payments

- `SELLWAY_MANUAL_PAYMENTS_ENABLED=false` is already set.
- The owner must enter the receiving card number, cardholder and bank name directly in Render secrets before enabling manual payments.
- Never collect card PIN, CVV, banking password or SMS/OTP code.
- A payment form submission never activates a tariff. Verify actual incoming funds first, then use:
  - `php artisan sellway:approve-payment <payment-request-id> --months=1`
  - `php artisan sellway:reject-payment <payment-request-id> --reason="Transfer could not be verified"`

### Uzum and Gemini

- For the read-only Uzum staging test, the shop owner enters their own API token directly into Sellway.
- Keep Gemini disabled until source/privacy/security review, server-side key/billing configuration and workspace-owner consent are complete.

## Remaining release gates

1. Owner adds the intended Google account to the OAuth consent screen's **Test users** list.
2. Owner adds the existing bot's `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` directly in Render; then register the HTTPS webhook and test link/OTP/verify/unlink with a real Telegram account.
3. Verify Google login end-to-end on `http://localhost:4173/login` (or after Vercel Preview is available), including first-time and existing-account flows.
4. Run authorized read-only Uzum test using the shop owner's token.
5. Establish independent production database backups, monitoring, restore rehearsal and rollback.
6. Finish external integration/privacy/release review. Only after all gates pass, use the owner's separate release permission to merge PR #1 and unpause/promote Vercel Production.

## Remaining demo/API work

Tasks and team invites/role changes, invoices, buyer reviews/chats, campaigns/advertising, tax reporting, competitor intelligence and advanced operational views still need additional real APIs before being marketed as live.

## Free-tier and secret safety

- Render Free web services may spin down after idle.
- Neon Free restore history is not a substitute for independent backups.
- Do not silently upgrade services or incur charges.
- Never commit `.env`, database URLs, Telegram tokens, card details, customer data or Uzum seller tokens.
