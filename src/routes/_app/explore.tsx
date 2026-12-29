import { Reader } from "@/components/reader";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  getBriefing,
  getQuotes,
  type CalEvent,
  type Headline,
  type Quote,
} from "@/lib/market";
import { EXPLORE_CARDS, UNIVERSE } from "@/lib/universe";
import { fmtPct, fmtPx, whenLabel } from "@/lib/format";
import { Badge, PageTitle } from "@/components/bits";

const CHIPS = [
  "News",
  "Calendar",
  "Movers",
  "Brokers",
  "Stocks",
  "Crypto",
  "Forex",
] as const;

export const Route = createFileRoute("/_app/explore")({
  component: ExplorePage,
});

function ExplorePage() {
  const [chip, setChip] = useState<(typeof CHIPS)[number]>("News");
  const [query, setQuery] = useState("");
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [quoteError, setQuoteError] = useState(false);
  const [news, setNews] = useState<Headline[] | null>(null);
  const [calendar, setCalendar] = useState<CalEvent[] | null>(null);

  useEffect(() => {
    const load = () => {
      if (document.hidden) return;
      getQuotes()
        .then((rows) => {
          setQuotes(rows);
          setQuoteError(!rows.some((row) => row.price != null));
        })
        .catch(() => {
          setQuotes([]);
          setQuoteError(true);
        });
    };
    load();
    window.addEventListener("online", load);
    const timer = window.setInterval(load, 30_000);
    getBriefing()
      .then((brief) => {
        setNews(brief.news);
        setCalendar(brief.calendar);
      })
      .catch(() => {
        setNews([]);
        setCalendar([]);
      });
    return () => {
      window.removeEventListener("online", load);
      window.clearInterval(timer);
    };
  }, []);

  const needle = query.trim().toLowerCase();
  const cards = EXPLORE_CARDS.map((symbol) =>
    (quotes ?? []).find((row) => row.symbol === symbol),
  ).filter((row): row is Quote => Boolean(row));
  const catalog: Quote[] = UNIVERSE.map(
    (inst) =>
      quotes?.find((row) => row.symbol === inst.symbol) ?? {
        ...inst,
        price: null,
        changePct: null,
      },
  );
  const filtered = catalog.filter((row) => {
    if (needle)
      return `${row.symbol} ${row.name} ${row.title}`
        .toLowerCase()
        .includes(needle);
    if (chip === "Stocks") return row.symbol === "TSLA";
    if (chip === "Crypto") return row.group === "Crypto";
    if (chip === "Forex")
      return (
        row.symbol === "EURUSD" ||
        row.symbol === "USDJPY" ||
        row.symbol === "DXY" ||
        row.symbol === "XAUUSD"
      );
    if (needle) return true;
    return false;
  });

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Markets</PageTitle>
      <p className="mt-1 text-xs text-muted">
        Delayed public quotes · Gold uses futures
      </p>
      <Reader />
      <input
        className="mt-5 h-12 w-full rounded-2xl bg-field px-4 text-base outline-none placeholder:text-muted"
        aria-label="Search symbols"
        placeholder="Search symbols"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {quoteError && (
        <p
          role="status"
          className="mt-3 rounded-xl border border-line p-3 text-sm text-muted"
        >
          Some public market quotes are unavailable. No estimated values are
          shown.
        </p>
      )}
      <div className="mt-4 flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {CHIPS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setQuery("");
              setChip(item);
            }}
            className={`min-h-12 shrink-0 border-b-2 text-sm font-medium ${chip === item ? "text-accent border-accent" : "border-transparent text-muted"}`}
          >
            {item}
          </button>
        ))}
      </div>
      {needle && (
        <div className="mt-5 space-y-2">
          {filtered.map((row) => (
            <Link
              key={row.symbol}
              to="/chart"
              search={{ symbol: row.symbol }}
              className="flex items-center justify-between border-b border-line py-4"
            >
              <span className="font-medium">
                {row.symbol} · {row.name}
              </span>
              <span className="text-right text-sm tabular-nums">
                <span className="block font-semibold">{fmtPx(row.price)}</span>
                <span
                  className={
                    row.changePct == null
                      ? "text-muted"
                      : row.changePct >= 0
                        ? "text-up"
                        : "text-down"
                  }
                >
                  {fmtPct(row.changePct)}
                </span>
              </span>
            </Link>
          ))}
          {filtered.length === 0 && (
            <p className="text-sm text-muted">
              {quotes === null
                ? "Loading instruments…"
                : "No symbol matches that search."}
            </p>
          )}
        </div>
      )}
      {!needle &&
        (chip === "Stocks" || chip === "Crypto" || chip === "Forex") && (
          <div className="mt-5 space-y-2">
            {filtered.map((row) => (
              <Link
                key={row.symbol}
                to="/chart"
                search={{ symbol: row.symbol }}
                className="flex items-center justify-between border-b border-line py-4"
              >
                <span className="font-medium">{row.name}</span>
                <span className="text-right text-sm tabular-nums">
                  <span className="block font-semibold">
                    {fmtPx(row.price)}
                  </span>
                  <span
                    className={
                      row.changePct == null
                        ? "text-muted"
                        : row.changePct >= 0
                          ? "text-up"
                          : "text-down"
                    }
                  >
                    {fmtPct(row.changePct)}
                  </span>
                </span>
              </Link>
            ))}
            {filtered.length === 0 && (
              <p className="text-sm text-muted">No prints in this group yet.</p>
            )}
          </div>
        )}
      {!needle &&
        chip === "Movers" &&
        (["Gainers", "Losers"] as const).map((side) => {
          const dir = side === "Gainers" ? 1 : -1;
          const hits = catalog
            .filter((r) => r.changePct != null && r.changePct * dir > 0)
            .sort((a, b) => dir * (b.changePct! - a.changePct!));
          return (
            <section key={side} className="mt-5">
              <h2 className="text-lg font-semibold">{side}</h2>
              {hits.map((row) => (
                <Link
                  key={row.symbol}
                  className="flex items-center justify-between border-b border-line py-4"
                  to="/chart"
                  search={{ symbol: row.symbol }}
                >
                  {row.symbol}
                  <span>
                    {fmtPx(row.price)}{" "}
                    <span className={dir > 0 ? "text-up" : "text-down"}>
                      {fmtPct(row.changePct)}
                    </span>
                  </span>
                </Link>
              ))}
              {!hits.length && (
                <p className="py-3 text-muted">
                  {quotes
                    ? "No matching quotes available."
                    : "Checking markets…"}
                </p>
              )}
            </section>
          );
        })}
      {!needle && chip === "News" && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {cards.map((row) => (
              <Link
                key={row.symbol}
                to="/chart"
                search={{ symbol: row.symbol }}
                className="border-b border-line py-3"
              >
                <p className="text-sm text-muted">{row.title}</p>
                <p className="mt-2 text-lg font-semibold tabular-nums">
                  {fmtPx(row.price)}
                </p>
                <p
                  className={`text-sm tabular-nums ${row.changePct == null ? "text-muted" : row.changePct >= 0 ? "text-up" : "text-down"}`}
                >
                  {fmtPct(row.changePct)}
                </p>
              </Link>
            ))}
            {quotes === null && (
              <div className="col-span-2 h-24 animate-pulse rounded-2xl bg-field" />
            )}
          </div>
          <h2 className="mt-8 text-xl font-semibold">Top stories</h2>
          <div className="mt-3">
            {news === null && (
              <p className="text-sm text-muted">Loading headlines…</p>
            )}
            {news?.length === 0 && (
              <p className="text-sm text-muted">
                Headlines are unavailable right now.
              </p>
            )}
            {news?.slice(0, 6).map((item) => (
              <a
                key={item.url}
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-3 border-b border-line py-3"
              >
                <Badge text={item.source.slice(0, 1)} tone="blue" />
                <span>
                  <span className="block text-sm font-medium">
                    {item.title}
                  </span>
                  <span className="block text-sm text-muted">
                    {item.source}
                    {item.time ? ` · ${whenLabel(item.time) || item.time}` : ""}
                  </span>
                </span>
              </a>
            ))}
          </div>
        </>
      )}
      {!needle && chip === "Calendar" && (
        <div className="mt-5 space-y-3">
          {calendar === null && (
            <p className="text-sm text-muted">Loading the calendar…</p>
          )}
          {calendar?.length === 0 && (
            <p className="text-sm text-muted">
              The calendar feed is unavailable. Events are not invented.
            </p>
          )}
          {calendar?.map((event) => (
            <article
              key={`${event.when}-${event.title}`}
              className="rounded-2xl border border-line p-4"
            >
              <p className="text-sm font-semibold">{event.title}</p>
              <p className="mt-1 text-sm text-muted">
                {event.country} · {event.impact} ·{" "}
                {whenLabel(event.when) || event.when}
              </p>
            </article>
          ))}
        </div>
      )}
      {!needle && chip === "Brokers" && (
        <p className="mt-6 rounded-2xl bg-field p-4 text-sm leading-6 text-muted">
          Elite Pro does not route orders and does not hold broker credentials.
          Quotes on this desk are public prints for reading the market, not an
          offer to trade.
        </p>
      )}
      <p className="sr-only">{UNIVERSE.length} instruments</p>
    </main>
  );
}
