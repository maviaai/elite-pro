import {deliveryAvailable} from "./delivery";
import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { DEFAULT_WATCH, findInst } from "@/lib/universe";
import { stamp } from "@/lib/format";

function cleanUser(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
}

export const claimUsername = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((raw: string) => cleanUser(raw))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    if (!data) {
      await sql`insert into profiles (user_id) values (${context.userId}) on conflict (user_id) do nothing`;
      return { username: null as string | null };
    }
    const taken = await sql<{ user_id: string }>`
      select user_id from profiles where lower(username) = ${data} and user_id <> ${context.userId} limit 1
    `;
    if (taken.length) throw new Error("That username is already taken");
    await sql`
      insert into profiles (user_id, username) values (${context.userId}, ${data})
      on conflict (user_id) do update set username = ${data}
    `;
    return { username: data };
  });

export const getDeskProfile = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{
      username: string | null;
      timezone: string | null;
      language: string | null;
      theme: string | null;
      created_at: string | null;
      verified: boolean | null;
    }>`
      select p.username, p.timezone, p.language, p.theme,
             u."createdAt"::text as created_at, u."emailVerified" as verified
      from "user" u
      left join profiles p on p.user_id = u.id
      where u.id = ${context.userId}
      limit 1
    `;
    const accounts = await sql<{ providerId: string }>`
      select "providerId" from "account" where "userId" = ${context.userId}
    `;
    const row = rows[0];
    return {
      username: row?.username ?? null,
      timezone: row?.timezone ?? "UTC",
      language: row?.language ?? "en",
      theme: row?.theme ?? "system",
      createdAt: row?.created_at ?? null,
      emailVerified: Boolean(row?.verified),
      providers: accounts.map((account) => account.providerId),
    };
  });

export const saveDeskPrefs = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (raw: { timezone?: string; language?: string; theme?: string }) => ({
      timezone: String(raw?.timezone ?? "UTC").slice(0, 64),
      language: String(raw?.language ?? "en").slice(0, 8),
      theme:
        raw?.theme === "light" ||
        raw?.theme === "dark" ||
        raw?.theme === "system"
          ? raw.theme
          : "system",
    }),
  )
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`
      insert into profiles (user_id, timezone, language, theme)
      values (${context.userId}, ${data.timezone}, ${data.language}, ${data.theme})
      on conflict (user_id) do update
      set timezone = ${data.timezone}, language = ${data.language}, theme = ${data.theme}
    `;
    return data;
  });

async function ensureWatch(userId: string) {
  const sql = await getSql();
  await sql`
    with initialized as (
      insert into profiles (user_id, watchlist_initialized) values (${userId}, true)
      on conflict (user_id) do update set watchlist_initialized = true
      where not profiles.watchlist_initialized
      returning user_id
    )
    insert into watch_items (user_id, list_name, symbol)
    select initialized.user_id, 'My list', defaults.symbol
    from initialized cross join jsonb_array_elements_text(${JSON.stringify(DEFAULT_WATCH)}::jsonb) as defaults(symbol)
    where not exists (select 1 from watch_items where watch_items.user_id = initialized.user_id)
    on conflict (user_id, list_name, symbol) do nothing
  `;
}

export const listWatch = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await ensureWatch(context.userId);
    const sql = await getSql();
    return sql<{ id: number; list_name: string; symbol: string }>`
      select id, list_name, symbol from watch_items
      where user_id = ${context.userId}
      order by list_name, rank_index nulls last, id
    `;
  });

export const addWatch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { list: string; symbol: string }) => ({
    list:
      String(input?.list ?? "My list")
        .trim()
        .slice(0, 32) || "My list",
    symbol: String(input?.symbol ?? "").toUpperCase(),
  }))
  .handler(async ({ context, data }) => {
    if (!findInst(data.symbol)) throw new Error("Choose a listed symbol");
    const sql = await getSql();
    await sql`
      insert into watch_items (user_id, list_name, symbol)
      values (${context.userId}, ${data.list}, ${data.symbol})
      on conflict (user_id, list_name, symbol) do nothing
    `;
    return { ok: true };
  });

export const removeWatch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => Number(id))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`delete from watch_items where id = ${data} and user_id = ${context.userId}`;
    return { ok: true };
  });

export type IdeaRow = {
  id: number;
  author: string;
  symbol: string;
  body: string;
  createdAt: string;
  likes: number;
  comments: number;
  liked: boolean;
};

function flag(value: unknown) {
  return value === true || value === "t" || value === "true" || value === 1;
}

export const listIdeas = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{
      id: number;
      author: string;
      symbol: string;
      body: string;
      created_at: unknown;
      likes: number;
      comments: number;
      liked: unknown;
    }>`
      select i.id, i.author, i.symbol, i.body, i.created_at,
        (select count(*)::int from idea_likes l where l.idea_id = i.id) as likes,
        (select count(*)::int from idea_comments c where c.idea_id = i.id) as comments,
        exists(select 1 from idea_likes l where l.idea_id = i.id and l.user_id = ${context.userId}) as liked
      from ideas i
      order by i.created_at desc
      limit 40
    `;
    return rows.map((row) => ({
      id: row.id,
      author: row.author,
      symbol: row.symbol,
      body: row.body,
      createdAt: stamp(row.created_at),
      likes: Number(row.likes ?? 0),
      comments: Number(row.comments ?? 0),
      liked: flag(row.liked),
    }));
  });

export const postIdea = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { symbol: string; body: string }) => ({
    symbol: String(input?.symbol ?? "").toUpperCase(),
    body: String(input?.body ?? "")
      .trim()
      .slice(0, 280),
  }))
  .handler(async ({ context, data }) => {
    if (!findInst(data.symbol)) throw new Error("Choose a symbol");
    if (data.body.length < 2) throw new Error("Write a short idea");
    const sql = await getSql();
    const users = await sql<{
      name: string;
    }>`select name from "user" where id = ${context.userId} limit 1`;
    const author = (users[0]?.name || "Trader").slice(0, 40);
    await sql`
      insert into ideas (user_id, author, symbol, body) values (${context.userId}, ${author}, ${data.symbol}, ${data.body})
    `;
    return { ok: true };
  });

export const toggleLike = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => Number(id))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const owned = await sql<{
      id: number;
    }>`select id from ideas where id = ${data} limit 1`;
    if (!owned.length) throw new Error("That idea is gone");
    const existing = await sql<{ idea_id: number }>`
      select idea_id from idea_likes where idea_id = ${data} and user_id = ${context.userId} limit 1
    `;
    if (existing.length) {
      await sql`delete from idea_likes where idea_id = ${data} and user_id = ${context.userId}`;
    } else {
      await sql`insert into idea_likes (idea_id, user_id) values (${data}, ${context.userId}) on conflict do nothing`;
    }
    return { ok: true };
  });

export const addComment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: number; body: string }) => ({
    id: Number(input?.id),
    body: String(input?.body ?? "")
      .trim()
      .slice(0, 280),
  }))
  .handler(async ({ context, data }) => {
    if (!data.body) throw new Error("Write a comment");
    const sql = await getSql();
    const idea = await sql<{
      id: number;
    }>`select id from ideas where id = ${data.id} limit 1`;
    if (!idea.length) throw new Error("That idea is gone");
    const users = await sql<{
      name: string;
    }>`select name from "user" where id = ${context.userId} limit 1`;
    const author = (users[0]?.name || "Trader").slice(0, 40);
    await sql`
      insert into idea_comments (idea_id, user_id, author, body)
      values (${data.id}, ${context.userId}, ${author}, ${data.body})
    `;
    return { ok: true };
  });

export const listComments = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => Number(id))
  .handler(async ({ data }) => {
    const sql = await getSql();
    const rows = await sql<{
      id: number;
      author: string;
      body: string;
      created_at: unknown;
    }>`
      select id, author, body, created_at from idea_comments where idea_id = ${data} order by id
    `;
    return rows.map((row) => ({
      id: row.id,
      author: row.author,
      body: row.body,
      createdAt: stamp(row.created_at),
    }));
  });

export const reportIdea = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: number; reason: string }) => ({
    id: Number(input?.id),
    reason: String(input?.reason ?? "")
      .trim()
      .slice(0, 200),
  }))
  .handler(async ({ context, data }) => {
    if (data.reason.length < 2) throw new Error("Add a short reason");
    const sql = await getSql();
    const idea = await sql<{
      id: number;
    }>`select id from ideas where id = ${data.id} limit 1`;
    if (!idea.length) throw new Error("That idea is gone");
    await sql`
      insert into idea_reports (idea_id, user_id, reason) values (${data.id}, ${context.userId}, ${data.reason})
    `;
    return { ok: true };
  });

export const listAlerts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{
      id: number;
      symbol: string;
      target: string;
      direction: string;metric:string;delivery:string;
    }>`
      select id, symbol, target::text as target, direction,metric,case when emailed_at is not null then 'Sent' when email_enabled then 'Email pending' else '' end as delivery from alerts
      where user_id = ${context.userId} order by id desc
    `;
    return rows.map((row) => ({ ...row, target: Number(row.target) }));
  });

export const addAlert = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (input: { symbol: string; target: number; direction: string;metric?:string;email?:boolean }) => ({
      symbol: String(input?.symbol ?? "").toUpperCase(),
      target: Number(input?.target),
      email: input?.email===true,metric: input?.metric==="rsi"?"rsi":"price",
      direction: input?.direction === "below" ? "below" : "above",
    }),
  )
  .handler(async ({ context, data }) => {
    if (!findInst(data.symbol)) throw new Error("Choose a symbol");
    if(data.email&&!await deliveryAvailable())throw Error("Email notifications unavailable");
    if(data.metric==="rsi"&&data.target>100)throw Error("RSI must be at most 100");
    if (!Number.isFinite(data.target) || data.target <= 0)
      throw new Error("Enter a price");
    const sql = await getSql();
    await sql`
      insert into alerts (user_id, symbol, target, direction,metric,email_enabled)
      values (${context.userId}, ${data.symbol}, ${data.target}, ${data.direction},${data.metric},${data.email})
    `;
    return { ok: true };
  });

export const removeAlert = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => Number(id))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await sql`delete from alerts where id = ${data} and user_id = ${context.userId}`;
    return { ok: true };
  });

export const listJournal = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const rows = await sql<{
      id: number;
      symbol: string;
      note: string;
      created_at: unknown;
    }>`
      select id, symbol, note, created_at from journal
      where user_id = ${context.userId} order by id desc limit 50
    `;
    return rows.map((row) => ({
      id: row.id,
      symbol: row.symbol,
      note: row.note,
      createdAt: stamp(row.created_at),
    }));
  });

export const addJournal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { symbol: string; note: string }) => ({
    symbol: String(input?.symbol ?? "").toUpperCase(),
    note: String(input?.note ?? "")
      .trim()
      .slice(0, 500),
  }))
  .handler(async ({ context, data }) => {
    if (!findInst(data.symbol)) throw new Error("Choose a symbol");
    if (data.note.length < 2) throw new Error("Write a note");
    const sql = await getSql();
    await sql`insert into journal (user_id, symbol, note) values (${context.userId}, ${data.symbol}, ${data.note})`;
    return { ok: true };
  });

export const reorderWatch=createServerFn({method:"POST"}).middleware([authMiddleware])
.validator((input:{ids:number[],list:string})=>{
 if(!Array.isArray(input.ids)||input.ids.length>100||!input.ids.every(Number.isSafeInteger)||typeof input.list!=="string") throw Error("Invalid list")
 return input
}).handler(async({context,data})=>{
 const sql=await getSql()
 await sql`update watch_items w set rank_index=s.n::int from jsonb_array_elements_text(${JSON.stringify(data.ids)}::jsonb) with ordinality s(id,n)
 where w.user_id=${context.userId} and w.list_name=${data.list} and w.id=s.id::bigint`
})
