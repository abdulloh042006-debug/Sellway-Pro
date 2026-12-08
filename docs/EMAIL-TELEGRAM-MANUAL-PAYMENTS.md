# Sellway Pro — email, Telegram and manual card payments

Updated: 2026-12-08

## Email from a normal Gmail mailbox

Sellway has a Gmail API mail transport. It sends messages over HTTPS, so it does not use Render's blocked SMTP ports. The Gmail mailbox password is never stored in Sellway.

Before turning it on:

1. In Google Cloud Console, select or create a project and enable the Gmail API.
2. Configure an OAuth consent screen for the Sellway application.
3. Create an OAuth 2.0 Web application client.
4. Authorize the mailbox with the \`https://www.googleapis.com/auth/gmail.send\` scope and obtain an offline refresh token.
5. For a permanent production setup, publish/verify the OAuth app as required by Google's sensitive-scope rules. An external app left in Testing can issue refresh tokens that expire after seven days.
6. Add the values directly in Render's environment settings. Never paste a refresh token or client secret in chat or commit it.

Render environment keys:

- \`MAIL_MAILER=gmail_api\`
- \`MAIL_FROM_ADDRESS=your-gmail-address@gmail.com\`
- \`MAIL_FROM_NAME=Sellway Pro\`
- \`GMAIL_API_CLIENT_ID=...\`
- \`GMAIL_API_CLIENT_SECRET=...\`
- \`GMAIL_API_REFRESH_TOKEN=...\`

The From address should be the mailbox that granted Gmail API access (or a sender Gmail has authorized). Keep \`MAIL_MAILER=log\` until OAuth credentials have been configured and a real test email has been delivered.

The application uses the same Gmail API mail transport for verification and password-reset notifications. Local tests mock Google's HTTPS endpoints; they do not send actual emails.

## Telegram — use the existing bot

The app already supports one-time account linking, webhook verification and unlinking. Do not create another bot.

Configure the existing BotFather values in Render:

- \`TELEGRAM_BOT_TOKEN\` — the existing bot token
- \`TELEGRAM_BOT_USERNAME\` — existing bot username, without the leading @
- \`TELEGRAM_WEBHOOK_SECRET\` — a fresh random secret (at least 32 URL-safe characters)
- \`TELEGRAM_REQUIRE_VERIFICATION=false\` until the webhook is registered and tested; enable it only after the full flow works.

Register the HTTPS webhook for the Sellway staging API using the app's \`telegram:set-webhook\` Artisan command or the documented webhook setup flow. Do not expose the bot token in frontend variables, public logs or Git.

## Manual direct-to-card subscription payment

This is not an automatic payment gateway. It is a bank-transfer workflow:

1. The workspace owner/admin selects a tariff in **Settings → Tarif va obuna**.
2. Sellway displays the card number and cardholder only when all manual-payment settings are enabled and configured.
3. The customer makes a transfer using their own banking app.
4. They enter the sender name and bank transaction reference in Sellway.
5. Sellway saves a payment request with status \`pending\`. The amount is calculated by the backend from the selected plan; the browser cannot set the amount.
6. An administrator verifies that the money has actually arrived in the bank account, then approves or rejects the request.

Never ask for a card PIN, CVV, SMS/OTP code or banking password. A transaction reference or screenshot supplied by a customer is not proof that funds arrived. Verify the bank statement first.

Configure these Render environment keys only after confirming the receiving card:

- \`SELLWAY_MANUAL_PAYMENTS_ENABLED=true\`
- \`SELLWAY_PAYMENT_CARD_NUMBER=...\`
- \`SELLWAY_PAYMENT_CARDHOLDER=...\`
- \`SELLWAY_PAYMENT_BANK=...\`
- \`SELLWAY_PAYMENT_INSTRUCTIONS=...\` (optional)

Keep \`SELLWAY_MANUAL_PAYMENTS_ENABLED=false\` until the card number, cardholder and bank have been confirmed.

After checking the actual incoming transfer in the bank account, use Render Shell:

\`\`\`bash
php artisan sellway:approve-payment <payment-request-id> --months=1
\`\`\`

To reject a request that cannot be verified:

\`\`\`bash
php artisan sellway:reject-payment <payment-request-id> --reason="Transfer could not be verified"
\`\`\`

Approval is idempotent: the same payment request cannot extend the subscription a second time. Each approval/rejection is written to the workspace audit log. The customer cannot activate a paid tariff by submitting a form.

## Staging database

Render staging now has the existing Neon project \`sellway-test\` (database \`sellway\`, default branch \`main\`) configured as its next PostgreSQL connection. The project was empty before connection; the connection values were saved to Render without starting a deployment.

Current Neon Free limits: 1 GB storage, 100 compute-hours per month and a six-hour instant-restore history window. It is a better staging target than a Render Free Postgres instance that expires after 30 days, but it is not a complete long-term backup or production disaster-recovery plan. Monitor storage and compute usage and keep a separate backup before production.

The first deployment using the Neon connection will run Laravel migrations on that database. Do not point production users at it until staging migration and smoke tests have passed.

## Secrets and deployment safety

- Keep Gmail OAuth client secret, refresh token, Telegram bot token, webhook secret and database URL only in Render environment secrets.
- Never set OAuth or bot secrets as \`VITE_*\` frontend variables.
- No card details have been added yet; manual payments remain disabled.
- No real Gmail email or Telegram webhook delivery has been sent by local tests.
- Keep Gemini disabled until its server key, billing mode and workspace-owner consent are completed.
- Keep PR #1 Draft and do not promote/unpause Vercel Production until the real integration checks and staging release gates pass.
