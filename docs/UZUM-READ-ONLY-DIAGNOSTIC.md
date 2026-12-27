# Uzum Seller — read-only API diagnostic

This command checks the stored Uzum Seller connection from the Laravel runtime that owns the encrypted API token. It does not require copying the API key to a terminal, chat, or local machine.

## Run from the staging runtime

After the branch is deployed and the staging database is migrated, open the Render Shell for the **staging** web service and run:

```bash
php artisan uzum:diagnose-connection 1
```

The ID is the internal `marketplace_connections.id`, not the Uzum shop ID. For the current BazarMix staging entry, it is `1`; the configured Uzum shop ID is `129332`.

## What it checks

1. `GET /v1/shops` using the stored token, sent as the raw `Authorization` header (without `Bearer `).
2. Whether the configured shop ID is present in the returned shops.
3. One read-only page from each resource: products, stocks, FBS orders, finance orders, and finance expenses.

The command prints only the result status, HTTP status/error code, top-level response keys and collection sizes. It never prints the API token or raw seller records. It does not insert/update records, trigger a sync job, change connection status, or update the sync cursor.

## Interpreting errors

- `invalid_api_token` / HTTP 401: check that the stored key is active and copied correctly in the Seller cabinet.
- `insufficient_permissions` / HTTP 403: check read permissions and access to shop 129332.
- `rate_limited` / HTTP 429: retry after the returned wait time; do not loop requests.
- `shop_not_accessible`: the key works but does not return the configured shop ID.
- `upstream_error`: inspect the staging log timestamp and HTTP status. Do not add the token or raw API response to a support ticket.

The diagnostic is a smoke test only. It does not prove that every page can be fully synchronized. Once it passes, run the regular read-only sync from Sellway and verify the resulting sync-run statuses and timestamps.

## API date note

The published FBS orders schema documents `dateFrom` and `dateTo` as Unix seconds. Sellway's sync window is held in milliseconds and the client converts these two values to seconds for `/v2/fbs/orders`. The published finance endpoint schemas expose integer date filters but do not state their time unit; those requests retain the existing milliseconds mapping until a live authenticated response verifies it.
