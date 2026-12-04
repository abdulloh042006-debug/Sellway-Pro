# Sellway Pro — Laravel API backend

Laravel 13 / PHP 8.5 JSON API for a separate React/Vite Sellway-style marketplace dashboard.

## Stack

- Laravel 13, PHP 8.5
- Laravel Sanctum bearer tokens (7-day default expiry)
- SQLite for local development; PostgreSQL recommended for production
- Database queue locally; Redis-backed queue/cache/locks in production
- Separate React/Vite frontend; no marketplace credentials are sent to the browser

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

The API is available at `http://127.0.0.1:8000/api`. Email delivery uses the log mailer in local mode; verification URLs appear in the Laravel log until an SMTP/provider is configured.

## Queue and scheduler

In separate terminals:

```powershell
php artisan queue:work --queue=integrations,default --tries=8
php artisan schedule:work
```

Scheduled read-only Uzum sync is queued every 15 minutes. Production needs a persistent queue, Redis/shared cache locks, a supervised worker and exactly one scheduler.

## Authentication

- `POST /api/auth/register` — creates a user + owner workspace
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout` — revokes only the current Sanctum token
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `POST /api/auth/email/verification-notification`
- `GET /api/auth/email/verify/{id}/{hash}` — signed, expiring email link; no bearer token needed

Send the Sellway API's Sanctum access token as `Authorization: Bearer <token>`. Workspace-scoped routes additionally require `X-Workspace-ID`. The workspace must be a membership of the authenticated user.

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
| FBS/DBS stocks | `GET /v3/fbs/sku/stocks` | `page` (0-based), `size` 1–100; response `payload.skuAmountList[]`; no shopIds parameter |
| FBS/DBS orders | `GET /v2/fbs/orders` | Required `shopIds` as comma-separated values, `page` (0-based), `size` (max 50); response `payload.orders[]`, `payload.totalAmount` |
| Finance orders | `GET /v1/finance/orders` | Required comma-separated `shopIds`, `page` (0-based), `size`; response `orderItems[]`, `totalElements` |
| Finance expenses | `GET /v1/finance/expenses` | Required comma-separated `shopIds`, `page` (0-based), `size`; response `payload.payments[]` |

The FBS/DBS order endpoint defaults to status `CREATED`; the current automated sync intentionally fetches that status only. Fetching the full order lifecycle requires scheduling separate status-specific read requests; it is not silently assumed.

The sync worker stores the complete response envelope as opaque JSON page snapshots with deterministic `page:N` keys. The pagination inspector uses the documented arrays/counts above. Finance expenses and stocks do not expose total counts in their response schema, so a full page triggers one further request; an empty/short page ends the scan. A page cap prevents unbounded loops; reaching the cap marks the run partial (`page_limit_reached`), while an unrecognized response shape is separately marked `needs_mapping`.

Routes:

- `POST /api/marketplaces/uzum/discover` — test a key and enumerate its accessible shops without storing the key
- `GET/POST /api/connections`
- `POST /api/connections/{id}/test`
- `POST /api/connections/{id}/sync`
- `DELETE /api/connections/{id}`
- `GET /api/sync-runs`
- `GET /api/records/{resource}`

Connection creation re-checks that the selected numeric shop ID is present in the token's `GET /v1/shops` response. Only read-only methods are implemented. There are no price, inventory, order-status, invoice-create, return-create, or other seller mutation endpoints.

## Environment variables

See `.env.example`. Important values:

- `SANCTUM_TOKEN_EXPIRATION=10080` (7 days)
- `SANCTUM_TOKEN_PREFIX=swp_`
- `FRONTEND_URL=http://localhost:5173`
- `FRONTEND_ORIGINS=http://localhost:5173`
- `UZUM_SELLER_BASE_URL=https://api-seller.uzum.uz/api/seller-openapi`

Never add a real API token to `.env.example`, source files, React/Vite variables (`VITE_*`) or Git. Local `.env` and `.env.local` are ignored.

## Tests and quality checks

```powershell
php artisan migrate:fresh --force
php artisan test
php vendor/bin/pint --test
php artisan route:list --path=api
php artisan schedule:list
```

Feature tests cover registration, login/logout (including another device's token remaining valid), signed email verification, generic password-reset responses, reset token revocation, cross-tenant access denial, role enforcement, encrypted token storage/non-exposure, raw Uzum Authorization header, zero-based/comma-separated Uzum query parameters, and idempotent raw page snapshots.

## Production checklist (not yet configured)

1. PostgreSQL, Redis, queue workers, scheduler, HTTPS, SMTP, monitoring, backups and deployment secrets.
2. Configure frontend CORS origins to the exact production domains.
3. Configure the canonical `APP_URL` and trusted reverse-proxy ranges so signed verification links use the same host/scheme as the production API.
4. Set Laravel APP_KEY securely; plan encrypted-token key rotation before changing it.
5. Add status-specific order sync if full FBS/DBS order lifecycle coverage is required.
6. Add invitation/member management, billing/plan limits, retention/export workflows and production end-to-end tests.

## Security boundaries

No real Uzum API key, seller account data, customer data or order export is included in this repository. API token values are not included in queue payloads, logs, resources or this ZIP. Do not commit `.env`, SQLite production databases, backups or secrets.
