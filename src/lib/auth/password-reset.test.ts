import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import {
  completeReset,
  hashResetCode, verifyReset,
  issueReset,
  type ResetSql,
} from "./password-reset-core.ts";

function asSql(pg: PGlite): ResetSql {
  return (async <T>(strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = strings[0] ?? "";
    for (let i = 0; i < values.length; i += 1)
      text += `$${i + 1}${strings[i + 1] ?? ""}`;
    const result = await pg.query<T>(text, values);
    return result.rows;
  }) as ResetSql;
}

test("reset code replaces the password and the old password no longer matches", async () => {
  const pg = new PGlite();
  await pg.waitReady;
  const dir = join(process.cwd(), "migrations");
  for (const name of readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort()) {
    await pg.exec(readFileSync(join(dir, name), "utf8"));
  }
  const sql = asSql(pg);
  const email = `reset-${Date.now()}@example.com`;
  const id = `user-${email}`;
  await sql`
    insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    values (${id}, ${"Reset"}, ${email}, ${false}, now(), now())
  `;
  const hashed = await hashPassword("old-password-1");
  await sql`
    insert into "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
    values (${`acct-${email}`}, ${id}, ${"credential"}, ${id}, ${hashed}, now(), now())
  `;

  const issued = await issueReset(sql, email);
  assert.equal(issued.delivered, false);
  assert.match(issued.devCode ?? "", /^\d{8}$/);
  const wrongCode = issued.devCode === "00000000" ? "11111111" : "00000000";
  await assert.rejects(
    () => completeReset(sql, email, wrongCode, "new-password-1"),
    /does not match/,
  );
  const ticket = await verifyReset(sql,email,issued.devCode!);
  await assert.rejects(()=>verifyReset(sql,email,issued.devCode!), /Invalid/);
  await completeReset(sql, email, ticket, "new-password-1");
  await assert.rejects(()=>completeReset(sql,email,ticket,"second-password"), /expired/);

  const rows = await sql<{ password: string }>`
    select password from "account" where "userId" = ${id} and "providerId" = 'credential'
  `;
  assert.equal(
    await verifyPassword({
      hash: rows[0]?.password ?? "",
      password: "new-password-1",
    }),
    true,
  );
  assert.equal(
    await verifyPassword({
      hash: rows[0]?.password ?? "",
      password: "old-password-1",
    }),
    false,
  );
  assert.equal(hashResetCode(email, issued.devCode ?? "").length, 64);
  await assert.rejects(
    () => completeReset(sql, email, issued.devCode ?? "", "another-password-1"),
    /expired/,
  );
  await pg.close();
});

test("production without a mail key refuses to reveal a code", async () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const pg = new PGlite();
  await pg.waitReady;
  const sql = asSql(pg);
  await pg.exec(
    readFileSync(join(process.cwd(), "migrations/0001_auth.sql"), "utf8"),
  );
  await pg.exec(
    readFileSync(join(process.cwd(), "migrations/0002_elite.sql"), "utf8"),
  );
  await pg.exec(
    readFileSync(join(process.cwd(), "migrations/0003_account.sql"), "utf8"),
  );
  const email = "hidden@example.com";
  await sql`
    insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    values (${"u-hidden"}, ${"Hidden"}, ${email}, ${false}, now(), now())
  `;
  await assert.rejects(() => issueReset(sql, email), /not configured/);
  const left = await sql<{
    n: number;
  }>`select count(*)::int as n from password_resets`;
  assert.equal(Number(left[0]?.n ?? 0), 0);
  if (previous === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previous;
  await pg.close();
});

test("repeated reset requests remain rate limited when old codes expire", async () => {
  const pg = new PGlite();
  await pg.waitReady;
  try {
    const dir = join(process.cwd(), "migrations");
    for (const name of readdirSync(dir)
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      await pg.exec(readFileSync(join(dir, name), "utf8"));
    }
    const sql = asSql(pg);
    const email = "rate-test@example.com";
    await sql`insert into "user" (id, name, email, "emailVerified") values ('rate-user','Rate',${email},false)`;
    await sql`insert into "account" (id, "accountId", "providerId", "userId", "updatedAt") values ('rate-account','rate-user','credential','rate-user',now())`;
    for (let i = 0; i < 5; i++) await issueReset(sql, email);
    await assert.rejects(
      () => issueReset(sql, email),
      /Too many reset requests/,
    );
    const rows = await sql<{
      n: number;
    }>`select count(*)::int as n from password_resets where email = ${email} and expires_at > now()`;
    assert.equal(rows[0].n, 1);
  } finally {
    await pg.close();
  }
});
