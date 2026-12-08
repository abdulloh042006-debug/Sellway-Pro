# Sellway staging and release checklist

Updated: 2026-12-08

## Repository and branch

- Repository: `abdulloh042006-debug/Sellway-Pro`.
- Active branch: `feature/analytics-gemini`.
- PR #1 remains open and Draft. The owner has explicitly authorized the eventual merge/production release (2026-12-08), but only after the remaining staging and external-integration gates pass.
- The Laravel API and React/Vite seller dashboard are both in this repository. Frontend source is under `frontend/`.
- Last fully verified CI commit before the current email/payment/database work: `79cd25e`; both push workflow #307 and PR workflow #308 passed backend and frontend jobs. The new Gmail/manual-payment code still needs its own CI run.

## Current staging and preview

- Render staging API: `https://sellway-pro-staging-zq40.onrender.com`.
- Render environment: `sellway/staging`; `/up` returned HTTP 200 on 2026-12-07 before the Neon connection was saved. Recheck health after the next staging deployment.
- Staging uses a Free Docker web service. Its next deployment is configured to use the existing Neon Free PostgreSQL 18 project `sellway-test` in Singapore (database `sellway`, default branch `main`).
- Vercel Preview: `https://sellway-pro-dashboard-git-feature-anal-e76fba-cerifynowapp-1972.vercel.app/`.
- Vercel project-level pause is intentional. Preview remains available; the production target must remain paused.
- The owner explicitly granted final release permission on 2026-12-08. Keep Vercel Production paused until the remaining staging, real email, Telegram, manual-card and Uzum checks pass; then use that already-granted approval for the final release.

## Frontend status

The dashboard now uses the Laravel API for:
- Analytics overview, AI consent and Gemini analysis flow (Gemini remains disabled until server-side configuration and owner consent).
- Products and stock snapshots from the connected Uzum seller workspace.
- Finance order-item records, including read-only order search and date filtering.
- Finance overview, profit analysis, expense payments, cash-flow and Uzum payment listings.
- Uzum Seller connection discovery, read-only connection setup, connection testing and sync queue status.
- Email verification and Telegram account-link verification flows are implemented in the authentication journey.
- Settings read the authenticated profile, available workspaces, configured plan catalogue and active subscription from the API; the owner can switch workspace and request a new verification email. Workspace owners/admins can also view team membership. No fake demo plan or editable placeholder profile is shown.
- Settings include a manual card-transfer flow: card details are hidden unless configured server-side, transfer requests are workspace-scoped and remain pending until an administrator verifies the bank deposit.
- Integrations include a Telegram status card that can create a short-lived account-link URL and unlink an account. End-to-end bot verification still depends on server-side Telegram configuration.

The following modules still contain demo/local-only data or need additional backend APIs before they can be advertised as live:
- Task management, team invitations and role changes, invoices, buyer reviews and chats. Team membership listing is read-only.
- Marketing campaigns, advertising and conversion reporting.
- Tax reporting, competitor intelligence, shop comparisons and several operational-control views.
- Automated payment gateway checkout, signed payment callbacks, refunds/cancellation and automatic renewals. Manual card-transfer requests and administrator approval are implemented but remain disabled until receiving-card details are configured.

The new finance order list reads normalized Uzum finance order-item records; it is not a shipment-management queue and does not change marketplace order status. The payment endpoint's `paymentPrice` currency is not specified by the provider schema, so the UI labels those values as API units rather than UZS.

## Verification status

- Frontend production build: passed on 2026-12-08 (main entry about 303 kB; charting chunk split separately).
- Frontend browser smoke suite: 45/45 checks passed on 2026-12-08, including synthetic authenticated flows and manual card-transfer submission that remains pending.
- Full local PHP suite: 77 tests passed (380 assertions) on 2026-12-08.
- Local Pint: 9 changed PHP files passed on 2026-12-08.
- `npm audit --audit-level=high`: zero vulnerabilities on 2026-12-08.
- GitHub Actions for `79cd25e` passed both push and PR workflows (Docker image, 67+ existing backend tests, Pint, frontend audit/build). The new Gmail/manual-payment backend changes still require their own GitHub Actions run.
- The Render environment DB URL is set to the empty Neon `sellway` database, but `deploy:false` was used; migrations have not yet run against Neon.
- A complete authenticated browser journey and an authorized read-only Uzum test using the shop owner's own seller token are still required.

## Staging environment and security

- A Gmail API HTTPS mailer is implemented and covered by mocked transport tests. Live email remains disabled until the owner enables Gmail API, completes offline OAuth for their mailbox and configures the OAuth client/refresh token in Render. Keep `MAIL_MAILER=log` until then. Render Free blocks outbound SMTP ports 25, 465 and 587.
- The owner has an existing Telegram bot. The token, bot username and a fresh webhook secret still need to be configured in Render; webhook registration and end-to-end account-link testing remain outstanding.
- Manual card payments are disabled until the owner supplies the receiving card number, cardholder and bank to Render environment secrets. No card details are stored in the repository or chat.
- Gemini remains disabled by default. Keep `GEMINI_ENABLED=false` until a paid/approved API billing mode, reviewed terms, server-side key and workspace-owner consent are in place. Never expose a Gemini key in Vite/browser variables.
- Each shop owner enters their own Uzum Seller API token inside the authenticated dashboard. Keep connections read-only; do not request or paste a production seller token into chat or commit it to Git.
- Do not commit `.env`, `.env.local`, API tokens, credentials, private URLs or customer data.

## Free-tier warning

The current staging setup is still a free-tier environment:
- Neon Free `sellway-test` provides 1 GB storage, 100 compute-hours per month and a six-hour instant-restore window. It has not been promoted as a production disaster-recovery plan; keep independent exports before production.
- The former Render Free PostgreSQL resource expires on 2027-01-05; it remains untouched until Neon migrations and staging checks succeed.
- Render Free web services can spin down when idle; the first request after idle may take about a minute.
- Do not store production seller/customer data or business-critical records in staging.
- Do not silently upgrade a database or incur charges.

## Remaining release gates

1. Commit the current Gmail/manual-payment/Neon configuration work, push it, and pass both GitHub Actions workflows.
2. Deploy only to Render staging, let Laravel migrate the empty Neon `sellway` database, then verify `/up`, DB connection and authenticated API smoke tests.
3. Configure Gmail API OAuth for the owner's normal Gmail mailbox and test a real verification and password-reset email.
4. Configure the existing Telegram bot credentials/webhook in Render and test linking and unlinking end to end.
5. Add the receiving card details in Render, make a small real test transfer, verify it in the bank, and confirm/reject its request through the admin command.
6. Run an authorized, read-only Uzum staging test with the shop owner's own token entered directly in the dashboard.
7. Complete Gemini source/security review and keep AI disabled until privacy, billing and consent requirements are met.
8. Before production, choose long-term database backups/monitoring/restore procedures beyond Neon Free's six-hour history window.
9. The owner has granted separate release permission; merge PR #1 and unpause/promote Vercel Production only after the above gates pass and staging has been approved.
