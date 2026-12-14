# SavdoPilot — Laravel API backend

Laravel 13 / PHP 8.5 API with the React/Vite SavdoPilot seller dashboard in `frontend/`.

## Tekshiruv hisoboti · 2026-12-13

Asosiy kod `feature/analytics-gemini` branchining `5ab12233d556b2122aaaa8ce96ca2ecca4321e44` commitidan olindi. Ushbu arxivdagi o‘zgarishlar serverga yuborilmadi.

| Bo‘lim | Koddagi holat |
|---|---|
| Dashboard | Ulangan hisobda overview API ishlatiladi. Sessiyasiz panel demo sifatida belgilanadi. |
| Products, Orders, Finance, Profit | API so‘rovlari mavjud. Uch sahifani to‘xtatgan begona xarajat bloklari olib tashlandi. Orders moliyaviy pozitsiyalarni ko‘rsatadi. |
| Analytics, CSV | Tarif va workspace tekshiriladi. sellerProfit barcha biznes xarajatlaridan keyingi sof foydani kafolatlamaydi. |
| Uzum | Faqat o‘qish. Avtomatik FBS so‘rovi CREATED bilan cheklangan. Real sotuvchi kaliti ishlatilmadi. |
| Integrations, Settings | Ulanishlar, jamoa, tarif va workspace uchun API bor. Workspace almashganda sahifa holati yangilanadi. |
| Marketing, Reviews, Tasks, Reports, Chats, Support va boshqa DataPage sahifalari | Demo. O‘zgarishlar serverga yozilmaydi. Demo jadval va chat yozuvlari faqat joriy sahifa xotirasida saqlanadi. |
| Gemini va qo‘lda to‘lov | Standart holatda o‘chiq. Real so‘rov yoki to‘lov bajarilmadi. |

**Mahalliy natijalar.** PHP 8.5.5, Laravel 13.45, SQLite. 111 test va 570 tasdiq o‘tdi. Vite build va 45 Chromium tekshiruvi o‘tdi. UI sinovida autentifikatsiyalangan profil, workspace va to‘lov so‘rovlari sun’iy javoblar bilan tekshirildi. Alohida mobil Chromium sinovida haqiqiy lokal Laravel, SQLite va xatlarni tashqariga yubormaydigan lokal SMTP orqali ro‘yxat, email tasdig‘i, login, profil, parol tiklash va qayta login bajarildi. 390 px kenglikdagi profil sahifasining gorizontal chiqib ketishi tuzatildi.

**Tashqi muhit.** Avvalgi Vercel Preview login va register sahifalari, Render /up va Google nonce HTTP 200 qaytardi. Brauzer sinovida proksi sertifikati sabab faqat ochiq Preview uchun sertifikat tekshiruvi vaqtincha o‘tkazib yuborildi. Hech qanday login ma’lumoti kiritilmadi. OAuth origin xatosi mustaqil qayta tasdiqlanmadi. Tashqi Google va Telegram akkauntlari, bot OTP, haqiqiy pochta, Neon/PostgreSQL, Docker va real Uzum bilan yakuniy sinov qolgan. Koddagi testlar to‘liq xavfsizlik auditi o‘rnini bosmaydi.

**Staging uchun.** Google Cloud Web Client ichida Authorized JavaScript origins ro‘yxatiga `https://sellway-pro-dashboard-v2-git-feature-a-bc2721-cerifynowapp-1972.vercel.app` ni kiriting. Render FRONTEND_URL va FRONTEND_ORIGINS qiymatlarini ham tekshiring. Vercel Preview uchun VITE_API_BASE_URL qiymati `https://sellway-pro-staging-zq40.onrender.com`. Backend va frontend uchun bir xil provayder client ID laridan foydalaning. Mavjud bazaga faqat oddiy `php artisan migrate` ishlating. Yangi migratsiya users jadvaliga nullable unique telegram_subject qo‘shadi. Telegram orqali kirish botni ulashdan alohida. Avval sinov hisobida Profil sahifasida Telegram Login’ni bog‘lang, hisobdan chiqing va Telegram orqali qayta kiring.

## Stack

- Laravel 13, PHP 8.5
- Laravel Sanctum bearer tokens (7-day default expiry)
- SQLite for local development; PostgreSQL recommended for production
- Database queue locally; Redis-backed queue/cache/locks in production
- React/Vite dashboard in `frontend/`; seller credentials are sent only over HTTPS to the Laravel API

## React/Vite dashboard

The seller dashboard is included in `frontend/`; the Laravel API remains at the repository root.

PowerShell:

```powershell
Set-Location frontend
npm ci
Copy-Item .env.example .env.local
# Set VITE_API_BASE_URL in .env.local to the HTTPS Laravel API base URL (no trailing /api).
npm run dev
npm run build
# Start npm run preview in another terminal on 127.0.0.1:4173.
# For the synthetic suite build with a local VITE_API_BASE_URL and no OAuth IDs.
# Set EDGE_PATH to a local Chromium executable if the default Edge path is unavailable.
npm run test:ui
```

Vercel settings: Root Directory `frontend`, framework `Vite`, build command `npm run build`, output directory `dist`. Set `VITE_API_BASE_URL` to the staging API for Preview/Development. Do not put Uzum seller keys, Gemini keys, or other secrets in `VITE_*` variables.
## Local setup

Requirements: PHP 8.5 with `openssl`, `pdo_sqlite`, `mbstring`, `fileinfo`, `curl`, `tokenizer`, and `zip`; Composer 2.8+.

PowerShell:

```powershell
composer install
Copy-Item .env.example .env
php artisan key:generate
New-Item -ItemType File -Force database/database.sqlite
php artisan migrate
php artisan serve
```

The API is available at `http://127.0.0.1:8000/api`. Google sign-in requires the public `GOOGLE_CLIENT_ID` in the Laravel environment and `VITE_GOOGLE_CLIENT_ID` in the frontend `.env.local`. Telegram login verification uses the existing bot; add its token and username only to the backend environment.

## Queue and scheduler

In separate terminals:

```powershell
php artisan queue:work --queue=integrations,default --tries=8
php artisan schedule:work
```

Scheduled read-only Uzum sync is queued every 15 minutes. Production needs a persistent queue, Redis/shared cache locks, a supervised worker and exactly one scheduler.

## Authentication

- `GET /api/auth/google/nonce` — creates a five-minute one-time nonce for Google Identity Services.
- `POST /api/auth/google` — verifies the Google ID token signature, issuer, audience, verified email and one-time nonce; uses an existing Google subject or creates a new account and default workspace.
- `GET /api/auth/me`
- `POST /api/auth/logout` — revokes only the current Sanctum token.
- `GET /api/auth/telegram/status`, `POST /api/auth/telegram/link`, `DELETE /api/auth/telegram/link`
- `POST /api/auth/telegram/send-code` — sends a six-digit, five-minute code to the linked Telegram chat.
- `POST /api/auth/telegram/verify-code` — verifies the single-use code and upgrades the current pending token.

- `POST /api/auth/register` takes an email. `POST /api/auth/verify-email` consumes the email link with name, password and password_confirmation. Passwords require at least 12 characters and at most 72 bytes.
- `POST /api/auth/login`, `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` handle verified accounts. A reset revokes existing Sanctum tokens. Email links expire in 20 minutes and are consumed once. Configure a shared cache that supports locks.
- Configure Laravel SMTP and a verified sender. The log mailer intentionally returns 503 for signup and recovery. Keep mail credentials exclusively on the server. Set FRONTEND_URL to the HTTPS frontend origin without a trailing path.
- Set TELEGRAM_CLIENT_ID on Laravel and VITE_TELEGRAM_CLIENT_ID on Vite to the public Telegram Login client ID. Register the exact frontend origin with BotFather. Link a Telegram identity under Settings → Profil after initial Google or email sign-in. The Telegram Login library sends a signed ID token to `POST /api/auth/telegram/login` using a five-minute nonce from `GET /api/auth/telegram/nonce`. The server accepts RS256 and matches by Telegram OIDC subject. Bot chat IDs do not grant access.
- A full session is required for `POST /api/auth/google/link` (matching verified email) and `POST` or `DELETE /api/auth/telegram/identity`. An email match alone never merges accounts.

TELEGRAM_REQUIRE_VERIFICATION defaults to false. Enabling it requires a working bot for all login methods. Pending tokens expire after 15 minutes and cannot access workspace data. The legacy telegram_verified response flag means the session has passed the configured access gate. Use telegram_linked for the bot and telegram_login_enabled from /auth/me for the OIDC binding.

Send the SavdoPilot API's Sanctum access token as `Authorization: Bearer <token>`. Workspace-scoped routes additionally require `X-Workspace-ID`. The workspace must be a membership of the authenticated user.

## Workspaces and roles

- `GET /api/workspaces`, `POST /api/workspaces`
- `GET /api/workspace/members` (owner/admin only)

Roles: owner, admin, operator, analyst. Policies and workspace middleware scope data to the current membership; marketplace connections are always loaded from the current workspace relationship.

## Uzum Seller (read-only)

Base URL: `https://api-seller.uzum.uz/api/seller-openapi`.

For Uzum Seller itself, send the seller API key as the raw `Authorization` header value — **no `Bearer` prefix**. It is encrypted at rest with Laravel's `encrypted` Eloquent cast and hidden from all API resources.

Current read-only endpoints and documented response envelopes:

| Resource | Path | Query and response schema |
|---|---|---|
| Shop discovery | `GET /v1/shops` | Root array of `{ id, name }` objects |
| Products | `GET /v1/product/shop/{shopId}` | Required `page` (0-based), `size`; response `productList[]`, `totalProductsAmount` |
| FBS/DBS stocks (documented; not polled per shop) | `GET /v3/fbs/sku/stocks` | `page` (0-based), `size` 1–100; response `payload.skuAmountList[]`; no shopIds parameter or shop ID in SKU rows |
| FBS/DBS orders | `GET /v2/fbs/orders` | Required `shopIds` as comma-separated values, `page` (0-based), `size` (max 50); response `payload.orders[]`, `payload.totalAmount` |
| Finance orders | `GET /v1/finance/orders` | Required comma-separated `shopIds`, `page` (0-based), `size`; response `orderItems[]`, `totalElements` |
| Finance expenses | `GET /v1/finance/expenses` | Required comma-separated `shopIds`, `page` (0-based), `size`; response `payload.payments[]` |

The FBS/DBS order endpoint defaults to status `CREATED`; the current automated sync intentionally fetches that status only. Fetching the full order lifecycle requires scheduling separate status-specific read requests; it is not silently assumed.

For plan-controlled history, order and finance requests include the documented `dateFrom` and `dateTo` filters as Unix milliseconds. The selected window is captured in every queue job so pagination cannot drift across midnight or a plan change. History windows are: Start 1 day (today's operational activity), Start + Analytics 30 days, Growth 90 days, and Business 365 days. Product catalog snapshots are fetched separately because that endpoint does not document date filters. Automatic sync waits at least `UZUM_SYNC_MIN_INTERVAL_MINUTES` (default 60) after a successful full batch; users can trigger a manual read-only sync when needed.

The sync worker stores the complete response envelope as opaque JSON page snapshots with deterministic `page:N` keys. The pagination inspector uses the documented arrays/counts above. Finance expenses do not expose a total count in their response schema, so a full page triggers one further request; an empty/short page ends the scan. A page cap prevents unbounded loops; reaching the cap marks the run partial (`page_limit_reached`), while an unrecognized response shape is separately marked `needs_mapping`.

The stock endpoint is documented separately because it accepts only `page` and `size` and its SKU response does not include a shop ID. SavdoPilot deliberately does **not** run it once per shop connection: doing so could attribute account-wide stock rows to the wrong shop or duplicate them in multi-shop analytics. Current per-shop stock figures come from the shop-scoped product endpoint's `quantityActive` and `quantityFbs` values until Uzum documents a reliable shop-level stock mapping.

Routes:

- `POST /api/marketplaces/uzum/discover` — test a key and enumerate its accessible shops without storing the key
- `GET/POST /api/connections`
- `POST /api/connections/{id}/test`
- `POST /api/connections/{id}/sync`
- `DELETE /api/connections/{id}`
- `GET /api/sync-runs`
- `GET /api/records/{resource}`

## Analytics and finance

Analytics routes are workspace-scoped and require a plan with the relevant feature enabled:

- `GET /api/analytics/overview?from=YYYY-MM-DD&to=YYYY-MM-DD` — summary, daily trend, top products, ABC/XYZ, stock alerts and provider data-status flags
- `GET /api/analytics/products` — latest product/SKU catalog snapshot
- `GET /api/analytics/stock` — active warehouse stock and FBS stock shown separately, plus days-of-cover alerts
- `GET /api/analytics/expenses?from=...&to=...&status=CONFIRMED&type=OUTCOME` — paginated seller payment records; status and type are optional filters
- `GET /api/analytics/export?type=orders|products|stock|expenses` — spreadsheet-friendly CSV with formula-injection protection
- `POST /api/analytics/ai` — optional Gemini analysis; disabled by default and gated by owner consent described below

Uzum `finance/expenses` payments are normalized by payment ID and event date. Confirmed `INCOME` and `OUTCOME`, pending, refunded and canceled records are shown separately. They are deliberately not folded into contribution profit because the same payment may overlap commission or logistics already present in finance orders. The endpoint schema defines `paymentPrice` but does not state its currency, so SavdoPilot labels it as a provider/API amount and does not assume UZS. Buyer delivery details and free-text personal information are removed before raw payload persistence; names/source text are also scrubbed for email and Uzbek phone patterns.


Connection creation re-checks that the selected numeric shop ID is present in the token's `GET /v1/shops` response. Only read-only methods are implemented. There are no price, inventory, order-status, invoice-create, return-create, or other seller mutation endpoints.


### Seller onboarding — each user supplies their own Uzum key

Uzum credentials are **not** an application-wide secret and are never requested from the SavdoPilot owner during development. Each seller connects their own shop after registering and signing in:

1. In Sellway, open the current workspace's **Marketplace connections → Uzum Market → Connect shop**.
2. Open the seller's own [Uzum Seller cabinet](https://seller.uzum.uz/) in a separate tab and sign in as the shop owner or an authorized user.
3. In the cabinet, open **My Profile / Мой профиль → API keys / Ключи API** (the exact menu placement can change), then choose **Create key / Создать ключ**. Select only the shop(s) this SavdoPilot workspace should access. Choose **read-only / Только чтение** access when the cabinet offers permission choices; Sellway's Uzum integration is read-only and does not need edit permissions. Copy the key immediately; the full value may only be shown once.
4. Return to the private SavdoPilot connection form, paste the key, and press **Find my shops**. SavdoPilot calls the documented `GET /v1/shops` endpoint and displays only shops that this key can access.
5. Select the correct shop and save. The token is encrypted at rest, omitted from API responses and logs, and never placed in queued-job payloads. Each permitted shop is connected separately.

Official reference: [Uzum Seller OpenAPI Swagger](https://api-seller.uzum.uz/api/seller-openapi/swagger/swagger-ui/swagger-ui/index.html). It documents the `Authorization: API_TOKEN` header (no `Bearer` prefix) and the `GET /v1/shops` discovery call.

Security behavior:

- Discovery validates access but does not persist the submitted token.
- Saving validates that the selected numeric shop ID appears in the key's own `/v1/shops` response.
- The app only implements read requests for the seller integration; it does not change prices, listings, order status or stock in Uzum.
- Do not send the key in email, Telegram, screenshots or ChatGPT messages. Paste it only into the authenticated SavdoPilot connection form.
- To revoke access, revoke/delete the API key in the Uzum Seller cabinet. Removing the connection in SavdoPilot only removes the local encrypted copy; it does not revoke the Uzum-side key.

If a key fails, the user-facing response distinguishes an invalid key (401), insufficient shop permissions (403) and a temporary upstream rate limit (429).


## Environment variables

See `.env.example`. Important values:

- `SANCTUM_TOKEN_EXPIRATION=10080` (7 days)
- `SANCTUM_TOKEN_PREFIX=swp_`
- `FRONTEND_URL=http://localhost:4173`
- `FRONTEND_ORIGINS=http://localhost:4173`
- `GOOGLE_CLIENT_ID` — public Google OAuth Web client ID; backend token audience.
- Frontend `VITE_GOOGLE_CLIENT_ID` — same public client ID; never place a Google client secret in the frontend.
- `UZUM_SELLER_BASE_URL=https://api-seller.uzum.uz/api/seller-openapi`

Never add a real API token to `.env.example`, source files, React/Vite variables (`VITE_*`) or Git. Local `.env` and `.env.local` are ignored.

## Tests and quality checks

```powershell
 # PHPUnit uses an isolated in-memory SQLite database. Never reset staging.
php artisan test
php vendor/bin/pint --test
php artisan route:list --path=api
php artisan schedule:list
```

Feature tests cover Google ID token signature/audience/nonce validation, pending-token authorization, Telegram one-time codes and attempt limits, logout token revocation, cross-tenant access denial, role enforcement, encrypted seller-token storage/non-exposure, raw Uzum Authorization header, zero-based/comma-separated Uzum query parameters, and idempotent raw page snapshots.

## Production checklist (not yet configured)

1. PostgreSQL, Redis, queue workers, scheduler, HTTPS, monitoring, backups and deployment secrets.
2. Configure frontend CORS origins to the exact production domains and complete Google OAuth publishing/verification before making sign-in public beyond configured test users.
3. Configure the canonical `APP_URL` and trusted reverse-proxy ranges so Telegram webhook URLs use the correct public HTTPS API host.
4. Set Laravel APP_KEY securely; plan encrypted-token key rotation before changing it. Store the existing Telegram bot token and Google Client ID on the backend; never store bot tokens in Vite variables.
5. Add status-specific order sync if full FBS/DBS order lifecycle coverage is required.
6. Add invitation/member management, billing/plan limits, retention/export workflows and production end-to-end tests.

## Security boundaries

No real Uzum API key, seller account data, customer data or order export is included in this repository. API token values are not included in queue payloads, logs, resources or this ZIP. Do not commit `.env`, SQLite production databases, backups or secrets.

## Gemini AI Analyst privacy and consent

Gemini AI is **disabled by default**: `GEMINI_ENABLED=false`. Setting a server-side API key alone does not enable data transfer.

The Free Gemini API tier is an Unpaid Service under Google's Additional Terms. Google may use prompts and responses to improve products and may have human reviewers process that content. Google explicitly says not to submit sensitive, confidential, or personal information to Unpaid Services. The terms also require users to be at least 18. See the [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms) and [pricing/data-use page](https://ai.google.dev/gemini-api/docs/pricing).

For that reason, SavdoPilot requires all of the following before an AI request can leave the server:

1. A server operator explicitly enables `GEMINI_ENABLED=true`.
2. The current workspace owner reads the disclosure and accepts the current `GEMINI_TERMS_VERSION`.
3. The owner explicitly confirms they are at least 18 years old.
4. The owner explicitly confirms that the data is demo or otherwise non-confidential.
5. The workspace has an AI-enabled plan and remaining monthly usage.

Consent API (owner only for writes):

- `GET /api/analytics/ai-consent` — read the disclosure and current consent state
- `POST /api/analytics/ai-consent` — accept, with `accepted=true` and `non_confidential_data_confirmed=true`
- `DELETE /api/analytics/ai-consent` — revoke consent immediately

Consent is scoped to one workspace, versioned, timestamped, and recorded in the audit log. A future terms-version change invalidates the old consent automatically. The customer-data sanitizer strips delivery information from persisted raw Uzum records and API record responses, and the AI prompt excludes buyer personal data. The workspace's sales and stock metrics are still sent to Google when AI is enabled and consented, so the free API tier must only be used with demo or non-confidential data. Do not enable it for confidential seller reports. A Google consumer/Gemini subscription does not by itself establish that the API is on a paid API tier.

## Telegram account verification bot

The Telegram bot is part of the Laravel API and uses an **incoming Telegram webhook**. It is not a separate polling daemon and does not send unsolicited messages.

### User flow

1. When OTP is required after sign-in, the API includes a private Telegram deep link when both the bot token and username are configured and the account has not linked Telegram yet.
2. The user opens the link and presses **Start** in the bot's private chat.
3. The webhook validates Telegram's secret header, consumes the short-lived one-time token and links the Telegram user ID to the SavdoPilot account.
4. `/status` checks the link; `/help` lists supported bot commands.
5. The user requests a six-digit one-time login code through `POST /api/auth/telegram/send-code` and submits it to `POST /api/auth/telegram/verify-code`. The API exposes `GET /api/auth/telegram/status`, `POST /api/auth/telegram/link`, and `DELETE /api/auth/telegram/link` as well.

The deep-link payload is generated from 32 cryptographically random bytes. Only its SHA-256 hash is stored, and the link expires after 15 minutes. A Telegram identity cannot be attached to multiple SavdoPilot users. The webhook route is protected with `X-Telegram-Bot-Api-Secret-Token`; duplicate Telegram update IDs are deduplicated.

### Configure Telegram

1. Create a bot with Telegram's official `@BotFather` and copy its bot token.
2. On the Render service, set `TELEGRAM_BOT_TOKEN` to that token and `TELEGRAM_BOT_USERNAME` to the bot username without the leading `@`.
3. Generate a 64-character URL-safe webhook secret, e.g. with `php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"`, and set it as `TELEGRAM_WEBHOOK_SECRET`.
4. Set `TELEGRAM_REQUIRE_VERIFICATION=true` only after the webhook and bot credentials are configured. It defaults to false so an unconfigured bot cannot lock users out.
5. Deploy/restart the service. The container startup runs `php artisan telegram:webhook:set` and registers `https://<Render-service>/api/telegram/webhook`.

Never put the Telegram token in Git, frontend variables, chat messages, or source code. Add it only as a secret environment value in Render.

### Render: one container for web + bot + background work

`Dockerfile`, `docker/` and `render.yaml` define one Render Docker Web Service containing Nginx/PHP-FPM, Laravel's Telegram webhook, the database queue worker, and Laravel scheduler under Supervisor. No separate Telegram polling process is required.

## Staging Blueprint

The current `render.yaml` defines an isolated `sellway/staging` environment with a Free Docker web service and a Free PostgreSQL database in Singapore. The database's private connection string is wired to Laravel's `DB_URL`; its IP allowlist is empty so it is not directly reachable from public IP addresses. It is not necessary to copy a database URL manually.

**Free Postgres is temporary test storage only:** it is limited to 1 GB, has no backups, and expires 30 days after creation (followed by a 14-day grace period before deletion). Free web services spin down after 15 minutes of inactivity. Do not store real seller/customer or production business data in this staging database. Production requires a persistent database with backups and an always-on web service.

The staging Blueprint generates `APP_KEY_GENERATED` as a base64-encoded 256-bit secret in Render; `config/app.php` adds Laravel's required `base64:` prefix at runtime. No app key needs to be copied into Git or chat.

For local development, `FRONTEND_URL` and `FRONTEND_ORIGINS` use `http://localhost:4173`. Before browser end-to-end tests against Vercel, add the exact HTTPS preview origin to both Render values. The local-only default intentionally does not open CORS to arbitrary sites.

- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and `TELEGRAM_WEBHOOK_SECRET` remain unconfigured; enable `TELEGRAM_REQUIRE_VERIFICATION` only after webhook verification succeeds.
- Configure SMTP for email signup and recovery before staging acceptance. Test delivery to a dedicated test inbox.
- Keep `GEMINI_ENABLED=false` until the owner intentionally configures the API key and reviews the data-processing consent.

The repository now contains both parts: the Laravel API at the root and the React/Vite dashboard under `frontend/`. The Render Blueprint deploys the Laravel API; Vercel should build the `frontend/` root as a separate static site.

See [docs/STAGING-DEPLOYMENT-CHECKLIST.md](docs/STAGING-DEPLOYMENT-CHECKLIST.md) for the end-to-end staging and production release gates.

### Render Free sleep behavior

Render Free Web Services can spin down after 15 minutes without inbound traffic. The first real request/webhook wakes the service and can incur a cold start. This webhook-based bot wakes the API when Telegram actually delivers an update. It deliberately does not send random Telegram messages or artificial network pings to keep a free service awake. Continuous, low-latency bot delivery requires an always-on paid Web Service/worker and a persistent database.
