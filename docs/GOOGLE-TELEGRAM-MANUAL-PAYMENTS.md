# Sellway Pro — Google login, Telegram verification and manual card payments

Updated: 2026-12-08

## Google account sign-in

Sellway Pro uses Google Identity Services for sign-in. It does not send verification or password-reset email and does not use the Gmail API.

The web OAuth client is configured as an External Web application. The public OAuth client ID is used by both the frontend widget and the Laravel API:
- Frontend: `VITE_GOOGLE_CLIENT_ID`
- Render API: `GOOGLE_CLIENT_ID`

Only the public Client ID is used. Do not create or store a Gmail API refresh token, Gmail API scope, or OAuth client secret for this sign-in flow. The Laravel API verifies Google ID-token signature against Google's published public keys and checks issuer, audience, expiry, issue time, verified email and a one-time server-issued nonce. The nonce expires after five minutes and is consumed on first use.

Google Cloud Console Authorized JavaScript origins:
- `https://sellway-pro-dashboard-git-feature-anal-e76fba-cerifynowapp-1972.vercel.app`
- `http://localhost:5173`

`VITE_GOOGLE_CLIENT_ID` is saved in Vercel Preview and Development environments; a Preview rebuild is still needed once the project can deploy. `GOOGLE_CLIENT_ID` and the Preview/localhost origins are saved in Render staging without triggering a deployment. Add your Google account to the OAuth consent screen's Test users while the app remains External / Testing. The app is not public for all users until the Google OAuth publishing/verification requirements are completed.

On a first Google login, Sellway creates or securely links the user to an existing verified-email account, creates a default workspace if needed, and issues a restricted pending token. The auth cutover also downgrades previously issued user sessions to pending. Pending sessions cannot read workspace details or linked Telegram profile fields; full data becomes available only after the Telegram one-time code is verified.

## Existing Telegram bot

Do not create another bot. Sellway already supports one-time account linking, verified webhook handling and unlinking.

Render staging:
- `APP_URL=https://sellway-pro-staging-zq40.onrender.com`
- `TELEGRAM_WEBHOOK_SECRET` is already generated and stored directly in Render.
- `TELEGRAM_REQUIRE_VERIFICATION=false` is retained as a secondary linked-account guard; Google sessions are restricted until their OTP succeeds.

The bot owner must add the existing bot settings directly in Render:
- `TELEGRAM_BOT_TOKEN` — the existing BotFather token
- `TELEGRAM_BOT_USERNAME` — the bot username without the leading @

Never put the token in frontend environment variables, public logs, Git or chat. After the code is deployed and both variables are saved, register the webhook from Render Shell:

`php artisan telegram:webhook:set`

New account flow:
1. Sign in with Google.
2. If Telegram is not linked yet, open the one-time bot link and press Start.
3. Return to Sellway and request a sign-in code.
4. Enter the six-digit code received from the existing Telegram bot.

Existing linked accounts receive the code as part of Google sign-in. Codes expire in five minutes, are stored as hashes, are single-use, and allow at most five attempts. Successful verification upgrades that login's Sanctum token. Unlinking Telegram downgrades the current token to pending again. Keep the bot token server-side.

## Manual direct-to-card subscription payment

This is not an automatic payment gateway. It is a bank-transfer workflow:

1. The workspace owner/admin selects a tariff in **Settings → Tarif va obuna**.
2. Sellway displays the card number and cardholder only when manual payments are enabled and all required card details are configured.
3. The customer makes a transfer using their own banking app.
4. They enter the sender name and bank transaction reference in Sellway.
5. Sellway saves a payment request with status `pending`. The amount is calculated by the backend from the selected plan.
6. An administrator verifies that the money has arrived in the bank account, then approves or rejects the request.

The Render flag `SELLWAY_MANUAL_PAYMENTS_ENABLED=false` is already set. Payments remain disabled until the receiving card is confirmed and configured.

Add these values directly in Render after confirming the receiving card:
- `SELLWAY_MANUAL_PAYMENTS_ENABLED=true`
- `SELLWAY_PAYMENT_CARD_NUMBER=...`
- `SELLWAY_PAYMENT_CARDHOLDER=...`
- `SELLWAY_PAYMENT_BANK=...`
- `SELLWAY_PAYMENT_INSTRUCTIONS=...` (optional)

Never ask for or store a card PIN, CVV, SMS/OTP code or banking password. A customer-submitted transaction reference or screenshot is not proof that funds arrived. Verify the bank statement first.

After checking the actual incoming transfer, use Render Shell:

`php artisan sellway:approve-payment <payment-request-id> --months=1`

To reject a request:

`php artisan sellway:reject-payment <payment-request-id> --reason="Transfer could not be verified"`

Approval is idempotent and audit logged. The customer cannot activate a paid tariff by submitting a form.

## Staging database

Render staging is connected to the existing Neon Free PostgreSQL project:
- Project: `sellway-test`
- Database: `sellway`
- Branch: `main`
- Region: Singapore
- PostgreSQL: 18

Render `DB_CONNECTION`, `DB_URL` and `DB_SSLMODE` use Neon’s direct read-write endpoint; do not switch `DB_URL` to the pooler host for Laravel migrations. All currently deployed migrations succeeded on this database. The former Render Free PostgreSQL resource remains untouched as rollback until authenticated staging checks pass.

Keep independent exports/backups. Neon Free's restore history is not a full production disaster-recovery plan.

## Release safety

- PR #1 remains open and Draft until staging, integration, security and release gates pass.
- Vercel Production remains paused. Do not unpause or promote Production during this staging task.
- Keep Gemini disabled until the server key, billing mode, data review and workspace-owner consent are complete.
- Do not enable manual card payments without the confirmed receiving-card details and a verified bank-transfer test.
- Never commit `.env`, database URLs, Telegram tokens, card details, customer data or Uzum seller tokens.
