# External review notes

Updated: 2026-12-06

## Grok review

Grok reviewed the source archive in static-analysis mode and explicitly did not run PHPUnit, Docker, or live Telegram/Uzum requests.

### Corrections and actions

- **Factory finding (false positive):** Grok reported that `database/factories/UserFactory.php` was missing. It is present in the actual repository. The temporary review ZIP accidentally omitted `database/factories`; therefore this finding is invalid and must not be treated as a source defect.
- **Timezone (fixed):** `config/app.php` reads `APP_TIMEZONE`, defaulting to UTC. The staging Blueprint sets Asia/Tashkent. A runtime feature test checks the configured timezone.
- **Trusted proxy (fixed):** Laravel trusts the Render reverse proxy for forwarded host/scheme, so signed HTTPS URLs can use the public origin. A feature test checks X-Forwarded-Proto/Host handling.
- **Telegram webhook race (fixed):** the webhook claims the unique update ID before processing, releases the claim after delivery failure so Telegram can retry, and has a retry test.
- **Queue timing (fixed):** queue retry_after is 150 seconds for a 120-second worker timeout; Render shutdown grace is 300 seconds.

## Current automated verification

Latest verified GitHub Actions commit: `14967315bb6e720b3b01c2f08839b5cb7156ed91`.

- Official Render Blueprint JSON Schema validation: **PASS**.
- PHP feature/unit suite: **67 tests passed, 331 assertions**.
- Pint formatting check: **PASS (111 files)**.
- Composer installation and SQLite migrations: **PASS**.
- The same CI workflow on both push and pull-request events completed successfully.
- Docker image: **not built in this local environment**; the remote Render build remains unexecuted because the new Render workspace is not connected.
- Live PostgreSQL, mail delivery, Telegram webhook, real Uzum account and browser-to-API E2E tests: **not run**.

## Deployment and product state

- Backend source remains in the open Draft PR #1. It has not been merged to `main`.
- `render.yaml` now declares an isolated `sellway/staging` environment with one Free Docker web service and one Free PostgreSQL database. The database is only for disposable integration testing; it must not store production seller/customer data.
- The Render connector still exposes only the previous workspace. No Sellway resource has been created there; City has been left untouched.
- Vercel's connected Hobby team has existing City and MUU projects. There is no Sellway Vercel project.
- The current Sellway-Pro repository contains the Laravel API and Laravel's default Blade welcome page, **not the separate React/Vite dashboard**. The dashboard source is on the Nemat computer and has not yet been committed to GitHub. Local checks previously recorded: Vite build passed and 33/33 UI smoke tests passed; those local changes have not been pushed.
- Real email verification/password reset cannot be tested with `MAIL_MAILER=log`; an HTTPS API-capable mail provider must be configured.
- Telegram verification remains disabled until bot token, username and webhook secret are added and a staging webhook test passes.
- Gemini remains disabled by default. The source audit and authorized staging URL review are a required release gate; see `GEMINI-SECURITY-AUDIT-PLAN.md`.
- **Billing is not production-ready:** tier definitions, subscription records and plan-feature middleware exist, but payment checkout/callbacks, verified payment activation, cancellation and automatic renewal are not implemented. Currently, first access to the subscription/feature middleware lazily creates an `active` Start-plan row with no expiry; this is a development/demo default, not proof that 100,000 UZS was paid. Complete a provider integration and idempotent webhook tests, then replace this default with a properly verified trial/payment lifecycle before charging users or launching paid plans.
- Competitor sales, SEO rank history and market-wide estimates still need a licensed or authorized data provider.

## Next release blockers

1. Commit/push the separate React/Vite frontend into a verified GitHub repository and run its CI/build tests.
2. Connect the owner's new Render account, review the Blueprint plan, and create only the two declared staging resources after verifying the workspace identity.
3. Add the exact Vercel preview origin, mail provider, and Telegram secrets in the staging service's secret settings (never in Git or browser variables).
4. Run API + UI E2E with synthetic users and a test read-only Uzum seller account.
5. Implement and test payment checkout/activation/renewal before treating paid subscriptions as live.
6. Complete the Gemini internal source audit and authorized staging URL review; fix confirmed High/Critical findings and repeat regression tests.

See `docs/STAGING-DEPLOYMENT-CHECKLIST.md` for the staging sequence and secret-handling rules.
