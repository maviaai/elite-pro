# Elite Pro Trading · December 2026 test release

The branch keeps React, TanStack Start, Better Auth, PostgreSQL, Lightweight Charts and Vercel. Production uses Supabase Postgres. Test deployments without a database use temporary PGlite. Accounts and saved work can disappear after a cold start or when another instance serves the request.

## Audit and test sequence

1. Email accounts and session cookies already existed. Test a disposable account, reload, enable the authenticator under Settings, save recovery codes privately and sign in again. Delete only the test account. Verification and reset delivery need a verified sender. Google and X require direct provider credentials and matching callback URLs. Check hosted rate limits with a staging database.
2. The chart previously shared browser keys across accounts. New settings and drawings save against the server session. Old shared keys are ignored because ownership cannot be determined. Switch symbols, draw, reload and check isolation with another user. Verify feed labels during disconnects. Binance streams use USDT pairs. Public Yahoo snapshots may be delayed. Gold is a futures proxy. Confirm redistribution rights before public launch.
3. Add two symbols to a list, move one up and reload. Apply daily filters. Save an RSI alert. Page checks previously ran once. Now they refresh every 30 seconds. The optional email worker requires a verified email, explicit opt-in, Resend, a secret and an external scheduler calling GET /api/alert-check with an Authorization Bearer header. Keep ALERT_SCHEDULER_ENABLED off until ready. No push delivery.
4. Paper trading supports long-only USD practice on Tesla, Bitcoin and Ether. It checks observed snapshots on requests while the desk is open. Check cash, exits, cancellation and P/L. No fees, leverage, partial fills or continuous execution. The practice book supports 500 orders.
5. Test Free, Premium and Pro limits at 10, 50 and 200 alerts. Limits are provisional. No billing or receipt verification. The inbox administration controls require an allowlisted verified user ID with two-factor enabled. They cover the latest 100 users, session revocation, plan grants, a shared notice and the latest failed page per account. The Markets assistant explains daily RSI and price distance from a moving average using historical nearest neighbors. It does not provide conversational advice.

## Before production

- Validate a backup restore and migration rehearsal on a separate staging database. Apply the pending numbered SQL migrations through 0010 in order before switching production traffic. Keep a stable, private Better Auth secret for encrypted credentials and TOTP.
- Verify sender delivery, OAuth callbacks, session expiry, WebSocket availability by region and licensed data coverage. Test Android and iOS devices and production error monitoring.
- Complete payment and notification integrations, legal review, retention policies and operator contact information before public release.

Run npm test, npm run build and npm run typecheck. Browser checks on a 360-pixel Chromium viewport do not establish real-device performance.
