import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { getQuotes } from "@/lib/market";
import { configured } from "@/lib/delivery";
export const Route = createFileRoute("/api/alert-check")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (
          !configured() ||
          request.headers.get("authorization") !==
            "Bearer " + process.env.CRON_SECRET
        )
          return new Response(null, { status: 403 });
        const sql = await getSql();
        const quotes = await getQuotes();
        const recent = quotes
          .filter((q) => q.asOf && Math.abs(Date.now() - q.asOf) < 1200000)
          .map((q) => ({ symbol: q.symbol, price: q.price, rsi: q.rsi }));
        if (!recent.length) return new Response(null, { status: 503 });
        // Lease only matched alerts, then send with a stable provider idempotency key.
        const rows = await sql<{
          id: number;
          email: string;
          symbol: string;
          metric: string;
          target: string;
          direction: string;
        }>`
 with readings as (select * from jsonb_to_recordset(${JSON.stringify(recent)}::jsonb) as q(symbol text,price numeric,rsi numeric)),
 pending as (
 select a.id,u.email from alerts a join "user" u on u.id=a.user_id join readings q on q.symbol=a.symbol
 where u."emailVerified" and a.email_enabled and a.emailed_at is null
 and (a.attempted_at is null or a.attempted_at<now()-interval '10 minutes')
 and case when a.direction='above' then (case when a.metric='rsi' then q.rsi else q.price end)>=a.target
 else (case when a.metric='rsi' then q.rsi else q.price end)<=a.target end
 order by a.attempted_at nulls first,a.id limit 10 for update of a skip locked)
 update alerts a set attempted_at=now() from pending p where p.id=a.id
 returning a.id,p.email,a.symbol,a.metric,a.target::text,a.direction`;
        let sent = 0;
        for (const row of rows) {
          const result = await fetch("https://api.resend.com/emails", {
            method: "POST",
            signal: AbortSignal.timeout(5000),
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + process.env.RESEND_API_KEY,
              "Idempotency-Key": "elite-alert-" + row.id,
            },
            body: JSON.stringify({
              from: process.env.EMAIL_FROM,
              to: [row.email],
              subject: "Elite Pro Trading · Market alert",
              text:
                row.symbol +
                " " +
                row.metric +
                " reached the " +
                row.direction +
                " threshold of " +
                row.target +
                ". Based on delayed public data. Gold uses futures. This one-time notification is educational only.",
            }),
          }).catch(() => null);
          if (result?.ok) {
            await sql`update alerts set emailed_at=now() where id=${row.id}`;
            sent++;
          }
        }
        return Response.json(
          { sent, matched: rows.length },
          { headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
