import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useRef } from "react";
import { PageTitle, fieldClass } from "@/components/bits";
import { portfolio, symbols } from "@/lib/portfolio";
import { startCash, type Ticket } from "@/lib/paper";
export const Route = createFileRoute("/_app/paper")({ component: Paper });
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
function Paper() {
  const [data, setData] = useState<Awaited<ReturnType<typeof portfolio>>>(),
    [error, setError] = useState(""),
    [symbol, setSymbol] = useState(symbols[0]),
    [kind, setKind] = useState<Ticket["kind"]>("market"),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const version = useRef<number | undefined>(undefined);
  const refresh = useCallback(
    async (action: { ticket?: Ticket; close?: string } = {}) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        const next = await portfolio({
          data: { ...action, version: version.current },
        });
        version.current = next.version;
        setData(next);
        if (action.ticket || action.close) setError("");
      } catch {
        setError(
          "Could not update. Check available funds, quantity, exit prices and quote availability, then refresh.",
        );
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [],
  );
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [refresh]);
  const orders = data?.book.orders ?? [],
    closed = orders.filter((o) => o.status === "closed"),
    open = orders.filter((o) => o.status === "open");
  const equity =
    data && open.every((o) => data.marks[o.symbol])
      ? open.reduce(
          (v, o) => v + data.marks[o.symbol] * o.units,
          data.book.cash,
        )
      : null;
  const mark = data?.marks[symbol];
  return (
    <main className="rise mx-auto max-w-3xl space-y-5 px-5 py-8">
      <PageTitle>Paper trading</PageTitle>
      <p className="text-sm text-muted">
        Practice only · Long positions in USD. Starts with $100,000 virtual
        cash. Delayed snapshots up to 20 minutes old. Orders and exits only
        check on refresh or every 30 seconds here. No fees or intrabar fills.
      </p>
      <section className="plan-banner rounded-3xl border border-line p-5">
        <p>Account equity</p>
        <h2 className="text-3xl font-bold tabular-nums">
          {equity == null ? "—" : usd.format(equity)}
        </h2>
        <p className="my-2">
          Cash {data ? usd.format(data.book.cash) : "—"} · Total P/L{" "}
          {equity == null ? "—" : usd.format(equity - startCash)}
        </p>
        <p className="text-sm">
          {open.length} open · {closed.length} closed ·{" "}
          {closed.filter((o) => o.exit! > o.entry!).length} winners
        </p>
      </section>
      <form
        className="grid grid-cols-2 gap-3 rounded-3xl border border-line bg-surface p-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void refresh({
            ticket: {
              symbol,
              kind,
              units: Number(f.get("units")),
              trigger: Number(f.get("trigger")),
              loss: Number(f.get("loss")),
              take: Number(f.get("take")),
            },
          });
        }}
      >
        <label>
          Symbol
          <select
            className={fieldClass}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
          >
            {symbols.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Order
          <select
            className={fieldClass}
            value={kind}
            onChange={(e) => setKind(e.target.value as Ticket["kind"])}
          >
            {["market", "limit", "stop"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {[
          "units",
          ...(kind === "market" ? [] : ["trigger"]),
          "loss",
          "take",
        ].map((n, i) => (
          <label key={n}>
            {
              (
                {
                  units: "Quantity",
                  trigger: "Entry level",
                  loss: "Stop loss",
                  take: "Take profit",
                } as Record<string, string>
              )[n]
            }
            <input
              className={fieldClass}
              type="number"
              name={n}
              step="any"
              min="0.000001"
              required={i === 0 || n === "trigger"}
              placeholder={n === "loss" || n === "take" ? "Optional" : ""}
            />
          </label>
        ))}
        <button className="primary-action col-span-2" disabled={busy || !mark}>
          {!mark
            ? busy
              ? "Checking prices…"
              : "No recent price"
            : "Simulate buy · " + usd.format(mark)}
        </button>
      </form>
      {error && (
        <p role="alert" className="text-down">
          {error}
        </p>
      )}
      <div className="flex justify-between">
        <h2 className="font-semibold">Orders & performance</h2>
        <button
          disabled={busy}
          onClick={() => {
            setError("");
            void refresh();
          }}
        >
          Refresh
        </button>
      </div>
      {data && !orders.length && <p>No simulated orders yet.</p>}
      {orders.map((o) => {
        const price = o.exit ?? data?.marks[o.symbol];
        return (
          <article
            className="rounded-2xl border border-line p-4 text-sm"
            key={o.id}
          >
            <strong>
              {o.symbol} · {o.units} × {o.kind} · {o.status}
            </strong>
            <p>
              {new Date(o.created).toLocaleString()} · {o.reason}
            </p>
            <p>
              Entry {o.entry ?? o.trigger} · SL {o.loss || "—"} · TP{" "}
              {o.take || "—"}
            </p>
            {o.entry && (
              <p>
                {o.exit ? "Exit" : "Mark"} {price ?? "—"} · P/L{" "}
                {price ? usd.format((price - o.entry) * o.units) : "—"}
              </p>
            )}
            {(o.status === "waiting" || o.status === "open") && (
              <button
                className="mt-2 rounded-xl bg-field p-3"
                disabled={busy}
                onClick={() => void refresh({ close: o.id })}
              >
                {o.status === "open" ? "Close position" : "Cancel order"}
              </button>
            )}
          </article>
        );
      })}
    </main>
  );
}
