import { useWatchStream } from "@/lib/use-watch-stream";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useId,
  useRef,
} from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  CandlestickChart,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { reorderWatch, addWatch, listWatch, removeWatch } from "@/lib/account";
import { getQuotes, type Quote } from "@/lib/market";
import { EXPLORE_CARDS, UNIVERSE } from "@/lib/universe";
import { fmtPct, fmtPx } from "@/lib/format";
import { fieldClass } from "@/components/bits";
import {
  ArrowUp,
  SlidersHorizontal,
  ListFilter,
  Bitcoin,
  ChartNoAxesColumn,
  Landmark,
  Coins,
  ChartLine,
  Globe,
  Layers,
} from "lucide-react";

export const Route = createFileRoute("/_app/")({ component: HomePage });
type WatchItem = { id: number; list_name: string; symbol: string };

function HomePage() {
  const [editing, edit] = useState(false),
    [searching, search] = useState(false),
    [filters, filter] = useState(false);
  const [rows, setRows] = useState<Quote[] | null>(null);
  const [items, setItems] = useState<WatchItem[] | null>(null);
  const [list, setList] = useState("My list");
  const [adding, setAdding] = useState(false);
  const [listName, setListName] = useState("");
  const [symbol, setSymbol] = useState("EURUSD");
  const [watchError, setWatchError] = useState("");
  const [quoteError, setQuoteError] = useState("");
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [pending, setPending] = useState(false);
  const refreshing = useRef(false);
  const [scan, setScan] = useState("all"),
    [volume, setVolume] = useState(""),
    [move, setMove] = useState("");
  const [sort, setSort] = useState("saved");
  const [query, setQuery] = useState("");

  const reload = useCallback(async () => {
    try {
      const next = await listWatch();
      setItems(next);
      const names = [...new Set(next.map((item) => item.list_name))];
      setList((current) =>
        names.includes(current) ? current : (names[0] ?? "My list"),
      );
      setWatchError("");
    } catch {
      setWatchError("Your watchlist could not load. Please try again.");
    }
  }, []);
  const pull = useCallback(async () => {
    if (refreshing.current || document.hidden) return;
    refreshing.current = true;
    setLoadingQuotes(true);
    try {
      const quotes = await getQuotes();
      setRows(quotes);
      setQuoteError(
        quotes.some((q) => q.price != null)
          ? ""
          : "Market data is currently unavailable.",
      );
      setLastChecked(Date.now());
    } catch {
      setRows([]);
      setQuoteError("Market data could not be refreshed.");
    } finally {
      refreshing.current = false;
      setLoadingQuotes(false);
    }
  }, []);
  useEffect(() => {
    void pull();
    void reload();
    const timer = window.setInterval(() => void pull(), 30_000);
    const refresh = () => void pull();
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pull, reload]);

  const names = useMemo(
    () => [...new Set((items ?? []).map((item) => item.list_name))],
    [items],
  );
  const ticks = useWatchStream(
    !!items?.some(
      (i) => i.list_name === list && ["BTCUSD", "ETHUSD"].includes(i.symbol),
    ),
  );
  const bySymbol = new Map((rows ?? []).map((row) => [row.symbol, row]));
  for (const inst of UNIVERSE) {
    const tick = ticks[inst.symbol];
    if (tick)
      bySymbol.set(inst.symbol, {
        ...inst,
        ...bySymbol.get(inst.symbol),
        price: tick.price,
        changePct: tick.changePct,
      });
  }
  const cardSymbols = EXPLORE_CARDS.map((sym) =>
    UNIVERSE.find((inst) => inst.symbol === sym)!,
  );
  const visible = (items ?? [])
    .filter(
      (item) =>
        item.list_name === list &&
        `${item.symbol} ${UNIVERSE.find((inst) => inst.symbol === item.symbol)?.name ?? ""}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .filter((item) => {
      const q = bySymbol.get(item.symbol);
      return (
        (!volume || (q?.volume != null && q.volume >= Number(volume))) &&
        (!move ||
          (q?.changePct != null && Math.abs(q.changePct) >= Number(move))) &&
        (scan === "all" ||
          (q?.rsi != null && (scan === "low" ? q.rsi <= 30 : q.rsi >= 70)))
      );
    });
  async function lift(index: number) {
    const ids = visible.map((v) => v.id);
    [ids[index], ids[index - 1]] = [ids[index - 1], ids[index]];
    setPending(true);
    try {
      await reorderWatch({ data: { list, ids } });
      await reload();
    } catch {
      setWatchError("Could not save order.");
    } finally {
      setPending(false);
    }
  }
  if (sort !== "saved")
    visible.sort((a, b) => {
      if (sort === "name") return a.symbol.localeCompare(b.symbol);
      const left = bySymbol.get(a.symbol)?.changePct;
      const right = bySymbol.get(b.symbol)?.changePct;
      if (left == null || right == null)
        return Number(left == null) - Number(right == null);
      return sort === "fall" ? left - right : right - left;
    });

  async function onAdd() {
    if (pending) return;
    const name = (listName.trim() || list).slice(0, 32);
    if (items?.some((i) => i.list_name === name && i.symbol === symbol)) {
      setWatchError("Already in this list.");
      return;
    }
    setPending(true);
    setWatchError("");
    try {
      await addWatch({ data: { list: name, symbol } });
      setQuery("");
      setAdding(false);
      setListName("");
      setList(name);
      await reload();
    } catch {
      setWatchError("Could not save the symbol. Please try again.");
    } finally {
      setPending(false);
    }
  }
  async function onRemove(id: number) {
    if (pending) return;
    setPending(true);
    setWatchError("");
    try {
      await removeWatch({ data: id });
      await reload();
    } catch {
      setWatchError("Could not remove the symbol. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="rise watch-page px-4 pt-1 sm:px-7 lg:px-8 lg:pt-8">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0">
          <div className="flex items-center -mr-2">
            <h1 className="flex-1 text-[26px] font-semibold tracking-tight">
              Watchlist
            </h1>
            <button
              className="icon-key"
              aria-label="Search symbols"
              aria-expanded={searching}
              onClick={() => {
                search(!searching);
                setQuery("");
              }}
            >
              <Search />
            </button>
            <button
              className="icon-key"
              aria-label="Edit watchlist"
              aria-pressed={editing}
              onClick={() => edit(!editing)}
            >
              {editing ? "Done" : <SlidersHorizontal />}
            </button>
            <button
              className="icon-key text-accent"
              aria-label="Add symbol"
              aria-expanded={adding}
              onClick={() => {
                setAdding(!adding);
                setListName(list);
              }}
            >
              <Plus />
            </button>
          </div>
          <div>
            <div className="flex items-center gap-4 overflow-x-auto border-b border-line">
              {(names.length ? names : ["My list"]).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === list}
                  onClick={() => setList(name)}
                  className="min-h-12 shrink-0 border-b-2 border-transparent text-sm text-muted aria-pressed:border-accent aria-pressed:text-accent"
                >
                  {name}
                </button>
              ))}
              <span className="ml-auto shrink-0 text-xs text-muted">
                {loadingQuotes && !rows
                  ? "Checking…"
                  : quoteError
                    ? "No feed"
                    : Object.keys(ticks).length
                      ? "Mixed feeds"
                      : "Delayed"}
              </span>
              <button
                aria-label="Sort and filter"
                className="icon-key shrink-0"
                aria-pressed={filters}
                onClick={() => filter(!filters)}
              >
                <ListFilter />
              </button>
            </div>
            {searching && (
              <input
                autoFocus
                aria-label="Search watchlist"
                type="search"
                value={query}
                placeholder="Search by symbol or name"
                className={fieldClass + " my-2"}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            {filters && (
              <div className="space-y-3 py-3">
                <select
                  aria-label="Sort watchlist"
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                  className="w-full h-12 bg-bg text-sm"
                >
                  <option value="saved">Saved order</option>
                  <option value="name">Symbol A–Z</option>
                  <option value="rise">Top gainers</option>
                  <option value="fall">Top losers</option>
                </select>
                <p className="text-sm">Scan list · {visible.length} matches</p>
                <div className="mt-3 grid gap-2">
                  <label>
                    Minimum absolute daily move (%)
                    <input
                      type="number"
                      min="0"
                      className={fieldClass}
                      value={move}
                      onChange={(e) => setMove(e.target.value)}
                    />
                  </label>
                  <label>
                    Minimum daily volume
                    <input
                      type="number"
                      min="0"
                      className={fieldClass}
                      value={volume}
                      onChange={(e) => setVolume(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Daily RSI"
                    className={fieldClass}
                    value={scan}
                    onChange={(e) => setScan(e.target.value)}
                  >
                    <option value="all">Any RSI</option>
                    <option value="low">RSI (14) ≤ 30</option>
                    <option value="high">RSI (14) ≥ 70</option>
                  </select>
                  <button
                    onClick={() => {
                      setMove("");
                      setVolume("");
                      setScan("all");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            )}
            {adding && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void onAdd();
                }}
                className="space-y-3 rounded-xl border border-line bg-bg p-3"
              >
                <label className="block text-xs font-medium text-muted">
                  List name
                  <input
                    className={`${fieldClass} mt-1`}
                    value={listName}
                    maxLength={32}
                    onChange={(event) => setListName(event.target.value)}
                    placeholder="My list"
                  />
                </label>
                <label className="block text-xs font-medium text-muted">
                  Instrument
                  <select
                    className={`${fieldClass} mt-1`}
                    value={symbol}
                    onChange={(event) => setSymbol(event.target.value)}
                  >
                    {UNIVERSE.map((inst) => (
                      <option key={inst.symbol} value={inst.symbol}>
                        {inst.symbol} · {inst.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={pending}
                    className="h-10 flex-1 rounded-xl bg-accent font-medium text-bg"
                  >
                    {pending ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    className="h-10 rounded-xl border border-line px-4 text-sm"
                    onClick={() => setAdding(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
            {watchError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-field p-3 text-sm"
              >
                <span>{watchError}</span>
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="font-semibold text-accent"
                >
                  Retry
                </button>
              </div>
            )}
          </div>
          {quoteError && (
            <p role="status" className="py-3 text-sm text-muted">
              {quoteError}
            </p>
          )}
          {items === null && !watchError ? (
            <div className="p-5 text-sm text-muted">
              <span className="sr-only">Loading your watchlist…</span>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="my-5 h-12 animate-pulse rounded-lg bg-field"
                />
              ))}
            </div>
          ) : !visible.length && !watchError ? (
            <div className="p-8 text-center">
              <p className="font-medium">
                {query || volume || move || scan !== "all"
                  ? "No matching instruments"
                  : "Your watchlist is empty"}
              </p>
              <p className="mt-1 text-sm text-muted">
                {query
                  ? "Try a different search."
                  : "Add an instrument to keep it close at hand."}
              </p>
            </div>
          ) : (
            visible.map((item, index) => {
              const quote = bySymbol.get(item.symbol);
              const inst = UNIVERSE.find((i) => i.symbol === item.symbol);
              return (
                <div
                  key={item.id}
                  className="flex items-center border-b border-line"
                >
                  <Link
                    to="/chart"
                    search={{ symbol: item.symbol }}
                    className="flex min-h-[80px] min-w-0 flex-1 items-center gap-3"
                  >
                    {!editing && <Instrument symbol={item.symbol} />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">
                        {item.symbol}
                      </span>
                      <span className="mt-1 block truncate text-[13px] text-muted">
                        {ticks[item.symbol] ? "Live · USDT · 24h" : inst?.name}
                      </span>
                    </span>
                    <span className="text-right tabular-nums">
                      <span
                        key={quote?.price}
                        className="price-tick block text-[19px] font-semibold tracking-tight"
                      >
                        {fmtPx(quote?.price ?? null)}
                      </span>
                      <span
                        className={`block text-[13px] font-medium ${quote?.changePct == null ? "text-muted" : quote.changePct >= 0 ? "text-up" : "text-down"}`}
                      >
                        {quote?.price == null
                          ? loadingQuotes
                            ? "Checking…"
                            : "Unavailable"
                          : fmtPct(quote.changePct)}
                      </span>
                    </span>
                  </Link>
                  {editing && (
                    <div className="flex">
                      {index > 0 &&
                        sort === "saved" &&
                        !query &&
                        !volume &&
                        !move &&
                        scan === "all" && (
                          <button
                            disabled={pending}
                            className="icon-key"
                            aria-label={`Move ${item.symbol} up`}
                            onClick={() => void lift(index)}
                          >
                            <ArrowUp />
                          </button>
                        )}
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={`Remove ${item.symbol}`}
                        onClick={() => void onRemove(item.id)}
                        className="grid size-12 place-items-center rounded-lg text-muted hover:bg-field hover:text-down"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          {visible.length > 0 && (
            <details className="py-1 text-sm">
              <summary className="cursor-pointer py-3 font-medium">
                Quote details
              </summary>
              {visible.map(({ symbol }) => {
                const q = bySymbol.get(symbol),
                  t = ticks[symbol];
                const at = t?.at || q?.asOf;
                return (
                  <div className="border-b border-line py-3" key={symbol}>
                    <b>{symbol}</b> ·{" "}
                    {t
                      ? "Binance USDT · 24h"
                      : q?.marketState === "CLOSED"
                        ? "Closed"
                        : "Delayed · daily"}
                    <p className="text-xs text-muted">
                      {at
                        ? new Date(at).toLocaleString()
                        : "Timestamp unavailable"}
                    </p>
                    <p>
                      High {fmtPx((t ? t.high : q?.high) ?? null)} · Low{" "}
                      {fmtPx((t ? t.low : q?.low) ?? null)}
                    </p>
                    <p>
                      Volume{" "}
                      {Number.isFinite(t ? t.volume : q?.volume)
                        ? (t ? t.volume : q?.volume)?.toLocaleString()
                        : "—"}
                    </p>
                    {t && (
                      <p>
                        Bid {fmtPx(t.bid)} · Ask {fmtPx(t.ask)}
                      </p>
                    )}
                  </div>
                );
              })}
            </details>
          )}
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              {visible.length} instruments · Delayed unless marked live
            </span>
            <button
              className="icon-key"
              aria-label="Refresh quotes"
              disabled={loadingQuotes}
              onClick={() => void pull()}
            >
              <RefreshCw />
            </button>
          </div>
          <section className="mt-7" aria-label="Market snapshot">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Market snapshot</h2>
              <span className="text-xs text-muted">
                {lastChecked
                  ? `Checked ${new Date(lastChecked).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : "Public market data"}{" "}
                · may be delayed
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {cardSymbols.map((inst) => {
                const row = bySymbol.get(inst.symbol);
                const change = row?.changePct;
                const rising = change != null && change >= 0;
                return (
                  <Link
                    key={inst.symbol}
                    to="/chart"
                    search={{ symbol: inst.symbol }}
                    className="market-tile min-w-0 rounded-2xl border border-line bg-surface p-3 hover:border-accent sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-muted">
                          {inst.symbol}
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {inst.name}
                        </p>
                      </div>
                      <Instrument symbol={inst.symbol} />
                    </div>
                    <p className="mt-4 text-xl font-semibold tabular-nums sm:text-2xl">
                      {rows === null && !quoteError
                        ? "…"
                        : fmtPx(row?.price ?? null)}
                    </p>
                    <div
                      className={`mt-1 flex items-center gap-1 text-xs font-medium tabular-nums ${change == null ? "text-muted" : rising ? "text-up" : "text-down"}`}
                    >
                      {change != null &&
                        (rising ? (
                          <ArrowUpRight className="size-4" />
                        ) : (
                          <ArrowDownRight className="size-4" />
                        ))}
                      {fmtPct(change ?? null)}
                      {row?.price == null && rows !== null
                        ? " · Unavailable"
                        : ""}
                    </div>
                    <Trend closes={row?.closes ?? []} />
                  </Link>
                );
              })}
            </div>
          </section>
        </section>
        <aside className="space-y-3">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-base font-semibold">Trading tools</h2>
            <div className="mt-4 space-y-2">
              <Link
                to="/chart"
                search={{ symbol: "XAUUSD" }}
                className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm font-medium hover:bg-field"
              >
                <CandlestickChart className="size-5 text-accent" />
                Open chart
              </Link>
              <Link
                to="/alerts"
                className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm font-medium hover:bg-field"
              >
                <Bell className="size-5 text-accent" />
                Price alerts
              </Link>
              <Link
                to="/journal"
                className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm font-medium hover:bg-field"
              >
                <BookOpen className="size-5 text-accent" />
                Trade journal
              </Link>
            </div>
          </section>
          <p className="px-2 text-xs leading-relaxed text-muted">
            Quote feeds are public market prints, not execution prices. Elite
            Pro does not place orders.
          </p>
        </aside>
      </div>
    </main>
  );
}

function Instrument({ symbol }: { symbol: string }) {
  const Icon =
    (
      {
        XAUUSD: Coins,
        BTCUSD: Bitcoin,
        ETHUSD: Layers,
        SPX: ChartNoAxesColumn,
        NDQ: ChartLine,
        EURUSD: Globe,
        USDJPY: Globe,
      } as Record<string, typeof Coins>
    )[symbol] ?? Landmark;
  return (
    <span className="grid size-9 shrink-0 place-items-center">
      <Icon strokeWidth={1.65} size={25} />
    </span>
  );
}
function Trend({ closes }: { closes: number[] }) {
  const id = useId();
  if (closes.length < 2) return null;
  const low = Math.min(...closes),
    range = Math.max(...closes) - low;
  const points = closes.map((v, i) => [
    (i * 160) / (closes.length - 1),
    range ? 32 - ((v - low) * 28) / range : 18,
  ]);
  const path = points
    .map(([x, y], i) => (i ? "L" : "M") + x + " " + y)
    .join(" ");
  const delta = closes.at(-1)! - closes[0];
  return (
    <svg
      viewBox="-3 0 166 40"
      preserveAspectRatio="none"
      role="img"
      aria-label={`Last ${closes.length} daily closes, ${closes.map(fmtPx).join(", ")}`}
      className={`mt-3 h-10 w-full ${delta === 0 ? "text-muted" : delta > 0 ? "text-up" : "text-down"}`}
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L160 40 H0 Z"} fill={`url(#${id})`} />
      <path
        d={path}
        stroke="currentColor"
        fill="none"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
      <circle cx="160" cy={points.at(-1)![1]} r="2.6" fill="currentColor" />
    </svg>
  );
}
