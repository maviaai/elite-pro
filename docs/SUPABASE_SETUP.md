# Supabase setup for Elite-Pro

Elite-Pro uses Supabase as its PostgreSQL host. The application keeps its existing
Better Auth identity/session system; it does **not** switch to Supabase Auth.
This preserves the app's existing text user IDs and avoids mixing them with the
UUID-based Supabase Auth tables in `public`.

## Database layout

- Existing Supabase tables in `public` are left untouched.
- Elite-Pro's existing application tables and Better Auth tables live in the
  private `elite_app` schema.
- The schema is not intended to be exposed through the Supabase Data API.
- The application authenticates requests on the server and scopes each user's
  records by the verified Better Auth user ID.

## Vercel environment

In the Vercel project settings, add these variables to both Production and
Preview environments as appropriate:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase **Session pooler** connection string, port `5432`, with `sslmode=require` |
| `BETTER_AUTH_URL` | The deployed Elite-Pro origin, for example `https://your-domain.example` |
| `BETTER_AUTH_SECRET` | A new high-entropy secret generated and stored in a password manager |
| `VITE_AUTH_ENABLED` | `true` |

If federated sign-in is enabled for this deployment, also configure the
per-application `GROK_AUTH_ISSUER`, `GROK_AUTH_CLIENT_ID`, and
`GROK_AUTH_CLIENT_SECRET` values supplied by that authentication provider.
Do not reuse preview-only credentials for a production deployment.

Do not paste database passwords, auth secrets, or provider secrets into source
files, commits, issue comments, or chat. Do not expose database credentials,
service-role keys, or secret API keys in browser-visible variables.

## Why Session pooler?

The current server database adapter and Better Auth use a persistent schema
`search_path`. Supabase's transaction pooler resets session-level state between
transactions, so use the Session pooler for this implementation. Keep the
connection string's SSL mode set to `require`.

## Migration behavior

The deploy-time migration runner creates `elite_app`, sets its schema path,
and applies the repository's ordered SQL migrations. It records each applied
migration in `elite_app._migrations`. The local PGLite fallback creates the
same schema and applies the same migration files.

## Scope

This storage integration is for chart preferences, watchlists, alerts, notes,
community content, and other educational or simulated features. It does not add
brokerage connections or real-money order execution.
