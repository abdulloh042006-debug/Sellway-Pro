# Sellway Pro — staging and release checklist

Updated: 2026-12-08

## Repository and release state

- Repository: `abdulloh042006-debug/Sellway-Pro`
- Active branch: `feature/analytics-gemini`
- Latest fully CI-verified commit: `12020ed` — GitHub push workflow #309 and PR workflow #310 both passed backend and frontend jobs.
- PR #1 remains open and Draft. The owner explicitly authorized the eventual merge and Production release on 2026-12-08, but only after the remaining staging and external integration checks pass.
- Never promote the staging API or Vercel preview as Production prematurely.

## Current staging deployment

- Render API: https://sellway-pro-staging-zq40.onrender.com
- Render staging service: `srv-dcais00u01pc73db1sc0`
- Latest successful Render deploy: `dep-dcbrul8m7kps73d91iig`, commit `12020ed`; status `live`.
- `/up` responds HTTP 200.
- Vercel feature preview: https://sellway-pro-dashboard-git-feature-anal-e76fba-cerifynowapp-1972.vercel.app/
- Vercel project remains intentionally paused at project level. Do not unpause/promote until all release gates pass.

## Staging database

- Neon project: `sellway-test`
- Project ID: `autumn-fire-71191744`
- Database: `sellway`, default branch `main`
- PostgreSQL 18, Singapore region
- Render `DB_CONNECTION=pgsql`, `DB_URL` and `DB_SSLMODE=require` are stored as environment secrets. `DB_URL` uses Neon’s direct read-write host, not the PgBouncer pooler.
- First migration using the pooled connection failed. Switching to the direct host resolved it.
- Latest Render staging deployment applied all Laravel migrations successfully. Neon currently contains 26 application tables, including `users`, `workspaces`, Uzum analytics tables and `subscription_payment_requests`.
- The former Render Free PostgreSQL resource remains untouched as a rollback resource until staging has passed authenticated and integration checks. It expires 2027-01-05.
- Neon Free limits: 1 GB storage, 100 compute-hours/month and six-hour instant-restore history. This is acceptable for temporary staging, not a complete backup or production disaster-recovery strategy. Configure independent backups before Production.

## Implemented features

- Workspace-scoped Uzum analytics, normalized finance order-items, products, stock snapshots, exports and profit analytics.
- Uzum Seller connection flow is read-only. Shop owners enter their own seller token in the authenticated UI.
- Gemini analyst is backend-only and remains disabled until billing, server key and workspace-owner consent are configured.
- Settings read the authenticated profile, workspaces, subscriptions and configured plan catalogue. Workspace owner/admin can view team membership (read-only).
- Telegram integration UI reads account link status, creates one-time link and unlinks.
- Gmail API HTTPS mail transport for registration verification and password-reset emails is implemented. Real OAuth credentials are not configured yet.
- Direct-to-card manual subscription payment flow exists. Requests are workspace-scoped, amounts are calculated server-side, requests remain `pending` until a bank deposit is verified, and admin approve/reject commands are audit logged and idempotent.
- Manual card payments are disabled in Render until receiving card details are supplied.
- Finance order-items are read-only financial records, not a fulfilment/shipping queue.

## Verification

- GitHub Actions for commit `12020ed`: push #309 and PR #310 both passed backend Docker build, PHP tests (77 tests / 380 assertions), Pint, frontend dependency audit and Vite build.
- Local frontend build: passed; main entry about 303 kB with charting code split to a separate chunk.
- Local browser smoke: 45/45 passed, including synthetic authenticated account/workspace/team/plan/Telegram/logout and manual card-payment `pending` flow.
- Local PHP suite before the last API redirect edge-case test: 77 tests / 380 assertions passed.
- New API guest redirect edge-case test: passed (1 test / 2 assertions); full suite after this tiny change: 78 tests / 382 assertions passed.
- Pint for `bootstrap/app.php` and `SellwayApiTest.php`: passed.
- `npm audit --audit-level=high`: zero vulnerabilities.
- Render `/up`: HTTP 200. `/api/plans` without an Accept header exposed a guest redirect-to-missing-login-route issue; a server-side fix has been added locally and is awaiting its own CI and staging deploy. With `Accept: application/json`, unauthenticated API requests correctly return `401 {"message":"Unauthenticated."}`.

## External configuration still required

### Gmail

A Gmail API transport is implemented, using HTTPS so it avoids Render Free SMTP port restrictions. Keep `MAIL_MAILER=log` until the owner completes Gmail API OAuth and saves client ID, client secret and offline refresh token directly in Render. Do not paste OAuth secrets into chat. Publish/verify the OAuth consent app for stable long-lived refresh tokens; external apps left in Testing can have refresh tokens that expire after seven days.

### Existing Telegram bot

- A random `TELEGRAM_WEBHOOK_SECRET` has already been generated and saved directly in Render.
- `APP_URL=https://sellway-pro-staging-zq40.onrender.com` has been set in Render.
- The owner still needs to add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` directly in Render.
- After deployment, run `php artisan telegram:webhook:set` in Render Shell and test account link/unlink. Keep `TELEGRAM_REQUIRE_VERIFICATION=false` until the flow works.

### Manual card payments

- `SELLWAY_MANUAL_PAYMENTS_ENABLED=false` is already set in Render.
- The owner must enter the receiving card number, cardholder and bank name directly in Render secrets before enabling manual payments.
- Never collect card PIN, CVV, banking password or SMS/OTP code.
- A payment form submission never activates the plan. Verify money in the bank first, then use:
  - `php artisan sellway:approve-payment <payment-request-id> --months=1`
  - `php artisan sellway:reject-payment <payment-request-id> --reason="Transfer could not be verified"`

### Uzum and Gemini

- For the read-only Uzum staging test, the shop owner enters their own API token directly into Sellway.
- Keep Gemini disabled until source/privacy/security review, server-side key/billing configuration and workspace-owner consent are complete.

## Remaining release gates

1. Finish CI and deploy the latest API JSON guest-redirect fix to Render staging; verify unauthenticated API requests return JSON 401 and authenticated flows work with Neon.
2. Configure the owner’s Gmail OAuth credentials and deliver a real verification/password-reset email.
3. Add the existing Telegram bot token and username in Render, register the HTTPS webhook and verify linking/unlinking.
4. Configure the receiving card, perform a small real test transfer, verify the deposit in the bank, then test approve/reject.
5. Run an authorized read-only Uzum test using the shop owner’s token.
6. Complete Gemini security/privacy review and consent before enabling it.
7. Establish independent production database backups, monitoring, restore rehearsal and rollback.
8. Once all gates pass, use the owner’s already-granted 2026-12-08 permission to merge PR #1 and unpause/promote Vercel Production.

## Remaining demo/API work

Tasks and team invites/role changes, invoices, buyer reviews/chats, campaigns/advertising, tax reporting, competitor intelligence and advanced operational views still need additional real APIs before being marketed as live.

## Free-tier and secret safety

- Render Free web service can spin down after idle.
- Neon Free six-hour instant-restore history is not a substitute for independent backups.
- Do not silently upgrade services or incur charges.
- Never commit `.env`, `.env.local`, database URLs, Gmail OAuth secrets, Telegram tokens, card details, customer data or Uzum seller tokens.
