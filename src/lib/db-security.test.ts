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
    await db.exec(
      `insert into "user"(id,name,email,"emailVerified") values('qa','QA','qa@example.com',false)`,
    );
    await assert.rejects(
      () => db.exec("insert into profiles(user_id) values('orphan')"),
      /foreign key/,
    );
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
    await db.exec(`delete from "user" where id='qa'`);
    assert.equal((await db.query("select * from alerts")).rows.length, 0);
    assert.equal((await db.query("select * from profiles")).rows.length, 0);
  } finally {
    await db.close();
  }
});

test("upgrade from 0004 preserves workspace data and can be rolled back before commit", async () => {
  const db = new PGlite();
  try {
    await db.waitReady;
    const dir = join(process.cwd(), "migrations");
    const files = readdirSync(dir)
      .filter((n) => n.endsWith(".sql"))
      .sort()
      .map((n) => readFileSync(join(dir, n), "utf8"));
    await db.exec("create table _migrations(name text primary key)");
    for (const file of files.slice(0, 4)) await db.exec(file);
    await db.exec(`insert into "user"(id,name,email,"emailVerified") values('a','A','a@example.com',false),('b','B','b@example.com',false);
  insert into profiles(user_id,username) values('a','existing');
  insert into watch_items(user_id,list_name,symbol) values('a','Keep','TSLA');
  insert into journal(user_id,symbol,note) values('a','TSLA','existing note')`);
    const upgrade = async () => {
      for (const file of files.slice(4)) await db.exec(file);
    };
    await db.exec("begin");
    await upgrade();
    await db.exec("rollback");
    assert.equal((await db.query("select * from profiles")).rows.length, 1);
    await db.exec("begin");
    await upgrade();
    await db.exec("commit");
    assert.equal((await db.query("select * from profiles")).rows.length, 2);
    assert.equal(
      (await db.query("select * from profiles where username='existing'")).rows
        .length,
      1,
    );
    await db.exec(
      "delete from watch_items where user_id='b' and list_name='Keep'",
    );
    assert.equal(
      (await db.query("select * from watch_items where user_id='a'")).rows
        .length,
      1,
    );
    assert.equal(
      (await db.query("select * from journal where note='existing note'")).rows
        .length,
      1,
    );
    await db.exec("insert into desk_follows values ('a','b')");
    await assert.rejects(
      () => db.exec("insert into desk_follows values ('a','b')"),
      /duplicate key/,
    );
    await assert.rejects(
      () => db.exec("insert into desk_follows values ('a','a')"),
      /check constraint/,
    );
    await db.exec(`delete from "user" where id='b'`);
    assert.equal((await db.query("select * from desk_follows")).rows.length, 0);
    assert.equal((await db.query("select * from journal")).rows.length, 1);
  } finally {
    await db.close();
  }
});
