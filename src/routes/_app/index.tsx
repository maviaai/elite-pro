import {useWatchStream} from "@/lib/use-watch-stream";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState, useId, useRef } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  CandlestickChart,
  CircleAlert,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { reorderWatch,addWatch, listWatch, removeWatch } from "@/lib/account";
import { getQuotes, type Quote } from "@/lib/market";
import { EXPLORE_CARDS, UNIVERSE } from "@/lib/universe";
import { fmtPct, fmtPx } from "@/lib/format";
import { Badge, fieldClass } from "@/components/bits";
import { useCurrentUser } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/_app/")({ component: HomePage });
type WatchItem = { id: number; list_name: string; symbol: string };

function HomePage() {
  const user = useCurrentUser();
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
  const [scan,setScan]=useState("all"),[volume,setVolume]=useState(""),[move,setMove]=useState("");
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
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [pull, reload]);

  const names = useMemo(
    () => [...new Set((items ?? []).map((item) => item.list_name))],
    [items],
  );
  const ticks=useWatchStream(!!items?.some(i=>i.list_name===list&&["BTCUSD","ETHUSD"].includes(i.symbol)));
  const bySymbol = new Map((rows ?? []).map((row) => [row.symbol, row]));
  for(const inst of UNIVERSE){
    const tick=ticks[inst.symbol]
    if(tick)bySymbol.set(inst.symbol,{...inst,...bySymbol.get(inst.symbol),price:tick.price,changePct:tick.changePct})
  }
  const cardSymbols = EXPLORE_CARDS.map((sym) =>
    UNIVERSE.find((inst) => inst.symbol === sym)!,
  );
  const visible = (items ?? []).filter(
    (item) =>
      item.list_name === list &&
      `${item.symbol} ${UNIVERSE.find((inst) => inst.symbol === item.symbol)?.name ?? ""}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  ).filter(item=>{
 const q=bySymbol.get(item.symbol)
 return (!volume||(q?.volume!=null&&q.volume>=Number(volume)))&&(!move||(q?.changePct!=null&&Math.abs(q.changePct)>=Number(move)))&&(scan==="all"||(q?.rsi!=null&&(scan==="low"?q.rsi<=30:q.rsi>=70)))
 });
 async function lift(index:number){
 const ids=visible.map(v=>v.id)
 ;[ids[index],ids[index-1]]=[ids[index-1],ids[index]]
 setPending(true)
 try{await reorderWatch({data:{list,ids}});await reload()}catch{setWatchError("Could not save order.")}finally{setPending(false)}
 }
  if (sort !== "saved") visible.sort((a,b) => {
    if (sort === "name") return a.symbol.localeCompare(b.symbol);
    const left = bySymbol.get(a.symbol)?.changePct;
    const right = bySymbol.get(b.symbol)?.changePct;
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return sort === "fall" ? left - right : right - left;
  });

  async function onAdd() {
    if (pending) return;
    setPending(true);
    setWatchError("");
    try {
      const name = (listName.trim() || list).slice(0, 32);
      await addWatch({ data: { list: name, symbol } });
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
    <main className="rise px-4 pt-6 sm:px-7 lg:px-8 lg:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Market overview
          </h1>
          <p className="mt-2 text-sm text-muted">
            {user?.displayName
              ? `Welcome, ${user.displayName.split(" ")[0]}. `
              : ""}
            Monitor markets and manage your watchlist.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void pull()}
          disabled={loadingQuotes}
          className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium"
        >
          <RefreshCw
            className={`size-4 ${loadingQuotes ? "animate-spin" : ""}`}
          />
          {loadingQuotes ? "Refreshing…" : "Refresh"}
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
                    <p className="mt-1 text-sm font-semibold">{inst.name}</p>
                  </div>
                  <Badge text={inst.badge} tone={inst.tone} />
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
                  {row?.price == null && rows !== null ? " · Unavailable" : ""}
                </div>
                <Trend closes={row?.closes ?? []} />
              </Link>
            );
          })}
        </div>
        {quoteError && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface p-3 text-sm text-muted"
          >
            <CircleAlert className="size-4 shrink-0 text-accent" />
            {quoteError} Quotes are not estimated.
          </div>
        )}
      </section>
      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0 rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:p-5">
            <div>
              <h2 className="text-lg font-semibold">Watchlist</h2>
              <p className="mt-1 text-xs text-muted">
                {items === null
                  ? "Loading your instruments"
                  : `${visible.length} instruments`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAdding((v) => !v);
                setListName(list);
              }}
              className="flex h-10 items-center gap-2 rounded-xl bg-accent px-3 text-sm font-semibold text-bg"
            >
              <Plus className="size-4" />
              Add symbol
            </button>
          </div>
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap gap-2">
              {(names.length ? names : ["My list"]).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === list}
                  onClick={() => setList(name)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium ${name === list ? "bg-accent-soft text-accent" : "bg-field text-muted"}`}
                >
                  {name}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3">
              <Search className="size-4 shrink-0 text-muted" />
              <input
                aria-label="Search watchlist"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search watchlist"
                className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
              <select aria-label="Sort watchlist" value={sort} onChange={event=>setSort(event.target.value)} className="max-w-[45%] border-l border-line bg-bg pl-2 text-xs text-muted">
                <option value="saved">Saved order</option><option value="name">Symbol A–Z</option>
                <option value="rise">Top gainers</option><option value="fall">Top losers</option>
              </select>
            </div>
            <details className="rounded-xl bg-field p-3 text-sm"><summary className="cursor-pointer font-medium">Scan list · {visible.length} matches</summary>
 <div className="mt-3 grid gap-2"><label>Minimum absolute daily move (%)<input type="number" min="0" className={fieldClass} value={move} onChange={e=>setMove(e.target.value)}/></label>
 <label>Minimum daily volume<input type="number" min="0" className={fieldClass} value={volume} onChange={e=>setVolume(e.target.value)}/></label>
 <select aria-label="Daily RSI" className={fieldClass} value={scan} onChange={e=>setScan(e.target.value)}><option value="all">Any RSI</option><option value="low">RSI (14) ≤ 30</option><option value="high">RSI (14) ≥ 70</option></select>
 <button onClick={()=>{setMove("");setVolume("");setScan("all")}}>Clear filters</button></div></details>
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
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-y border-line bg-bg px-4 py-2.5 text-xs font-medium text-muted sm:px-5">
            <span>Instrument</span>
            <span>Price / Change</span>
            <span className="w-7">
              <span className="sr-only">Action</span>
            </span>
          </div>
          {items === null && !watchError ? (
            <div className="p-5 text-sm text-muted">
              Loading your watchlist…
            </div>
          ) : !visible.length && !watchError ? (
            <div className="p-8 text-center">
              <p className="font-medium">
                {query||volume||move||scan!=="all" ? "No matching instruments" : "Your watchlist is empty"}
              </p>
              <p className="mt-1 text-sm text-muted">
                {query
                  ? "Try a different search."
                  : "Add an instrument to keep it close at hand."}
              </p>
            </div>
          ) : (
            visible.map((item,index) => {
              const quote = bySymbol.get(item.symbol);
              const inst = UNIVERSE.find((i) => i.symbol === item.symbol);
              return (
                <div
                  key={item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:px-5"
                >
                  <Link
                    to="/chart"
                    search={{ symbol: item.symbol }}
                    className="flex min-w-0 items-center gap-3"
                  >
                    <Badge
                      text={inst?.badge ?? item.symbol.slice(0, 2)}
                      tone={inst?.tone ?? "ink"}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {item.symbol}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {ticks[item.symbol]?"Live · USDT · UTC day":quote?.price==null?"Unavailable":quote.marketState==="CLOSED"?"Market closed":item.symbol==="XAUUSD"?"GC=F · delayed":"Delayed · "+inst?.name}
                      </span>
                    </span>
                  </Link>
                  <span className="text-right">
                    <span className="block text-sm font-semibold tabular-nums">
                      {fmtPx(quote?.price ?? null)}
                    </span>
                    <span
                      className={`block text-xs tabular-nums ${quote?.changePct == null ? "text-muted" : quote.changePct >= 0 ? "text-up" : "text-down"}`}
                    >
                      {fmtPct(quote?.changePct ?? null)}
                    </span>
                  </span>
                  <div className="flex flex-col">
 {index>0&&sort==="saved"&&!query&&!volume&&!move&&scan==="all"&&<button disabled={pending} className="size-9 rounded-full bg-field" aria-label={`Move ${item.symbol} up`} onClick={()=>void lift(index)}>↑</button>}
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={`Remove ${item.symbol}`}
                    onClick={() => void onRemove(item.id)}
                    className="grid size-8 place-items-center rounded-lg text-muted hover:bg-field hover:text-down"
                  >
                    <X className="size-4" />
                  </button></div>
                </div>
              );
            })
          )}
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

function Trend({ closes }: { closes: number[] }) {
  const id = useId();
  if (closes.length < 2) return null;
  const low = Math.min(...closes), range = Math.max(...closes) - low;
  const points = closes.map((v,i) => [i*160/(closes.length-1), range ? 32-(v-low)*28/range : 18]);
  const path = points.map(([x,y],i)=> (i ? "L" : "M") + x + " " + y).join(" ");
  const delta = closes.at(-1)! - closes[0];
  return <svg viewBox="-3 0 166 40" preserveAspectRatio="none" role="img"
    aria-label={`Last ${closes.length} daily closes, ${closes.map(fmtPx).join(", ")}`}
    className={`mt-3 h-10 w-full ${delta === 0 ? "text-muted" : delta > 0 ? "text-up" : "text-down"}`}>
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".22"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
    <path d={path+" L160 40 H0 Z"} fill={`url(#${id})`}/>
    <path d={path} stroke="currentColor" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
    <circle cx="160" cy={points.at(-1)![1]} r="2.6" fill="currentColor"/>
  </svg>;
}
