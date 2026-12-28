import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Minus, Pencil, Square, TrendingUp } from "lucide-react";
import { getCandles, getQuotes, type Bar, type Quote } from "@/lib/market";
import { findInst, FRAMES, UNIVERSE } from "@/lib/universe";
import { fmtPct, fmtPx } from "@/lib/format";
import { PriceChart } from "@/components/price-chart";
import { useTheme } from "@/lib/theme";

export const Route = createFileRoute("/_app/chart")({
  validateSearch: (search: Record<string, unknown>) => ({
    symbol: typeof search.symbol === "string" && search.symbol ? search.symbol.toUpperCase() : "XAUUSD",
  }),
  component: ChartPage,
});

function ChartPage() {
  const { symbol } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { resolved } = useTheme();
  const inst = findInst(symbol) ?? UNIVERSE[0];
  const [frame, setFrame] = useState("5m");
  const [bars, setBars] = useState<Bar[]>([]);
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [style, setStyle] = useState<"candle" | "line">("candle");
  const [sma, setSma] = useState(false);
  const [crosshair, setCrosshair] = useState(true);
  const [drawing, setDrawing] = useState(false);
  const [full, setFull] = useState(false);
  const [picker, setPicker] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    getCandles({ data: { symbol: inst.symbol, frame } })
      .then((result) => {
        if (cancel) return;
        setBars(result.bars);
        setNote(result.note);
      })
      .catch(() => { if (!cancel) setNote("Chart feed unavailable"); })
      .finally(() => { if (!cancel) setLoading(false); });
    getQuotes().then((rows) => {
      if (!cancel) setQuote(rows.find((row) => row.symbol === inst.symbol) ?? null);
    }).catch(() => undefined);
    return () => { cancel = true; };
  }, [inst.symbol, frame]);

  const up = (quote?.changePct ?? 0) >= 0;

  return (
    <main className={`rise px-4 pt-6 ${full ? "fixed inset-0 z-40 overflow-y-auto bg-bg" : ""}`}>
      <button type="button" onClick={() => setPicker((v) => !v)} className="w-full rounded-2xl border-2 border-accent px-4 py-3 text-left text-base font-medium">
        {inst.title}
      </button>
      {picker && (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-2xl border border-line">
          {UNIVERSE.map((item) => (
            <button key={item.symbol} type="button" className="block w-full px-4 py-3 text-left text-sm hover:bg-field" onClick={() => { setPicker(false); void navigate({ search: { symbol: item.symbol } }); }}>
              {item.symbol} · {item.name}
            </button>
          ))}
        </div>
      )}
      <p className="mt-3 text-sm tabular-nums">
        <span className="font-semibold">{fmtPx(quote?.price ?? null)}</span>{" "}
        <span className={quote?.changePct == null ? "text-muted" : up ? "text-up" : "text-down"}>{fmtPct(quote?.changePct ?? null)}</span>
        <span className="text-muted"> · public print</span>
      </p>
      <div className="mt-4 flex justify-center gap-2 rounded-full border border-line px-3 py-2">
        <Tool on={style === "candle"} label="Candles" click={() => setStyle("candle")}><Square className="h-4 w-4" /></Tool>
        <Tool on={style === "line"} label="Line" click={() => setStyle("line")}><Minus className="h-4 w-4" /></Tool>
        <Tool on={drawing} label="Draw level" click={() => setDrawing((v) => !v)}><Pencil className="h-4 w-4" /></Tool>
        <Tool on={sma} label="SMA 20" click={() => setSma((v) => !v)}><TrendingUp className="h-4 w-4" /></Tool>
        <Tool on={crosshair} label="Crosshair" click={() => setCrosshair((v) => !v)}><span className="text-xs font-semibold">+</span></Tool>
      </div>
      <div className="mt-4">
        {loading && <div className="h-[52vh] min-h-72 animate-pulse rounded-2xl bg-field" />}
        {!loading && bars.length > 0 && (
          <PriceChart bars={bars} frame={frame} style={style} sma={sma} crosshair={crosshair} drawing={drawing} theme={resolved} />
        )}
        {!loading && bars.length === 0 && <p className="py-16 text-center text-sm text-muted">{note || "No candles for this symbol."}</p>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setPicker(true)} className="h-10 rounded-full bg-field px-4 text-sm font-medium">{inst.symbol}</button>
        {FRAMES.map((item) => (
          <button key={item.id} type="button" onClick={() => setFrame(item.id)} className={`h-10 rounded-full px-4 text-sm font-medium ${frame === item.id ? "bg-ink text-bg" : "bg-field"}`}>
            {item.label}
          </button>
        ))}
        <button type="button" className="h-10 rounded-full bg-field px-4 text-sm font-medium" onClick={() => setSma((v) => !v)}>Indicators</button>
        <button type="button" className="h-10 rounded-full bg-field px-4 text-sm font-medium" onClick={() => setFull((v) => !v)}>{full ? "Exit" : "Full"}</button>
      </div>
    </main>
  );
}

function Tool({ children, on, label, click }: { children: ReactNode; on: boolean; label: string; click: () => void }) {
  return (
    <button type="button" aria-label={label} aria-pressed={on} onClick={click} className={`grid h-9 w-9 place-items-center rounded-full ${on ? "bg-accent-soft text-accent" : "text-fg"}`}>
      {children}
    </button>
  );
}
