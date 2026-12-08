# Sellway Pro — React/Vite frontend

Independent React/Vite frontend for the Sellway seller dashboard. The interface remains usable in demo mode, and can connect to the separate Laravel API when `VITE_API_BASE_URL` is configured.

## Features

- Uzbek landing page and responsive dashboard
- Login and registration forms connected to the Sellway Laravel API when configured
- Session token and selected workspace held in browser `sessionStorage`
- Email and Telegram verification screens, plus a Telegram integration card for status, one-time link generation and unlinking
- Authenticated settings for profile, workspace selection, read-only team membership, configured plan catalogue, subscription details and manual card-transfer payment requests
- Analytics dashboard for Uzum finance, products, stock, exports and optional Gemini analysis
- Uzum Seller integration flow: discover the shops accessible to an API key, choose a shop, save the read-only connection, test it and queue synchronization
- Dashboard modules for products, orders, finance, marketing, reviews, reports, tasks, integrations and support
- Local demo interactions for modules that are not yet connected to backend endpoints
- Light/dark themes and responsive layout

## Local setup

Requirements: Node.js 20+.

PowerShell:

```powershell
npm.cmd install
Copy-Item .env.example .env.local
# Set VITE_API_BASE_URL in .env.local when a backend URL is available.
npm.cmd run dev
```

The Vite server starts at `http://localhost:4173`.

## Backend connection

Set `VITE_API_BASE_URL` to the public base URL of the Laravel API, without the trailing `/api` path. For example:

```env
VITE_API_BASE_URL=https://your-sellway-api.onrender.com
```

The frontend appends `/api` to this value.

The browser login flow stores the Laravel Sanctum token and the currently selected workspace ID in `sessionStorage`. The Settings page can switch between workspaces belonging to the authenticated user. Workspace-scoped API requests send:

- `Authorization: Bearer <token>`
- `X-Workspace-ID: <workspace id>`

For Uzum integration, the user enters their own seller API key in the Integrations page. The frontend sends it to the backend over HTTPS for shop discovery and connection creation. The frontend does not persist the seller key in localStorage or sessionStorage; the backend is responsible for encrypting it at rest.

The Laravel backend is maintained in the private GitHub repository `abdulloh042006-debug/Sellway-Pro`. Its current analytics, Gmail API mailer and manual-payment work is on `feature/analytics-gemini` / PR #1 (still Draft). Render staging's next deployment is configured to use the existing Neon PostgreSQL database. Real email requires Gmail API OAuth; Telegram requires the existing bot's token, username and webhook secret to be configured server-side.

Gemini is disabled by default on the backend. Do not enable it until the API billing mode, model availability, and workspace consent notice are confirmed.

## Vercel deployment

This project uses Vite and builds to `dist/`.

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_BASE_URL` (set after the backend has a stable HTTPS URL)

The included `vercel.json` rewrites application routes to `index.html`, so React Router paths such as `/dashboard/analytics` work when opened directly.

## Build and tests

```powershell
npm.cmd run build
npm.cmd run test:ui
```

Latest local verification on 2026-12-08:
- Production build: successful
- UI smoke tests: 45 passed, 0 failed (route, demo-state, synthetic authenticated API and manual card-transfer flows)
- High-severity dependency audit: 0 vulnerabilities
- Dashboard routes are lazy-loaded; the main JavaScript entry is approximately 303 kB, with charting code split into a separate chunk.

Vite currently reports no oversized main-entry bundle warning. The separately loaded charting chunk is approximately 414 kB and is only fetched when chart-heavy dashboard views are needed.

## Important boundaries

This frontend does not contain the Laravel user database, marketplace credentials, private Sellway server code or live Uzum data. Until the backend URL and required server settings are configured, dashboard demo modules continue to show sample/local data. Never commit `.env.local`, API keys, cookies, real customer data or live marketplace exports.
