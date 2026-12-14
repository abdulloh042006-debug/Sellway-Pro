# Sellway analytics module

Sellway analytics is a paid module inside the existing Sellway workspace. It reuses the workspace's read-only Uzum Seller connection, raw marketplace page snapshots, and queue worker.

## API

- GET /api/plans — plans and add-ons.
- GET /api/subscription — current workspace tier and entitlements.
- GET /api/analytics/overview?from=YYYY-MM-DD&to=YYYY-MM-DD — sales, revenue, returns, fees, seller profit, stock summary, trends, top products, ABC/XYZ.
- GET /api/analytics/orders?from=YYYY-MM-DD&to=YYYY-MM-DD&q=...&status=... — workspace-scoped normalized finance order-item records with pagination; this is read-only finance data, not a shipment-management queue.
- GET /api/analytics/expenses?from=YYYY-MM-DD&to=YYYY-MM-DD&type=INCOME|OUTCOME — paginated seller payment records; the provider does not specify paymentPrice currency in the endpoint schema.
- GET /api/analytics/products?q=... — latest normalized SKU snapshots.
- GET /api/analytics/stock — low-stock and stock-cover view.
- GET /api/analytics/export?type=products|orders|stock|expenses — UTF-8 CSV exports (Excel compatible).
- GET /api/analytics/ai-consent — current workspace's Gemini data-use consent and notice.
- POST /api/analytics/ai-consent — workspace owner explicitly accepts the current notice.
- DELETE /api/analytics/ai-consent — workspace owner revokes AI data-use consent.
- POST /api/analytics/ai with {"question":"..."} — Gemini analysis of current workspace metrics.

All analytics routes use Sanctum, X-Workspace-ID, verified account, Telegram verification policy and workspace feature entitlement. The current workspace is resolved before every analytics query; client-supplied workspace IDs are never used as query filters.

## Data flow

1. The existing Uzum integration downloads seller pages and saves the original JSON envelope in marketplace_records.
2. The new UzumAnalyticsNormalizer maps finance order rows into analytics_order_items and product/SKU rows into analytics_product_snapshots.
3. AnalyticsDashboardService aggregates trends, unit/revenue totals, commissions, seller profit, stock cover and ABC/XYZ.
4. CSV exports stream in batches, so large stores do not need to load the full export into PHP memory.
5. GeminiAnalyticsService receives only the current workspace's aggregated metrics and the user's question.
6. Analytics AI calls are counted against a workspace-month quota; pending calls reserve quota before invoking Gemini.

Historical raw pages can be normalized after deployment:

    php artisan sellway:analytics-backfill
    php artisan sellway:analytics-backfill --workspace=123
    php artisan sellway:analytics-backfill --connection=456

## Pricing configuration

Initial suggested monthly prices (UZS), editable in config/sellway.php:

| Tier | Price/month | Capabilities |
|---|---:|---|
| Start | 100,000 | Core Sellway, one store |
| Start + Analytics | 150,000 | Start plus own-store analytics, 30-day history, 25 AI questions |
| Growth | 250,000 | Up to three stores, 90-day history, 100 AI questions, ABC/XYZ, stock alerts, exports |
| Business | 400,000 | Up to ten stores, 365-day history, 400 AI questions, advanced Gemini model |

Feature gates and the plan catalog are implemented. Payment provider checkout, signed payment callbacks and automated renewals are not implemented yet; a user cannot self-upgrade by editing a browser value.

## Gemini server configuration

Set these environment secrets on the backend service only:

- GEMINI_ENABLED=false until a production model, billing tier and privacy notice are confirmed
- GEMINI_API_KEY
- GEMINI_MODEL=gemini-4-hydrogen
- GEMINI_ADVANCED_MODEL=gemini-4-carbon
- GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta
- GEMINI_MAX_OUTPUT_TOKENS=1200
- GEMINI_TIMEOUT_SECONDS=40
- GEMINI_TERMS_VERSION=<versioned notice identifier>

Hydrogen is the default model for normal analysis. Business advanced analysis uses Gemini 4 Carbon. Google marks Gemini 4 Argon as deprecated and says API calls will route to Carbon rates from December 15, 2026; use Carbon directly to avoid a pricing surprise. Confirm current model availability and pricing before enabling production calls.

**Data-use warning:** Google's unpaid Gemini API quota may use submitted prompts and responses to improve Google products, and human reviewers may process them. Do not send sensitive, confidential, or personal information through unpaid quota. For production seller analytics, prefer a Cloud project with active billing: Google's terms say paid Gemini API prompts and responses are not used to improve its products. Paid API usage is billed separately. Keep AI disabled until the backend's billing mode and workspace consent notice match the actual account configuration.

## What remains for full market intelligence

Uzum Seller API provides the seller's own product/SKU and finance data. It is not a public competitor-sales feed. Competitor tracking, SEO rank histories and market-wide category estimates need a separate licensed data provider or an agreed public collection pipeline. Such numbers must carry provenance and be labelled as observed or estimated.

## Deployment requirements

For a stable analytics sync schedule, use PostgreSQL, a shared Redis cache/queue, one always-on web process, one queue worker for integrations and one scheduler. The scheduler must not run twice for the same deployment. The existing repository's Render blueprint currently defines a single Free Docker service; its live service and deployment must be inspected in the selected Render workspace before changing plans or resources.
