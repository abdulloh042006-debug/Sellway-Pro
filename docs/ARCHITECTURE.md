# Sellway Pro backend architecture

## Scope

Laravel 13 / PHP 8.5 JSON API. The React/Vite dashboard remains a separate frontend. Local development uses SQLite; production should use PostgreSQL, a persistent queue backend, Redis cache/locks, HTTPS, and a secrets manager or encrypted environment variables.

## Authentication

See README for email verification, recovery and independent Telegram OIDC. Bot linking and OIDC identity linking are separate operations.

- Laravel Sanctum personal access tokens; send as `Authorization: Bearer <SANCTUM_TOKEN>` from the frontend.
- Google Identity Services supplies the ID token. The API verifies its RS256 signature against Google's published keys, checks issuer/audience/expiry/verified email and a single-use five-minute nonce, then matches the provider subject or creates a user and ensures an owner workspace exists.
- The public OAuth Web Client ID is configured on the backend as `GOOGLE_CLIENT_ID` and on the frontend as `VITE_GOOGLE_CLIENT_ID`. No Gmail API scope, refresh token, client secret or outgoing email is part of this login flow.
- When TELEGRAM_REQUIRE_VERIFICATION=true, new sessions receive a Sanctum token with only `telegram:pending` ability. The auth cutover migration also downgrades every previously issued user token to pending so old sessions cannot bypass the new flow. Workspace routes use `telegram.verified` middleware and deny access until a six-digit Telegram code is verified. Pending `/auth/me` and Telegram-status responses omit workspace details and linked Telegram profile fields until OTP succeeds.
- Login codes are random, hashed at rest, single-use, expire after five minutes and allow at most five attempts. On success, the current token is upgraded to `*`; unlinking the bot downgrades the token only when OTP is required.
- Logout revokes only the current Sanctum token. Configure canonical `APP_URL`, CORS origins and trusted proxy settings for the frontend host and API.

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

- GET `/api/auth/google/nonce`, POST `/api/auth/google`
- GET `/api/auth/me`, POST `/api/auth/logout`
- GET `/api/auth/telegram/status`, POST/DELETE `/api/auth/telegram/link`
- POST `/api/auth/telegram/send-code`, POST `/api/auth/telegram/verify-code`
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
2. Configure Google OAuth External app publishing/verification, existing Telegram bot secrets, PostgreSQL, Redis, queue workers, scheduler, monitoring, backup and key rotation.
3. Add invitation/member CRUD, billing/plan limits, webhook verification only if supported, and end-to-end frontend integration tests.
4. Run a live connection test with an authorized seller key and record sanitized response fixtures; no real token or seller data is included in this repo.

## Telegram account verification

The bot runs inside the Laravel web service as an incoming webhook (not a separate polling daemon).

- `POST /api/telegram/webhook` is unauthenticated at the Sanctum level but validates `X-Telegram-Bot-Api-Secret-Token` before handling updates.
- After Google login, an authenticated `POST /api/auth/telegram/link` can issue a 15-minute deep link for users who have not linked Telegram yet. A 32-byte cryptographically random payload is sent to Telegram; only its SHA-256 hash is stored in `telegram_link_tokens`.
- `telegram_accounts` enforces one Telegram account per Sellway user and globally unique Telegram user/chat IDs.
- Webhook updates are deduplicated in `telegram_webhook_updates`. The handler only processes private chats and known bot commands; it does not send unsolicited messages.
- `/start <payload>` links the account, `/status` reports link state, and `/help` describes the commands.
- After linking, when OTP is required, login sends a six-digit OTP using the bot's private chat. The hashed code/challenge is stored in `telegram_login_challenges`, expires after five minutes and permits at most five attempts. Successful verification upgrades the current pending Sanctum token to `*`.
- `GET/POST/DELETE /api/auth/telegram/status|link`, `POST /api/auth/telegram/send-code` and `POST /api/auth/telegram/verify-code` are Sanctum-protected. Pending sessions may only access auth/Telegram endpoints until the OTP is verified.
- `php artisan telegram:webhook:set` registers the webhook at `APP_URL/api/telegram/webhook` using HTTPS and a URL-safe secret.
- `telegram:prune-links` deletes expired link tokens, expired/old login challenges and old webhook update IDs daily.

Do not use scheduled random chat messages or synthetic keepalive traffic to bypass Render Free spin-down. A real inbound Telegram webhook wakes the web service; continuous availability requires an always-on plan.
