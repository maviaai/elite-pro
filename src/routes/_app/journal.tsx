import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { addJournal, listJournal } from "@/lib/account";
import { UNIVERSE } from "@/lib/universe";
import { whenLabel } from "@/lib/format";
import { PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/journal")({
  component: JournalPage,
});

function JournalPage() {
  const [rows, setRows] = useState<
    { id: number; symbol: string; note: string; createdAt: string }[]
  >([]);
  const [symbol, setSymbol] = useState("XAUUSD");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setRows(await listJournal());
  }

  useEffect(() => {
    reload().catch(() => setError("Could not load the journal"));
  }, []);

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Trade journal</PageTitle>
      <p className="mt-2 text-sm text-muted">
        Private notes on this account. Nothing here is an order.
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
        <textarea
          className={`${fieldClass} h-28 py-3`}
          placeholder="What did you see?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && <p className="text-sm text-down">{error}</p>}
        <button
          disabled={busy || note.trim().length < 2}
          type="button"
          className="h-12 w-full rounded-2xl bg-ink text-sm font-medium text-bg"
          onClick={() => {
            setBusy(true);
            setError(null);
            void addJournal({ data: { symbol, note } })
              .then(() => {
                setNote("");
                return reload();
              })
              .catch(() => setError("Could not save the note."))
              .finally(() => setBusy(false));
          }}
        >
          Save note
        </button>
      </div>
      <div className="mt-6 space-y-3">
        {rows.map((row) => (
          <article key={row.id} className="rounded-2xl border border-line p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {row.symbol} · {whenLabel(row.createdAt)}
            </p>
            <p className="mt-2 text-sm">{row.note}</p>
          </article>
        ))}
        {rows.length === 0 && (
          <p className="text-sm text-muted">No notes yet.</p>
        )}
      </div>
    </main>
  );
}
