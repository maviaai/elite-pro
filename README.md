# Elite Pro — Trading desk

A responsive market research workspace built with TanStack Start, React and PostgreSQL. It provides quotes/charts, watchlists, news, price targets, trade notes and account preferences. It does not execute trades. Price data may be delayed or unavailable.

## Local development

Use Node.js 24+ and the committed lockfile.

```sh
npm ci
npm test
npm run typecheck
npm run dev
```

The local database is an isolated, in-memory PGLite instance unless a dedicated development `DATABASE_URL` is provided. Do not use production credentials to test locally. For a local user session, set `VITE_AUTH_ENABLED=true` (the default). See `.env.example` for variable names; never commit actual secrets.

## Supabase and Vercel release checklist

1. Confirm the Vercel project is linked to the intended Supabase project. The database runtime and Better Auth use the same PostgreSQL URL: production prefers the Supabase integration's `POSTGRES_URL` over a stale manual `DATABASE_URL`; local and preview environments use their explicitly scoped `DATABASE_URL`. Fix invalid connection settings using the project's Connect dialog. For serverless PostgreSQL use the appropriate TLS-enabled pooled connection. Do not disable TLS verification.
2. Run `npm run db:migrate` **explicitly against the intended database** (a provided `DATABASE_URL` is preferred by the migrator) before deploying. For schema changes, use the direct connection (or session pooler if the direct IPv6 address is unreachable). Do not copy a production connection into preview or development. The script uses a transaction and an advisory lock and tracks applied files in `_migrations`; it can be rerun. Review the SQL and take a backup first. Migrations create the Better Auth and desk tables and enable RLS/revoke browser API role privileges because this app uses server-side SQL instead of Supabase Auth/PostgREST.
3. In Vercel, set production `BETTER_AUTH_SECRET` to a secure, stable randomly generated value and `BETTER_AUTH_URL` to the actual canonical HTTPS domain (or use Vercel's provided deployment origin). For preview use a distinct secret and a **separate database** if persistence is required. Never use the production database for branch previews. An unconfigured preview uses temporary PGLite and is not a production data store.
4. Set `VITE_AUTH_ENABLED=true`. Email/password is supported; usernames remain profile handles rather than sign-in identifiers to avoid exposing account emails through a public lookup. Google/X buttons are intentionally hidden until valid broker credentials and `VITE_SOCIAL_AUTH_ENABLED=true` are configured. Password recovery needs `RESEND_API_KEY` and `EMAIL_FROM` from a verified sender domain.
5. `npm run build` compiles only; it does not write to the database. Build and test a preview before merging. Verify sign-up/sign-in, account isolation, watchlist add/remove, charts, journal, alerts, password reset and mobile layout before release. Then deploy the reviewed production commit; inspect runtime errors after publishing.

Quote/news providers are external and may return delayed data or fail. Price alerts are currently checked on the page against retrieved quotes, not background/push notifications.
