# Sellway Pro backend architecture

## Scope

Laravel 13 / PHP 8.5 JSON API. The React/Vite dashboard remains a separate frontend. Local development uses SQLite; production should use PostgreSQL, a persistent queue backend, Redis cache/locks, HTTPS, and a secrets manager or encrypted environment variables.

## Authentication

- Laravel Sanctum personal access tokens; send as `Authorization: Bearer <SANCTUM_TOKEN>` from the frontend.
- Registration creates a user, a workspace and an `owner` membership.
- Email verification and password reset use Laravel notifications/password broker. The signed verification URL works without an existing bearer token. Reset links go to the configured frontend `FRONTEND_URL`.
- Password reset revokes all existing Sanctum tokens and rotates the remember token. Logout revokes only the current token.
- Unknown and existing email addresses receive the same forgot-password response, avoiding account enumeration.
- Expired Sanctum tokens and password-reset tokens are pruned by scheduled commands.
- Configure the canonical `APP_URL` and trusted proxy ranges in production so signed URL host/scheme validation remains correct behind a load balancer.

## Multi-tenant isolation

Every workspace-scoped request requires `X-Workspace-ID`. `ResolveCurrentWorkspace` resolves it only through the authenticated user's membership. Controllers query through the current workspace relation, never by globally binding a workspace-owned record. Policies are applied on connection and member actions.

Roles:

- owner: full workspace administration
- admin: connection and member administration
- operator: trigger marketplace synchronization
- analyst: read-only workspace access

When adding a new endpoint, require workspace middleware and query all rows from the resolved workspace.

## Uzum Seller

Base URL: `https://api-seller.uzum.uz/api/seller-openapi`.

Send the API token exactly in `Authorization: <API_TOKEN>` (no Bearer prefix). The key is encrypted in the `marketplace_connections.api_token` column using Laravel's `encrypted` cast. It is hidden from JSON serialization and never sent to the browser.

Current read-only endpoints and response envelopes from the live OpenAPI specification:

| Resource | Method and path | Query / response |
|---|---|---|
| Shop discovery | GET `/v1/shops` | root array of `{id,name}` |
| Products | GET `/v1/product/shop/{shopId}` | page (0-based), size; `productList[]`, `totalProductsAmount` |
| FBS/DBS stocks | GET `/v3/fbs/sku/stocks` | page (0-based), size 1–100; `payload.skuAmountList[]` |
| FBS/DBS orders | GET `/v2/fbs/orders` | required `shopIds=12345,67890`, page (0-based), size max 50; `payload.orders[]`, `payload.totalAmount` |
| Finance orders | GET `/v1/finance/orders` | required comma-separated `shopIds`, page (0-based), size; `orderItems[]`, `totalElements` |
| Finance expenses | GET `/v1/finance/expenses` | required comma-separated `shopIds`, page (0-based), size; `payload.payments[]` |

The FBS/DBS orders endpoint defaults to `status=CREATED`. This initial sync explicitly retrieves newly created orders only; it does not claim to provide the full status lifecycle. Add one read-only job per documented status to cover completed, cancelled, returned and other states.

No price, inventory, order status, invoice, or return mutation endpoints are implemented.

## Queue and scheduled sync

Run queue workers on the `integrations` queue. Jobs serialize only connection/run IDs, reload the encrypted token from the database at runtime, use overlap locks, retry transient failures with backoff, honor `Retry-After` for HTTP 429, and log only safe identifiers/error codes. Page snapshots use deterministic per-connection/resource/page keys so re-fetches replace rather than duplicate data. A scheduler queues read-only resource syncs every 15 minutes. Configure one scheduler instance with shared cache locks in production.

Pagination is zero-indexed. The inspector maps only the response collections/counts documented above; unknown response shapes become `needs_mapping` rather than guessed parsing. Finance expenses and stocks expose arrays without total counts; a full page triggers a possible next-page check and a short/empty page ends the scan. A max-page limit prevents infinite loops; reaching it is recorded as `partial` / `page_limit_reached`, while unknown schema is `needs_mapping`. The scheduled job skips both states until an operator or schema update resumes the resource.

## API routes

- POST `/api/auth/register`, POST `/api/auth/login`
- GET `/api/auth/me`, POST `/api/auth/logout`
- POST `/api/auth/forgot-password`, POST `/api/auth/reset-password`
- POST `/api/auth/email/verification-notification`, GET `/api/auth/email/verify/{id}/{hash}`
- GET/POST `/api/workspaces`, GET `/api/workspace/members`
- POST `/api/marketplaces/uzum/discover` (tests a token without storing it)
- GET/POST `/api/connections`, POST `/api/connections/{id}/test`, POST `/api/connections/{id}/sync`, DELETE `/api/connections/{id}`
- GET `/api/sync-runs`, GET `/api/records/{resource}`

## Security checklist

- Never log `Authorization`, API token, password, raw headers or upstream error bodies.
- Never commit `.env`, `.env.local`, tokens, backups or production data.
- Rotate `APP_KEY` only with an explicit encrypted-data key-rotation plan; existing encrypted API tokens become unreadable otherwise.
- Use HTTPS, HSTS, secure headers, short-lived user tokens, rate limits, token pruning and a secrets manager.
- Keep the backend server-side; the frontend receives neither Uzum credentials nor decrypted tokens.
- Audit connection create/test/delete and sync queue events with an explicit allowlist of safe properties.
- Review PostgreSQL backups, retention/deletion, tenant export/deletion and incident response before public launch.

## TODO before production

1. Add status-specific FBS/DBS order sync if the UI requires the full order lifecycle; current sync defaults to `CREATED`.
2. Configure email delivery, PostgreSQL, Redis, queue workers, scheduler, monitoring, backup and key rotation.
3. Add invitation/member CRUD, billing/plan limits, webhook verification only if supported, and end-to-end frontend integration tests.
4. Run a live connection test with an authorized seller key and record sanitized response fixtures; no real token or seller data is included in this repo.

## Telegram account verification

The bot runs inside the Laravel web service as an incoming webhook (not a separate polling daemon).

- `POST /api/telegram/webhook` is unauthenticated at the Sanctum level but validates `X-Telegram-Bot-Api-Secret-Token` before handling updates.
- Signup and authenticated `POST /api/auth/telegram/link` can issue 15-minute Telegram deep links. A 32-byte cryptographically random payload is sent to Telegram; only a SHA-256 hash is stored in `telegram_link_tokens`.
- `telegram_accounts` enforces one Telegram account per Sellway user and globally unique Telegram user/chat IDs.
- Webhook updates are deduplicated in `telegram_webhook_updates`. The handler only processes private chats and known bot commands; it does not send unsolicited messages.
- `/start <payload>` links the account, `/status` reports link state, and `/help` describes the commands.
- `GET/POST/DELETE /api/auth/telegram/status|link` are Sanctum-protected. `TELEGRAM_REQUIRE_VERIFICATION=true` can gate workspace-scoped endpoints; default false prevents an unconfigured bot from blocking users.
- `php artisan telegram:webhook:set` registers the webhook at `APP_URL/api/telegram/webhook` using HTTPS and a URL-safe secret. The Render container entrypoint runs this once per service start when all bot secrets are present.
- `telegram:prune-links` deletes expired link tokens and old webhook update IDs daily.

Do not use scheduled random chat messages or synthetic keepalive traffic to bypass Render Free spin-down. A real inbound Telegram webhook wakes the web service; continuous availability requires an always-on plan.
