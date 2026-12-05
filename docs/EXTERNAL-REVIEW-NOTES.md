# External review notes

Date: 2026-12-05

## Grok review

Grok reviewed the source archive in static-analysis mode and explicitly did not run PHPUnit, Docker, or live Telegram/Uzum requests.

### Corrections and actions

- **Factory finding (false positive):** Grok reported that `database/factories/UserFactory.php` was missing. It is present in the actual repository. The temporary review ZIP accidentally omitted `database/factories`; therefore this finding is invalid and must not be treated as a source defect.
- **Timezone (fixed):** `config/app.php` now reads `APP_TIMEZONE`, defaulting to UTC. The Render environment sets Asia/Tashkent. Runtime config inspection returned Asia/Tashkent.
- **Trusted proxy (fixed):** Laravel trusts the Render reverse proxy for forwarded host/scheme, so signed HTTPS URLs can use the public origin. A feature test checks X-Forwarded-Proto/Host handling.
- **Telegram webhook race (fixed):** the webhook claims the unique update ID before processing, releases the claim after delivery failure so Telegram can retry, and has a retry test.
- **Queue timing (fixed):** queue retry_after is 150 seconds for a 120-second worker timeout; Render shutdown grace is 300 seconds.

### Our verification

- Pint: passed.
- PHPUnit: 36 tests / 146 assertions passed.
- Vite production build: passed; the bundle reflects the current Laravel API/default welcome view, not a React dashboard.
- Render Blueprint: parsed and validated against the official Render JSON Schema.
- Docker image: not built locally because Docker Engine/Desktop is not running on the development machine. Render's remote build remains required.

## Deployment state

- Render account/service: pending the owner's new Render sign-in and GitHub authorization.
- Vercel: current Hobby team has two existing projects (City and MUU); no Sellway frontend project yet.
- Frontend: the current Sellway-Pro repo contains the Laravel API and default Blade welcome page only. The separate React frontend source must be located or completed before creating its Vercel production project.
- Gemini: the post-build, source + authorized staging-URL security audit is a required release gate. See `GEMINI-SECURITY-AUDIT-PLAN.md`.
