import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { addWatch, listWatch, removeWatch } from "@/lib/account";
import { getQuotes, type Quote } from "@/lib/market";
import { EXPLORE_CARDS, UNIVERSE } from "@/lib/universe";
import { fmtPct, fmtPx } from "@/lib/format";
import { Badge, PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/")({ component: HomePage });

function HomePage() {
  const [rows, setRows] = useState<Quote[] | null>(null);
  const [items, setItems] = useState<{ id: number; list_name: string; symbol: string }[] | null>(null);
  const [list, setList] = useState("My list");
  const [adding, setAdding] = useState(false);
  const [listName, setListName] = useState("");
  const [symbol, setSymbol] = useState("EURUSD");
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const next = await listWatch();
    setItems(next);
    const names = [...new Set(next.map((item) => item.list_name))];
    setList((current) => (names.includes(current) ? current : names[0] ?? "My list"));
  }

  useEffect(() => {
    let cancel = false;
    const pull = () => {
      getQuotes().then((quotes) => { if (!cancel) setRows(quotes); }).catch(() => { if (!cancel) setError("Quotes unavailable"); });
    };
    pull();
    const timer = window.setInterval(pull, 30000);
    reload().catch((err: unknown) => { if (!cancel) setError(err instanceof Error ? err.message : "Could not load your list"); });
    return () => { cancel = true; window.clearInterval(timer); };
  }, []);

  const names = useMemo(() => [...new Set((items ?? []).map((item) => item.list_name))], [items]);
  const visible = (items ?? []).filter((item) => item.list_name === list);
  const bySymbol = new Map((rows ?? []).map((row) => [row.symbol, row]));
  const overview = EXPLORE_CARDS.map((symbol) => bySymbol.get(symbol)).filter((row): row is Quote => Boolean(row));
  const groups = ["Metals", "Indices", "Stocks and Forex", "Crypto"];

  async function onAdd() {
    setError(null);
    try {
      const name = (listName.trim() || list).slice(0, 32);
      await addWatch({ data: { list: name, symbol } });
      setAdding(false);
      setListName("");
      setList(name);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that symbol");
    }
  }

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Home</PageTitle>
      <p className="mt-2 text-sm text-muted">Market overview and your watchlist. Prices are public prints.</p>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {overview.length === 0 && Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-field" />)}
        {overview.map((row) => (
          <Link key={row.symbol} to="/chart" search={{ symbol: row.symbol }} className="rounded-2xl bg-field p-4">
            <p className="text-sm text-muted">{row.name}</p>
            <p className="mt-2 text-lg font-semibold tabular-nums">{fmtPx(row.price)}</p>
            <p className={`text-sm tabular-nums ${row.changePct == null ? "text-muted" : row.changePct >= 0 ? "text-up" : "text-down"}`}>{fmtPct(row.changePct)}</p>
          </Link>
        ))}
      </div>

      <h2 className="mt-8 text-xl font-semibold">Watchlist</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {names.map((name) => (
          <button key={name} type="button" onClick={() => setList(name)} className={`h-10 rounded-full px-4 text-sm font-medium ${name === list ? "bg-ink text-bg" : "bg-field text-fg"}`}>
            {name}
          </button>
        ))}
        <button type="button" onClick={() => setAdding((v) => !v)} className="h-10 rounded-full bg-field px-4 text-sm font-medium">
          + Add list
        </button>
      </div>
      {adding && (
        <div className="mt-4 space-y-2 rounded-2xl border border-line p-3">
          <input className={fieldClass} placeholder="List name" value={listName} onChange={(e) => setListName(e.target.value)} />
          <select className={fieldClass} value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            {UNIVERSE.map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol} · {item.name}</option>)}
          </select>
          <button type="button" onClick={() => void onAdd()} className="h-11 w-full rounded-2xl bg-accent text-sm font-medium text-bg">Save</button>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-down">{error}</p>}
      <div className="mt-4">
        {items === null && <p className="text-sm text-muted">Loading your list…</p>}
        {groups.map((group) => {
          const known = visible.filter((item) => (bySymbol.get(item.symbol)?.group ?? "Stocks and Forex") === group);
          if (!known.length) return null;
          return (
            <section key={group} className="mb-2">
              {group !== "Metals" && <p className="mt-4 mb-1 text-sm text-muted">{group}</p>}
              {known.map((item) => {
                const quote = bySymbol.get(item.symbol);
                const up = (quote?.changePct ?? 0) >= 0;
                return (
                  <div key={item.id} className="flex items-center gap-3 border-b border-line py-3">
                    <Link to="/chart" search={{ symbol: item.symbol }} className="flex min-w-0 flex-1 items-center gap-3">
                      <Badge text={quote?.badge ?? item.symbol.slice(0, 2)} tone={quote?.tone ?? "ink"} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{item.symbol}</span>
                        <span className="block truncate text-sm text-muted">{quote?.name ?? "Listed symbol"}</span>
                      </span>
                    </Link>
                    <span className="text-right">
                      <span className="block text-sm font-semibold tabular-nums">{fmtPx(quote?.price ?? null)}</span>
                      <span className={`block text-sm tabular-nums ${quote?.changePct == null ? "text-muted" : up ? "text-up" : "text-down"}`}>{fmtPct(quote?.changePct ?? null)}</span>
                    </span>
                    <button type="button" aria-label={`Remove ${item.symbol}`} className="text-xs text-faint" onClick={() => void removeWatch({ data: item.id }).then(reload)}>
                      ✕
                    </button>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </main>
  );
}
