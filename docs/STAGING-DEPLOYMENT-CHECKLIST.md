# Sellway staging and release checklist

Updated: 2026-12-07

## Repository and branch

- Repository: `abdulloh042006-debug/Sellway-Pro`.
- Active branch: `feature/analytics-gemini`.
- PR #1 remains open and Draft. Do not merge without separate approval.
- The Laravel API and React/Vite seller dashboard are both in this repository. Frontend source is under `frontend/`.
- Last previously verified CI commit: `98eb18e`. New changes must pass CI before they are treated as verified.

## Current staging and preview

- Render staging API: `https://sellway-pro-staging-zq40.onrender.com`.
- Render environment: `sellway/staging`; the staging API health endpoint returned HTTP 200 on 2026-12-07.
- Staging uses a Free Docker web service and a separate Free PostgreSQL 18 database.
- Vercel Preview: `https://sellway-pro-dashboard-git-feature-anal-e76fba-cerifynowapp-1972.vercel.app/`.
- Vercel project-level pause is intentional. Preview remains available; the production target must remain paused.
- Do not unpause, promote a deployment, alter production aliases, or create production resources without separate release approval.

## Frontend status

The dashboard now uses the Laravel API for:
- Analytics overview, AI consent and Gemini analysis flow (Gemini remains disabled until server-side configuration and owner consent).
- Products and stock snapshots from the connected Uzum seller workspace.
- Finance order-item records, including read-only order search and date filtering.
- Finance overview, profit analysis, expense payments, cash-flow and Uzum payment listings.
- Uzum Seller connection discovery, read-only connection setup, connection testing and sync queue status.
- Email verification and Telegram account-link verification flows are implemented in the authentication journey.

The following modules still contain demo/local-only data or need additional backend APIs before they can be advertised as live:
- Tasks and team management, invoices, buyer reviews and chats.
- Marketing campaigns, advertising and conversion reporting.
- Tax reporting, competitor intelligence, shop comparisons and several operational-control views.
- Paid-plan checkout, payment confirmation, refunds/cancellation and automatic renewals.

The new finance order list reads normalized Uzum finance order-item records; it is not a shipment-management queue and does not change marketplace order status. The payment endpoint's `paymentPrice` currency is not specified by the provider schema, so the UI labels those values as API units rather than UZS.

## Verification status

- Frontend production build: passed on 2026-12-07.
- Frontend browser smoke suite: 32/32 checks passed on 2026-12-07.
- Render staging `/up`: HTTP 200 on 2026-12-07.
- The new `GET /api/analytics/orders` endpoint includes a workspace-isolation feature test. The updated backend suite still needs a fresh CI run.
- The previous commit `98eb18e` passed its recorded backend and frontend workflows; that result does not replace CI for subsequent changes.
- A local PHP CLI and active Docker engine were unavailable during the 2026-12-07 local session, so no claim is made that the newly changed PHP tests passed locally.
- A complete authenticated browser journey and an authorized read-only Uzum test using the shop owner's own seller token are still required.

## Staging environment and security

- Email currently uses the non-delivering log mailer. Real verification and password-reset email delivery require an HTTPS-capable email provider and its server-side credentials. Render Free blocks outbound SMTP ports 25, 465 and 587.
- Telegram verification remains disabled until the owner configures `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and a random `TELEGRAM_WEBHOOK_SECRET`, registers the webhook and completes end-to-end tests.
- Gemini remains disabled by default. Keep `GEMINI_ENABLED=false` until a paid/approved API billing mode, reviewed terms, server-side key and workspace-owner consent are in place. Never expose a Gemini key in Vite/browser variables.
- Each shop owner enters their own Uzum Seller API token inside the authenticated dashboard. Keep connections read-only; do not request or paste a production seller token into chat or commit it to Git.
- Do not commit `.env`, `.env.local`, API tokens, credentials, private URLs or customer data.

## Free-tier warning

The staging database and web service are temporary integration-test resources:
- Free PostgreSQL has no backups and expires 30 days after creation, followed by a limited recovery grace period.
- Free web services can spin down when idle; the first request after idle may take about a minute.
- Do not store production seller/customer data or business-critical records in this environment.
- Do not silently upgrade a service or database plan or incur charges.

## Remaining release gates

1. Run the updated GitHub Actions workflows and resolve any failures.
2. Complete authenticated user and workspace-isolation browser tests with synthetic accounts.
3. Configure and test real email delivery over HTTPS; configure the Telegram bot/webhook and verify the full account-link journey.
4. Complete the Gemini source/security review and keep AI disabled until privacy, billing and consent requirements are met.
5. Run an authorized, read-only Uzum staging test with the shop owner's own token entered directly by them in the dashboard.
6. Select a payment provider only after the owner confirms the provider and account. Implement checkout, signed callbacks, confirmed activation, refunds/cancellation and renewals before presenting paid subscriptions as purchasable.
7. Before production, add durable database storage with backups, monitoring, restore rehearsal and rollback procedures.
8. Obtain separate explicit approval before merging PR #1 or unpausing/promoting Vercel Production.
