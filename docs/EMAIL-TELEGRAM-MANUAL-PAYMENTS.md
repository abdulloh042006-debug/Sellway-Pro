# Sellway Pro — email, Telegram and manual card payments

Updated: 2026-12-08

## Email from a normal Gmail mailbox

Sellway has a Gmail API mail transport. It sends messages over HTTPS, so it does not use Render's blocked SMTP ports. The Gmail mailbox password is never stored in Sellway.

Before turning it on:

1. In Google Cloud Console, select or create a project and enable the Gmail API.
2. Configure an OAuth consent screen for the Sellway application.
3. Create an OAuth 2.0 Web application client.
4. Authorize the mailbox with the `https://www.googleapis.com/auth/gmail.send` scope and obtain an offline refresh token.
5. For a permanent production setup, publish/verify the OAuth app as required by Google's sensitive-scope rules. An external app left in Testing can issue refresh tokens that expire after seven days.
6. Add the values directly in Render's environment settings. Never paste a refresh token or client secret in chat or commit it.

Render environment keys:

- `MAIL_MAILER=gmail_api`
- `MAIL_FROM_ADDRESS=your-gmail-address@gmail.com`
- `MAIL_FROM_NAME=Sellway Pro`
- `GMAIL_API_CLIENT_ID=...`
- `GMAIL_API_CLIENT_SECRET=...`
- `GMAIL_API_REFRESH_TOKEN=...`

The From address should be the mailbox that granted Gmail API access (or a sender Gmail has authorized). Keep `MAIL_MAILER=log` until OAuth credentials have been configured and a real test email has been delivered.

The application uses the same Gmail API mail transport for verification and password-reset notifications. Local tests mock Google's HTTPS endpoints; they do not send actual emails.

## Telegram — use the existing bot

The app already supports one-time account linking, webhook verification and unlinking. Do not create another bot.

Render staging is already configured with:
- `APP_URL=https://sellway-pro-staging-zq40.onrender.com`
- A securely generated `TELEGRAM_WEBHOOK_SECRET` (already saved in Render)
- `TELEGRAM_REQUIRE_VERIFICATION=false` until the webhook and account-link flow have been tested
- `TELEGRAM_LINK_TTL_MINUTES=15`

The owner still needs to add these two values directly in Render:
- `TELEGRAM_BOT_TOKEN` — the existing bot token from BotFather
- `TELEGRAM_BOT_USERNAME` — the existing bot username, without the leading @

After those values are saved and the staging deployment is live, run this exact command from Render Shell:

`php artisan telegram:webhook:set`

Then test one-time account linking and unlinking. Do not expose the bot token in frontend variables, public logs or Git.

## Manual direct-to-card subscription payment

This is not an automatic payment gateway. It is a bank-transfer workflow:

1. The workspace owner/admin selects a tariff in **Settings → Tarif va obuna**.
2. Sellway displays the card number and cardholder only when manual payments are enabled and all required card details are configured.
3. The customer makes a transfer using their own banking app.
4. They enter the sender name and bank transaction reference in Sellway.
5. Sellway saves a payment request with status `pending`. The amount is calculated by the backend from the selected plan; the browser cannot set the amount.
6. An administrator verifies that the money has actually arrived in the bank account, then approves or rejects the request.

The Render flag `SELLWAY_MANUAL_PAYMENTS_ENABLED=false` is already set. Payments therefore remain disabled until the receiving card is confirmed and configured.

Add these values directly in Render after confirming the receiving card:
- `SELLWAY_MANUAL_PAYMENTS_ENABLED=true`
- `SELLWAY_PAYMENT_CARD_NUMBER=...`
- `SELLWAY_PAYMENT_CARDHOLDER=...`
- `SELLWAY_PAYMENT_BANK=...`
- `SELLWAY_PAYMENT_INSTRUCTIONS=...` (optional)

Never ask for or store a card PIN, CVV, SMS/OTP code or banking password. A transaction reference or screenshot supplied by a customer is not proof that funds arrived. Verify the bank statement first.

After checking the actual incoming transfer in the bank account, use Render Shell:

`php artisan sellway:approve-payment <payment-request-id> --months=1`

To reject a request that cannot be verified:

`php artisan sellway:reject-payment <payment-request-id> --reason="Transfer could not be verified"`

Approval is idempotent: the same payment request cannot extend the term a second time. Each approval/rejection is written to the workspace audit log. The customer cannot activate a paid tariff by submitting a form.

## Staging database

Render staging's `DB_CONNECTION`, `DB_URL` and `DB_SSLMODE` values are now configured for the existing Neon Free PostgreSQL project:
- Project: `sellway-test`
- Database: `sellway`
- Branch: `main`
- Region: Singapore
- PostgreSQL: 18

The project was empty before connection. Render's first pooled connection attempt failed during the initial migration; switching `DB_URL` to Neon’s direct read-write host fixed it. Staging deploy `dep-dcbrul8m7kps73d91iig` is live, all Laravel migrations succeeded and the Neon database contains 26 tables. The API health endpoint returns HTTP 200. An unauthenticated API request with `Accept: application/json` returns the expected JSON 401. The former Render Free PostgreSQL resource remains untouched as rollback until authenticated staging checks pass.

Current Neon Free limits: 1 GB storage, 100 compute-hours per month and a six-hour instant-restore window. It is not a complete long-term backup or production disaster-recovery plan. Keep independent exports before production.

## Secrets and deployment safety

- Keep Gmail OAuth client secret, refresh token, Telegram bot token, webhook secret and database URL only in Render environment secrets.
- Never set OAuth or bot secrets as `VITE_*` frontend variables.
- No card details have been added yet; manual payments remain disabled.
- No real Gmail email, real Telegram webhook delivery or real card payment has been performed by automated tests.
- Keep Gemini disabled until its server key, billing mode and workspace-owner consent are completed.
- PR #1 remains Draft. The owner has authorized the eventual merge and Production release, but only after staging migrations and the real integration checks pass.
