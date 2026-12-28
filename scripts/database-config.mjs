// One server-only connection policy for the migrator, app queries and auth.
export function databaseConfig(env = process.env) {
  /** @param {string | undefined} value */
  const clean = (value) => value?.trim() || undefined;
  const preview = env.VERCEL_ENV === "preview";
  const production = env.VERCEL_ENV === "production";
  // A preview must never inherit the integration's production connection.
  // The Vercel-managed Supabase integration rotates its POSTGRES_URL.
  // Prefer that URL in production over a stale hand-entered DATABASE_URL.
  // Preview (if configured) must use its own explicitly scoped DATABASE_URL.
  const url = production
    ? (clean(env.POSTGRES_URL) ?? clean(env.DATABASE_URL))
    : (clean(env.DATABASE_URL) ??
      (!preview ? clean(env.POSTGRES_URL) : undefined));
  return {
    url,
    source: url ? "postgres" : production ? "unconfigured" : "pglite",
  };
}

/** @param {string | undefined} url */
export function poolOptions(url) {
  return {
    connectionString: url,
    max: 3,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  };
}
