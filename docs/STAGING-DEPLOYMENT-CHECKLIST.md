# Sellway Pro — staging and release checklist

Updated: 2026-12-08

## Repository and release state

- Repository: `abdulloh042006-debug/Sellway-Pro`
- Active branch: `feature/analytics-gemini`
- Google/Telegram authentication and legacy-token cutover are on `feature/analytics-gemini`; latest pending-session privacy restriction is in local final verification.
- Google/Telegram auth code and legacy-token cutover are pushed to `feature/analytics-gemini`; the final pending-session data-visibility hardening is ready for a follow-up commit/CI. No new auth code has been deployed to Render staging.
- PR #1 remains open and Draft. Do not merge it until the release gates below pass.
- Vercel Production remains intentionally paused. Do not unpause or promote Production before final release approval.

## Current staging deployment

- Render API: https://sellway-pro-staging-zq40.onrender.com
- Render staging service: `srv-dcais00u01pc73db1sc0`
- Current successful Render deploy: `dep-dcbrul8m7kps73d91iig`, commit `12020ed`; status `live`.
- `/up` responds HTTP 200.
- Vercel feature preview: https://sellway-pro-dashboard-git-feature-anal-e76fba-cerifynowapp-1972.vercel.app/
- Vercel Production project is paused; the auth changes must be tested in Preview only.

## Staging database

- Neon project: `sellway-test`
- Project ID: `autumn-fire-71191744`
- Database: `sellway`, default branch `main`
- PostgreSQL 18, Singapore region.
- Render `DB_CONNECTION=pgsql`, `DB_URL` and `DB_SSLMODE=require` are stored as environment secrets. `DB_URL` uses Neon’s direct read-write host, not the PgBouncer pooler.
- All migrations included in the current deployed build succeeded. New Google/Telegram migrations are pending the next staging deployment.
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

## Google sign-in and Telegram OTP — local implementation

- Frontend uses Google Identity Services and `VITE_GOOGLE_CLIENT_ID`.
- Backend uses `GOOGLE_CLIENT_ID`, verifies Google JWT signature and audience using Google's public signing keys, requires verified email and validates a single-use server nonce.
- Existing verified-email account linking is supported; a new Google user gets a default workspace.
- Every Google login receives a restricted pending Sanctum token. The legacy-token cutover migration also downgrades all previously issued user tokens so old sessions cannot bypass OTP. Pending sessions cannot read workspace or linked Telegram profile details; full data is returned only after verification.
- Telegram six-digit code is hashed at rest, single-use, expires after five minutes, and is limited to five verification attempts.
- The Gmail API transport, Gmail-specific config and Gmail transport test have been removed. No Gmail API scope, refresh token or password-reset email is required.
- Backend migrations added: unique nullable `users.google_id`, `telegram_login_challenges`, and legacy user-token restriction.
- Auth/OTP local verification: full PHP suite 88 tests / 417 assertions, Pint 121 files, Vite build passed, and UI smoke suite passed (29 routes, 45 interactions). `git diff --check` passed. GitHub workflows #313/#314 and #315/#316 both passed (backend and frontend). The final pending-session workspace-data restriction is under its own final verification.
- Auth and legacy-session commits have been pushed to `feature/analytics-gemini`; GitHub workflows #313/#314 and #315/#316 all passed. Final pending-session workspace-data restriction is local and not yet pushed. No new Render staging deploy has been triggered.

## External configuration still required

### Google OAuth

- OAuth client audience: External; currently in Testing mode.
- Authorized JavaScript origins include the Vercel Preview origin and `http://localhost:5173`.
- `GOOGLE_CLIENT_ID` has been added to Render staging environment without deploying.
- `VITE_GOOGLE_CLIENT_ID` has been added to Vercel Preview and Development environment; rebuild Preview after a Preview deployment becomes available. Production environment was not changed.
- Add the owner's Google account to OAuth consent screen **Test users** while in Testing mode.
- Do not create Gmail API credentials or send client secrets. The browser client ID is public.

### Existing Telegram bot

- `APP_URL=https://sellway-pro-staging-zq40.onrender.com` is set in Render.
- `TELEGRAM_WEBHOOK_SECRET` is generated and stored in Render.
- The existing bot owner must add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` directly in Render.
- After deploying the backend auth code, run `php artisan telegram:webhook:set` in Render Shell and verify account linking, OTP delivery, invalid-code attempts, expiry, successful login and unlink behavior.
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

1. Finish local PHP tests, frontend build and browser smoke tests for Google login and Telegram OTP.
2. Review the final diff, update this checklist and push the auth implementation to `feature/analytics-gemini`; keep PR #1 Draft.
3. Confirm GitHub CI passes for both push and PR workflows.
4. Configure Render `GOOGLE_CLIENT_ID` and `FRONTEND_ORIGINS` for the staging API, save `VITE_GOOGLE_CLIENT_ID` in Vercel Preview/Development, and deploy only the Render staging API.
5. Add the existing Telegram bot token and username directly in Render, register the HTTPS webhook and test link/OTP/verify/unlink with a real Telegram account.
6. Run authorized read-only Uzum test using the shop owner's token.
7. Establish independent production database backups, monitoring, restore rehearsal and rollback.
8. Only after all gates pass, use the owner's separate release permission to merge PR #1 and unpause/promote Vercel Production.

## Remaining demo/API work

Tasks and team invites/role changes, invoices, buyer reviews/chats, campaigns/advertising, tax reporting, competitor intelligence and advanced operational views still need additional real APIs before being marketed as live.

## Free-tier and secret safety

- Render Free web services may spin down after idle.
- Neon Free restore history is not a substitute for independent backups.
- Do not silently upgrade services or incur charges.
- Never commit `.env`, database URLs, Telegram tokens, card details, customer data or Uzum seller tokens.
