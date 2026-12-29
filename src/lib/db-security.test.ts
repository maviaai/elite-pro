import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

test("desk migrations deny public API access while allowing the server SQL owner", async () => {
  const db = new PGlite();
  await db.waitReady;
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role; create table _migrations (name text primary key);",
    );
    const directory = join(process.cwd(), "migrations");
    for (const name of readdirSync(directory)
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      if (name === "0004_secure_desk.sql") {
        await db.exec(
          'grant select on "user", watch_items to anon, authenticated, service_role;',
        );
      }
      await db.exec(readFileSync(join(directory, name), "utf8"));
    }
    const { rows } = await db.query<{
      relname: string;
      relrowsecurity: boolean;
    }>(
      "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'",
    );
    assert.ok(rows.length >= 14);
    assert.ok(rows.every((row) => row.relrowsecurity));
    await db.exec("insert into profiles (user_id) values ('qa')");
    assert.equal(
      (await db.query("select user_id from profiles")).rows.length,
      1,
    );
    await db.exec(
      "insert into alerts(user_id,symbol,target,direction) select 'qa','TSLA',n,'above' from generate_series(1,10)n",
    );
    await assert.rejects(
      () =>
        db.exec(
          "insert into alerts(user_id,symbol,target,direction) values('qa','TSLA',11,'above')",
        ),
      /Alert limit/,
    );
    await db.exec(
      "update profiles set membership='Premium' where user_id='qa'; insert into alerts(user_id,symbol,target,direction) values('qa','TSLA',11,'above')",
    );
    await db.exec("set role anon");
    for (const table of [
      '"twoFactor"',
      '"rateLimit"',
      "desk_notice",
      "profiles",
    ])
      await assert.rejects(
        () => db.query("select * from " + table),
        /permission denied/,
      );
    await assert.rejects(
      () => db.query('select * from "user"'),
      /permission denied/,
    );
    await assert.rejects(
      () => db.query("select * from watch_items"),
      /permission denied/,
    );
    await db.exec("reset role");
  } finally {
    await db.close();
  }
});
