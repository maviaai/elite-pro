import { deliveryAvailable } from "@/lib/delivery";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { addAlert, listAlerts, removeAlert } from "@/lib/account";
import { getQuotes, type Quote } from "@/lib/market";
import { UNIVERSE } from "@/lib/universe";
import { fmtPx } from "@/lib/format";
import { PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/alerts")({ component: AlertsPage });

function AlertsPage() {
  const [rows, setRows] = useState<
    {
      id: number;
      symbol: string;
      target: number;
      direction: string;
      metric: string;
      delivery: string;
    }[]
  >([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [available, allow] = useState(false),
    [email, toggle] = useState(false);
  const [metric, setMetric] = useState("price");
  const [target, setTarget] = useState("");
  const [direction, setDirection] = useState("above");
  const [saving, save] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setRows(await listAlerts());
  }

  useEffect(() => {
    deliveryAvailable()
      .then(allow)
      .catch(() => allow(false));
    reload().catch(() => setError("Could not load alerts"));
    const refresh = () =>
      !document.hidden &&
      getQuotes()
        .then(setQuotes)
        .catch(() => setQuotes([]));
    void refresh();
    const id = setInterval(refresh, 30000);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      clearInterval(id);
    };
  }, []);

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Market alerts</PageTitle>
      <p className="mt-2 text-sm text-muted">
        Checks delayed snapshots every 30 seconds while open. Gold uses futures.{" "}
        {!available && "Background delivery is unavailable for this account."}
      </p>
      <div className="mt-5 space-y-2">
        <select
          className={fieldClass}
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
        >
          {UNIVERSE.map((item) => (
            <option key={item.symbol} value={item.symbol}>
              {item.symbol}
            </option>
          ))}
        </select>
        <select
          className={fieldClass}
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
        >
          <option value="above">Above</option>
          <option value="below">Below</option>
        </select>
        <select
          aria-label="Alert metric"
          className={fieldClass}
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
        >
          <option value="price">Price</option>
          <option value="rsi">Daily RSI (14)</option>
        </select>
        <input
          className={fieldClass}
          inputMode="decimal"
          placeholder={metric === "price" ? "Price" : "RSI threshold"}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        {available && (
          <label className="block p-2">
            <input
              type="checkbox"
              checked={email}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Email me once when triggered
          </label>
        )}
        {error && <p className="text-sm text-down">{error}</p>}
        <button
          type="button"
          className="h-12 w-full rounded-2xl bg-accent text-sm font-medium text-bg"
          disabled={saving || !target || Number(target) <= 0}
          onClick={() => {
            if (saving) return;
            save(true);
            setError(null);
            void addAlert({
              data: {
                symbol,
                email,
                metric,
                target: Number(target),
                direction,
              },
            })
              .then(() => {
                setTarget("");
                return reload();
              })
              .catch(() =>
                setError("Could not save. Check your target and plan limit."),
              )
              .finally(() => save(false));
          }}
        >
          Save alert
        </button>
      </div>
      <div className="mt-6">
        {rows.map((row) => {
          const price =
            quotes.find((quote) => quote.symbol === row.symbol)?.[
              row.metric === "rsi" ? "rsi" : "price"
            ] ?? null;
          const hit =
            price != null &&
            (row.direction === "above"
              ? price >= row.target
              : price <= row.target);
          return (
            <div
              key={row.id}
              className="flex items-center justify-between border-b border-line py-3 text-sm"
            >
              <span>
                <span className="font-semibold">{row.symbol}</span>{" "}
                {row.metric === "rsi" ? "RSI" : "Price"} {row.direction}{" "}
                {fmtPx(row.target)} {row.delivery}
                <span className="mt-1 block text-muted">
                  {price == null
                    ? "Unavailable"
                    : hit
                      ? "Triggered on the latest print"
                      : `Last print ${fmtPx(price)}`}
                </span>
              </span>
              <button
                type="button"
                className="text-muted"
                onClick={() =>
                  void removeAlert({ data: row.id })
                    .then(reload)
                    .catch(() =>
                      setError("Could not remove the alert. Please try again."),
                    )
                }
              >
                Remove
              </button>
            </div>
          );
        })}
        {rows.length === 0 && (
          <p className="text-sm text-muted">No alerts yet.</p>
        )}
      </div>
    </main>
  );
}
