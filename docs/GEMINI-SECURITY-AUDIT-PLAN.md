# Release gate: independent Gemini security audit

**Do not forget this stage.** After the Sellway Pro build is complete, deployed to a staging/preview URL, and stable, give Gemini both the source repository/archive and the public staging URL for a separate internal + external security review.

## Scope and permission

Only test infrastructure owned by this project or explicitly authorized by the project owner:
- the Sellway Pro source repository and its own dependencies/configuration
- the exact Render staging API hostname
- the exact Vercel preview hostname for this project's frontend
- dedicated test accounts and synthetic records

Do not test unrelated production systems, third-party marketplace infrastructure, other Vercel/Render tenants, or real seller/customer data. No denial-of-service, destructive data edits, persistence/backdoors, credential stuffing, or exfiltration. Use read-only and non-destructive probes unless a specific test account and reversible test case are approved.

## Internal source review

Ask Gemini to inspect:
- auth, registration, login, password reset, email verification, token lifetime/revocation
- workspace/tenant isolation and all role boundaries
- Telegram Bot webhook, short-lived one-time verification tokens and replay handling
- Uzum adapter read-only behavior, credential storage, logs and pagination
- database migrations, queue/scheduler, environment variables, secrets, CORS and rate limiting
- Docker/Render deployment settings, Vercel build settings, dependency vulnerabilities and CI pipeline
- frontend API calls, XSS/CSRF/CSP, error handling, exposed source maps and accidental secrets

Require exact file paths, evidence, severity, reproducible safe steps and minimal patch suggestions. Separate confirmed findings from speculative hardening ideas.

## External staging review

Give Gemini only the approved staging URL(s) and test accounts. Ask for:
- TLS, redirects, security headers, cookie/token handling and CORS
- public route/API inventory and access-control checks
- unauthenticated and authenticated endpoint behavior
- tenant/role isolation using only synthetic test accounts
- input validation, upload handling (if present), rate limits and error disclosure
- dependency/build artifacts and exposed debug/admin surfaces

No load testing or destructive exploitation. Stop on any unexpected access to data outside the test tenant.

## Closeout

1. Record each finding with severity, evidence and owner.
2. Fix confirmed High/Critical issues first.
3. Re-run automated tests and deployment smoke tests.
4. Ask Gemini to re-check only the fixed findings.
5. Save the final security report and unresolved-risk list before production launch.

## Current state

Not yet ready for Gemini's external URL-based test: Render account/project and Vercel frontend deployment are pending; the current Git repository contains the Laravel API and default Blade welcome page, not the separate React dashboard. Do not call this a completed pentest until both internal code review and approved staging checks are done.
