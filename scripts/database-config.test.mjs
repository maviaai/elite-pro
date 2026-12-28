import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseConfig, poolOptions } from "./database-config.mjs";

test("explicit database URL wins; whitespace is ignored", () => {
  assert.deepEqual(
    databaseConfig({
      DATABASE_URL: " postgres://explicit ",
      POSTGRES_URL: "postgres://integration",
    }),
    { url: "postgres://explicit", source: "postgres" },
  );
  assert.equal(
    databaseConfig({
      DATABASE_URL: " ",
      POSTGRES_URL: "postgres://integration",
    }).url,
    "postgres://integration",
  );
});
test("preview cannot accidentally write to the production integration database", () => {
  assert.equal(
    databaseConfig({
      VERCEL_ENV: "preview",
      POSTGRES_URL: "postgres://integration",
    }).source,
    "pglite",
  );
  assert.equal(
    databaseConfig({
      VERCEL_ENV: "preview",
      DATABASE_URL: "postgres://isolated",
    }).source,
    "postgres",
  );
});
test("production without a database fails closed and local development can use PGLite", () => {
  assert.equal(
    databaseConfig({ VERCEL_ENV: "production" }).source,
    "unconfigured",
  );
  assert.equal(databaseConfig({}).source, "pglite");
  assert.equal(poolOptions("postgres://db").connectionTimeoutMillis, 10_000);
});

test("Vercel production uses its managed Supabase pooler instead of a stale manually entered URL", () => {
  const config = databaseConfig({
    VERCEL_ENV: "production",
    DATABASE_URL: "postgres://stale",
    POSTGRES_URL: "postgres://managed",
  });
  assert.equal(config.url, "postgres://managed");
});
