import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth/middleware";
import { getSql } from "./db";
import { getQuotes } from "./market";
import {
  settle,
  startCash,
  submit,
  type Ticket,
  type Book,
  type Marks,
} from "./paper";
export const symbols = ["TSLA", "BTCUSD", "ETHUSD"];
export const portfolio = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((v: { ticket?: Ticket; close?: string; version?: number }) => v)
  .handler(async ({ data, context }) => {
    const sql = await getSql();
    const quotes = await getQuotes();
    const now = Date.now(),
      marks: Marks = {};
    for (const q of quotes)
      if (
        symbols.includes(q.symbol) &&
        q.price &&
        q.price > 0 &&
        q.asOf &&
        now >= q.asOf &&
        now - q.asOf < 1200000 &&
        !/CLOSED|POST|PRE/.test(q.marketState || "")
      )
        marks[q.symbol] = q.price;
    await sql`insert into profiles(user_id) values(${context.userId}) on conflict do nothing`;
    const [row] = await sql<{
      raw: string | null;
      version: number;
    }>`select paper_book::text as raw,paper_version as version from profiles where user_id=${context.userId}`;
    let version = row.version;
    const book: Book = row.raw
      ? JSON.parse(row.raw)
      : { cash: startCash, orders: [] };
    const before = JSON.stringify(book);
    if ((data.ticket || data.close) && version !== data.version)
      throw Error("Refresh before trading");
    settle(book, marks, now, data.close);
    if (data.ticket) {
      const { symbol, units, kind, loss, take, trigger } = data.ticket;
      if (!symbols.includes(symbol)) throw Error("Unsupported asset");
      submit(book, { symbol, units, kind, loss, take, trigger }, marks, now);
      settle(book, marks, now);
    }
    if (JSON.stringify(book) !== before) {
      const updated =
        await sql`update profiles set paper_book=${JSON.stringify(book)}::jsonb,paper_version=paper_version+1 where user_id=${context.userId} and paper_version=${version} returning user_id`;
      if (!updated.length) throw Error("Refresh before trading");
      version++;
    }
    return { book, marks, version };
  });
