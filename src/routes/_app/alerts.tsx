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
    { id: number; symbol: string; target: number; direction: string }[]
  >([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [target, setTarget] = useState("");
  const [direction, setDirection] = useState("above");
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setRows(await listAlerts());
  }

  useEffect(() => {
    reload().catch((err: unknown) =>
      setError(err instanceof Error ? err.message : "Could not load alerts"),
    );
    getQuotes()
      .then(setQuotes)
      .catch(() => setQuotes([]));
  }, []);

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Price alerts</PageTitle>
      <p className="mt-2 text-sm text-muted">
        Targets are checked against the latest retrieved quote while this page
        is open. Push notifications are not enabled.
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
        <input
          className={fieldClass}
          inputMode="decimal"
          placeholder="Price"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        {error && <p className="text-sm text-down">{error}</p>}
        <button
          type="button"
          className="h-12 w-full rounded-2xl bg-accent text-sm font-medium text-bg"
          onClick={() => {
            void addAlert({
              data: { symbol, target: Number(target), direction },
            })
              .then(() => {
                setTarget("");
                return reload();
              })
              .catch((err: unknown) =>
                setError(err instanceof Error ? err.message : "Could not save"),
              );
          }}
        >
          Save alert
        </button>
      </div>
      <div className="mt-6">
        {rows.map((row) => {
          const price =
            quotes.find((quote) => quote.symbol === row.symbol)?.price ?? null;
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
                {row.direction} {fmtPx(row.target)}
                <span className="mt-1 block text-muted">
                  {hit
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
