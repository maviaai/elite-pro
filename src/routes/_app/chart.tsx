import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Ellipsis, Pencil, Search, Trash2, X, Radio, RefreshCw, ArrowRight } from "lucide-react";
import type { Bar } from "@/lib/market";
import { useMarketChart, type ChartStatus } from "@/lib/use-market-chart";
import { findFrame, findInst, framesFor, UNIVERSE, type Frame } from "@/lib/universe";
import { fmtChange, fmtPct } from "@/lib/format";
import { fieldClass } from "@/components/bits";
import { PriceChart, type ChartStyle, type ChartTool, type PriceChartHandle } from "@/components/price-chart";
import {
  INDICATOR_DEFAULTS,
  INDICATOR_LIST,
  candleCloseMs,
  fmtRemain,
  type Drawing,
  type DrawKind,
  type IndicatorId,
  type IndicatorSettings,
} from "@/lib/chart-math";
import { useTheme, type ThemeChoice } from "@/lib/theme";

export const Route = createFileRoute("/_app/chart")({
  validateSearch: (search: Record<string, unknown>) => ({
    symbol: typeof search.symbol === "string" && search.symbol ? search.symbol.toUpperCase() : "XAUUSD",
  }),
  component: ChartPage,
});

type Sheet = "symbol" | "frame" | "draw" | "ind" | "more" | null;

const TOOLS: { id: ChartTool; label: string }[] = [
  { id: "cursor", label: "Pan" },
  { id: "trend", label: "Trend line" },
  { id: "hline", label: "Horizontal" },
  { id: "vline", label: "Vertical" },
  { id: "ray", label: "Ray" },
  { id: "rect", label: "Rectangle" },
  { id: "fib", label: "Fibonacci" },
  { id: "channel", label: "Channel" },
  { id: "brush", label: "Brush" },
  { id: "text", label: "Text" },
  { id: "measure", label: "Measure" },
  { id: "move", label: "Move selected" },
];

const PREFS_KEY = "elite-chart-prefs";

function readPrefs(): { frame: string; style: ChartStyle; indicators: IndicatorId[]; settings: IndicatorSettings; crosshair: boolean; grid: boolean; showDrawings: boolean } {
  const base = { frame: "5m", style: "candle" as ChartStyle, indicators: [] as IndicatorId[], settings: INDICATOR_DEFAULTS, crosshair: true, grid: false, showDrawings: true };
  if (typeof window === "undefined") return base;
  try {
    const parsed = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") as Partial<typeof base> & { settings?: Partial<IndicatorSettings> };
    return {
      ...base,
      ...parsed,
      settings: { ...INDICATOR_DEFAULTS, ...(parsed.settings ?? {}) },
      indicators: Array.isArray(parsed.indicators) ? parsed.indicators.filter((id): id is IndicatorId => INDICATOR_LIST.some((item) => item.id === id)) : [],
    };
  } catch {
    return base;
  }
}

function readDrawings(symbol: string): Drawing[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(`elite-draw:${symbol}`) || "[]") as Drawing[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function ChartPage() {
  const { symbol } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { resolved, choice, setChoice } = useTheme();
  const inst = findInst(symbol) ?? UNIVERSE[0];
  const chartRef = useRef<PriceChartHandle>(null);
  const [prefsReady, setPrefsReady] = useState(false);
  const [frame, setFrame] = useState("5m");
  const [style, setStyle] = useState<ChartStyle>("candle");
  const [indicators, setIndicators] = useState<IndicatorId[]>([]);
  const [settings, setSettings] = useState<IndicatorSettings>(INDICATOR_DEFAULTS);
  const [crosshair, setCrosshair] = useState(true);
  const [grid, setGrid] = useState(true);
  const [showDrawings, setShowDrawings] = useState(true);
  const effectiveFrame = frame === "1s" && inst.group !== "Crypto" ? "1m" : findFrame(frame).id;
  const { bars, price, change, changePct, source, note, status, loading, asOf, retry } = useMarketChart(inst.symbol, effectiveFrame);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [spacing, setSpacing] = useState(6);
  const [spacingOpen, setSpacingOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [indQuery, setIndQuery] = useState("");
  const [tool, setTool] = useState<ChartTool>("cursor");
  const [textLabel, setTextLabel] = useState("Note");
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hover, setHover] = useState<Bar | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const saved = readPrefs();
    setFrame(saved.frame);
    setStyle(saved.style);
    setIndicators(saved.indicators);
    setSettings(saved.settings);
    setCrosshair(saved.crosshair);
    setGrid(saved.grid);
    setShowDrawings(saved.showDrawings);
    setPrefsReady(true);
  }, []);

  useEffect(() => {
    if (!prefsReady) return;
    localStorage.setItem(PREFS_KEY, JSON.stringify({ frame, style, indicators, settings, crosshair, grid, showDrawings }));
  }, [prefsReady, frame, style, indicators, settings, crosshair, grid, showDrawings]);

  useEffect(() => {
    setDrawings(readDrawings(inst.symbol));
    setSelectedId(null);
    setTool("cursor");
  }, [inst.symbol]);

  useEffect(() => {
    if (frame === "1s" && inst.group !== "Crypto") setFrame("1m");
  }, [frame, inst.group]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => { setHover(null); }, [inst.symbol, effectiveFrame]);

  const saveDrawings = useCallback((next: Drawing[]) => {
    setDrawings(next);
    localStorage.setItem(`elite-draw:${inst.symbol}`, JSON.stringify(next));
  }, [inst.symbol]);

  const onHover = useCallback((bar: Bar | null) => {
    setHover((prev) => {
      if (!bar) return prev ? null : prev;
      if (prev && prev.time === bar.time && prev.close === bar.close && prev.high === bar.high && prev.low === bar.low) return prev;
      return bar;
    });
  }, []);

  const frames = framesFor(inst.group);
  const activeFrame = findFrame(effectiveFrame);
  const last = bars[bars.length - 1];
  const up = (changePct ?? 0) >= 0;
  const remain = last && status === "live" && source === "binance" ? Math.max(0, candleCloseMs(last.time, activeFrame.id, activeFrame.seconds) - now) : 0;
  const title = inst.symbol === "XAUUSD" && source === "yahoo" ? "Gold futures (GC=F)" : inst.title;
  const feedTime = asOf ? new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(asOf) : null;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return UNIVERSE;
    return UNIVERSE.filter((item) => `${item.symbol} ${item.name} ${item.title}`.toLowerCase().includes(q));
  }, [query]);
  const indicatorRows = INDICATOR_LIST.filter((item) => item.name.toLowerCase().includes(indQuery.trim().toLowerCase()));
  const selected = drawings.find((item) => item.id === selectedId) ?? null;

  const pickSymbol = (next: string) => {
    setSheet(null);
    setQuery("");
    void navigate({ search: { symbol: next } });
  };
  const pickFrame = (next: Frame) => {
    setFrame(next.id);
    setSheet(null);
  };
  const toggleIndicator = (id: IndicatorId) => {
    setIndicators((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <main className="flex h-full min-h-0 flex-col bg-bg">
      <header className="flex items-center gap-2 px-3 pt-3">
        <button type="button" onClick={() => setSheet("symbol")} className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-bg px-1.5 pr-3 shadow-[var(--shadow-dock)]">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-field text-xs font-bold text-accent">{inst.badge}</span>
          <span className="truncate text-sm font-semibold">{title}</span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted" />
        </button>
        <button type="button" aria-label="Chart settings" onClick={() => setSheet("more")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-bg shadow-[var(--shadow-dock)]">
          <Ellipsis className="h-5 w-5" />
        </button>
        <Link to="/" aria-label="Close chart" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-bg shadow-[var(--shadow-dock)]">
          <X className="h-5 w-5" />
        </Link>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pb-1 pt-3">
        <p className="min-w-0 font-semibold tabular-nums tracking-tight text-xl">
          {quotePx(price)}{" "}
          <span className={`text-xs font-medium ${change == null ? "text-muted" : up ? "text-up" : "text-down"}`}>
            {fmtChange(change, price)} ({fmtPct(changePct)})
          </span>
        </p>
        <div className="flex items-center gap-1.5 rounded-full border border-line bg-field px-2.5 py-1 text-[11px] font-semibold" role="status" aria-live="polite">
          <span className={`size-2 rounded-full ${status === "live" ? "bg-up motion-safe:animate-pulse" : status === "down" ? "bg-down" : "bg-accent"}`} />
          {labelFor(status)}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 text-[11px] text-muted">
        <span className="min-w-0 truncate" title={note}>{note}</span>
        {feedTime && <span className="shrink-0 tabular-nums" title="Time of last provider update (local time)">{feedTime}</span>}
      </div>
      <div className="relative flex items-center gap-2 px-4 pb-2">
        <button type="button" aria-label="Bar spacing" onClick={() => setSpacingOpen((open) => !open)} className="flex h-8 items-center gap-1 rounded-lg border border-line bg-bg px-2 text-sm font-medium">
          <ChevronDown className="h-3.5 w-3.5 text-muted" />
          {spacing}
        </button>
        <button type="button" onClick={() => chartRef.current?.follow()} disabled={!bars.length} className="ml-auto flex h-8 items-center gap-1.5 rounded-lg border border-line bg-bg px-2 text-xs font-medium disabled:opacity-40"><Radio className="size-3.5" />Latest <ArrowRight className="size-3" /></button>
        <button type="button" aria-label="Reconnect price feed" title="Reconnect price feed" onClick={retry} className="grid size-8 place-items-center rounded-lg border border-line bg-bg"><RefreshCw className="size-3.5" /></button>
        {spacingOpen && (
          <div className="absolute left-4 top-9 z-20 flex gap-1 rounded-xl border border-line bg-bg p-1 shadow-[var(--shadow-dock)]">
            {[4, 6, 8, 12].map((item) => (
              <button key={item} type="button" onClick={() => { setSpacing(item); setSpacingOpen(false); }} className={`h-9 w-9 rounded-lg text-sm ${spacing === item ? "bg-ink text-bg" : "bg-field"}`}>{item}</button>
            ))}
          </div>
        )}
      </div>
      {(hover ?? last) && (
        <p className="flex flex-wrap gap-x-2 gap-y-0.5 px-4 pb-2 text-[10px] tabular-nums text-muted sm:text-xs">
          <span>O {quotePx((hover ?? last).open)}</span><span>H {quotePx((hover ?? last).high)}</span>
          <span>L {quotePx((hover ?? last).low)}</span><span className={(hover ?? last).close >= (hover ?? last).open ? "text-up" : "text-down"}>C {quotePx((hover ?? last).close)}</span>
        </p>
      )}
      <div className="relative min-h-0 flex-1">
        {loading && bars.length === 0 && <div className="h-full animate-pulse bg-field" />}
        {!loading && bars.length === 0 && <div className="grid h-full place-content-center gap-3 px-8 text-center text-sm text-muted"><p>{note || "No candles for this symbol."}</p><button onClick={retry} type="button" className="mx-auto flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-fg"><RefreshCw className="size-4" />Retry feed</button></div>}
        {bars.length > 0 && (
          <PriceChart
            ref={chartRef}
            bars={bars}
            resetKey={`${inst.symbol}:${effectiveFrame}:${source}`}
            frameSeconds={activeFrame.seconds}
            style={style}
            theme={resolved}
            indicators={indicators}
            settings={settings}
            crosshair={crosshair}
            grid={grid}
            showDrawings={showDrawings}
            tool={tool}
            drawings={drawings}
            selectedId={selectedId}
            textLabel={textLabel}
            spacing={spacing}
            priceText={quotePx(last?.close ?? null)}
            countdown={remain > 0 ? fmtRemain(remain) : ""}
            onDrawings={saveDrawings}
            onSelect={setSelectedId}
            onHover={onHover}
          />
        )}
        <div className="pointer-events-none absolute left-3 top-3 z-10">
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-2xl border border-line bg-bg/95 px-1 py-1 shadow-[var(--shadow-dock)] backdrop-blur">
            <span className="grid h-8 w-5 place-items-center text-faint" aria-hidden><DrawGlyph kind="grip" /></span>
            <ToolIcon label="Rectangle" on={tool === "rect"} click={() => setTool(tool === "rect" ? "cursor" : "rect")}><DrawGlyph kind="rect" /></ToolIcon>
            <ToolIcon label="Horizontal line" on={tool === "hline"} click={() => setTool(tool === "hline" ? "cursor" : "hline")}><DrawGlyph kind="hline" /></ToolIcon>
            <ToolIcon label="Measure" on={tool === "measure"} click={() => setTool(tool === "measure" ? "cursor" : "measure")}><DrawGlyph kind="measure" /></ToolIcon>
            <ToolIcon label="Parallel channel" on={tool === "channel"} click={() => setTool(tool === "channel" ? "cursor" : "channel")}><DrawGlyph kind="channel" /></ToolIcon>
            <ToolIcon label="Trend line" on={tool === "trend"} click={() => setTool(tool === "trend" ? "cursor" : "trend")}><DrawGlyph kind="trend" /></ToolIcon>
            <ToolIcon label="Ray" on={tool === "ray"} click={() => setTool(tool === "ray" ? "cursor" : "ray")}><DrawGlyph kind="ray" /></ToolIcon>
          </div>
        </div>
        <div className="absolute inset-x-3 bottom-8 z-10 flex items-center justify-between gap-2">
          <div className="flex h-12 min-w-0 items-center gap-1 rounded-full border border-line bg-bg pl-1 pr-2 shadow-[var(--shadow-dock)]">
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold tracking-tight text-ink">
              TP
              <span className="absolute -right-0.5 -top-0.5 grid h-3 w-3 place-items-center rounded-full bg-ink text-[8px] leading-none text-accent">+</span>
            </span>
            <button type="button" onClick={() => setSheet("symbol")} className="flex h-10 items-center gap-1 px-1 text-sm font-semibold">
              {inst.symbol}
              <ChevronDown className="h-3.5 w-3.5 text-muted" />
            </button>
            <span className="h-5 w-px bg-line" />
            <button type="button" onClick={() => setSheet("frame")} className="flex h-10 items-center gap-1 px-1 text-sm font-medium">
              {activeFrame.label}
              <ChevronDown className="h-3.5 w-3.5 text-muted" />
            </button>
          </div>
          <div className="flex h-12 items-center gap-1 rounded-full border border-line bg-bg px-2 shadow-[var(--shadow-dock)]">
            <Round label="Drawing tools" on={tool !== "cursor"} click={() => setSheet("draw")}><Pencil className="h-5 w-5" /></Round>
            <Round label="Indicators" on={indicators.length > 0} click={() => setSheet("ind")}><DrawGlyph kind="indicator" /></Round>
            <Round label="More chart settings" on={sheet === "more"} click={() => setSheet("more")}><Ellipsis className="h-5 w-5" /></Round>
          </div>
        </div>
      </div>
      {sheet && (
        <div className="absolute inset-0 z-20 flex flex-col justify-end bg-ink/40" onClick={() => setSheet(null)}>
          <section role="dialog" aria-label="Chart tools" className="max-h-[78%] overflow-y-auto rounded-t-3xl bg-bg px-4 pb-6 pt-3" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            {sheet === "symbol" && (
              <>
                <p className="text-sm font-semibold">Timeframe</p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {frames.map((item) => (
                    <button key={item.id} type="button" onClick={() => pickFrame(item)} className={`h-11 rounded-2xl text-sm font-medium ${frame === item.id ? "bg-ink text-bg" : "bg-field"}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">1-second candles and real-time trades are available for crypto. Other markets refresh from delayed public data until a licensed live feed is connected.</p>
                <label className="mt-4 flex h-12 items-center gap-2 rounded-2xl bg-field px-3">
                  <Search className="h-4 w-4 text-muted" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symbols" className="h-full w-full bg-transparent text-base outline-none" />
                </label>
                <div className="mt-2">
                  {filtered.map((item) => (
                    <button key={item.symbol} type="button" onClick={() => pickSymbol(item.symbol)} className="flex h-12 w-full items-center justify-between border-b border-line text-left text-sm last:border-b-0">
                      <span>{item.symbol} · {item.name}</span>
                      <span className="text-muted">{item.group}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {sheet === "frame" && (
              <>
                <p className="text-sm font-semibold">Timeframe</p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {frames.map((item) => (
                    <button key={item.id} type="button" onClick={() => pickFrame(item)} className={`h-11 rounded-2xl text-sm font-medium ${frame === item.id ? "bg-ink text-bg" : "bg-field"}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">Crypto streams update every timeframe as trades arrive. Other markets refresh from delayed public data.</p>
              </>
            )}
            {sheet === "draw" && (
              <>
                <p className="text-sm font-semibold">Drawing tools</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {TOOLS.map((item) => (
                    <button key={item.id} type="button" onClick={() => { setTool(item.id); setSheet(null); }} className={`h-11 rounded-2xl text-sm ${tool === item.id ? "bg-ink text-bg" : "bg-field"}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
                {tool === "text" && <input value={textLabel} onChange={(event) => setTextLabel(event.target.value)} className={`${fieldClass} mt-3`} placeholder="Annotation" />}
                <div className="mt-3 space-y-2">
                  {drawings.map((item) => (
                    <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className={`flex h-11 w-full items-center justify-between rounded-2xl px-3 text-sm ${selectedId === item.id ? "bg-accent-soft text-accent" : "bg-field"}`}>
                      <span className="capitalize">{item.kind}{item.text ? ` · ${item.text}` : ""}</span>
                    </button>
                  ))}
                </div>
                {selected?.kind === "text" && (
                  <input
                    value={selected.text ?? ""}
                    onChange={(event) => saveDrawings(drawings.map((item) => item.id === selected.id ? { ...item, text: event.target.value } : item))}
                    className={`${fieldClass} mt-3`}
                  />
                )}
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled={!selected} onClick={() => { saveDrawings(drawings.filter((item) => item.id !== selectedId)); setSelectedId(null); }} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-field text-sm disabled:opacity-40">
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                  <button type="button" onClick={() => { saveDrawings([]); setSelectedId(null); }} className="h-11 flex-1 rounded-2xl bg-field text-sm">Clear</button>
                </div>
              </>
            )}
            {sheet === "ind" && (
              <>
                <p className="text-sm font-semibold">Indicators</p>
                <label className="mt-2 flex h-12 items-center gap-2 rounded-2xl bg-field px-3">
                  <Search className="h-4 w-4 text-muted" />
                  <input value={indQuery} onChange={(event) => setIndQuery(event.target.value)} placeholder="Search indicators" className="h-full w-full bg-transparent outline-none" />
                </label>
                <div className="mt-2">
                  {indicatorRows.map((item) => {
                    const on = indicators.includes(item.id);
                    return (
                      <button key={item.id} type="button" onClick={() => toggleIndicator(item.id)} className="flex h-14 w-full items-center justify-between border-b border-line text-left last:border-b-0">
                        <span>
                          <span className="block text-sm font-medium">{item.name}</span>
                          <span className="block text-xs text-muted">{item.hint}</span>
                        </span>
                        <span className={`rounded-full px-3 py-1 text-xs ${on ? "bg-ink text-bg" : "bg-field"}`}>{on ? "On" : "Add"}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {indicators.includes("sma") && <Num label="SMA" value={settings.sma} set={(sma) => setSettings({ ...settings, sma })} />}
                  {indicators.includes("ema") && <Num label="EMA" value={settings.ema} set={(ema) => setSettings({ ...settings, ema })} />}
                  {indicators.includes("bb") && <Num label="BB period" value={settings.bb} set={(bb) => setSettings({ ...settings, bb })} />}
                  {indicators.includes("rsi") && <Num label="RSI" value={settings.rsi} set={(rsi) => setSettings({ ...settings, rsi })} />}
                  {indicators.includes("atr") && <Num label="ATR" value={settings.atr} set={(atr) => setSettings({ ...settings, atr })} />}
                  {indicators.includes("stoch") && <Num label="Stochastic" value={settings.stoch} set={(stoch) => setSettings({ ...settings, stoch })} />}
                </div>
              </>
            )}
            {sheet === "more" && (
              <>
                <p className="text-sm font-semibold">Chart settings</p>
                <p className="mt-1 text-xs text-muted">{labelFor(status)} · {note}</p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(["candle", "bar", "line", "area"] as ChartStyle[]).map((item) => (
                    <button key={item} type="button" onClick={() => setStyle(item)} className={`h-11 rounded-2xl text-sm capitalize ${style === item ? "bg-ink text-bg" : "bg-field"}`}>{item}</button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(["light", "dark", "system"] as ThemeChoice[]).map((item) => (
                    <button key={item} type="button" onClick={() => setChoice(item)} className={`h-11 rounded-2xl text-sm capitalize ${choice === item ? "bg-accent text-bg" : "bg-field"}`}>{item}</button>
                  ))}
                </div>
                <div className="mt-3 space-y-2">
                  <Toggle label="Grid" on={grid} set={setGrid} />
                  <Toggle label="Crosshair" on={crosshair} set={setCrosshair} />
                  <Toggle label="Drawings" on={showDrawings} set={setShowDrawings} />
                </div>
                <button type="button" onClick={() => chartRef.current?.reset()} className="mt-3 h-11 w-full rounded-2xl bg-field text-sm font-medium">Reset chart view</button>
                <p className="mt-3 text-xs leading-5 text-muted">Crypto uses Binance spot USDT markets. Gold is a gold futures proxy, not XAU/USD spot. Stocks, indices and forex use Yahoo Finance public prints, which may be delayed. Live broker-grade data for these symbols requires a licensed feed. Preferences stay on this device.</p>
              </>
            )}
            <button type="button" onClick={() => setSheet(null)} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-sm font-medium text-bg">
              <X className="h-4 w-4" /> Close
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

function labelFor(status: ChartStatus) {
  if (status === "live") return "Live";
  if (status === "updating") return "Snapshot";
  if (status === "delayed") return "Delayed";
  if (status === "closed") return "Closed";
  if (status === "reconnecting") return "Reconnecting";
  if (status === "down") return "No feed";
  return "Connecting";
}

function quotePx(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "—";
  const digits = Math.abs(value) >= 100 ? 3 : Math.abs(value) >= 1 ? 4 : 5;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function DrawGlyph({ kind }: { kind: "grip" | "rect" | "hline" | "measure" | "channel" | "trend" | "ray" | "indicator" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      {kind === "grip" && (
        <g fill="currentColor" stroke="none">
          {[6, 12, 18].map((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" />))}
        </g>
      )}
      {kind === "rect" && (
        <>
          <rect x="6" y="6" width="12" height="12" rx="1.5" {...common} />
          {[[6, 6], [18, 6], [6, 18], [18, 18]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="currentColor" stroke="none" />)}
        </>
      )}
      {kind === "hline" && (
        <>
          <path d="M5 12h14" {...common} />
          <circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === "measure" && (
        <>
          <path d="M6 17 L17 6" {...common} />
          <path d="M6 17v-4M6 17h4M17 6v4M17 6h-4" {...common} />
        </>
      )}
      {kind === "channel" && (
        <>
          <path d="M4 8h16M4 12h16M4 16h16" {...common} />
          <circle cx="4" cy="8" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="20" cy="8" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="4" cy="16" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="20" cy="16" r="1.3" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === "trend" && (
        <>
          <path d="M5 17 L19 7" {...common} />
          <circle cx="5" cy="17" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="19" cy="7" r="1.7" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === "ray" && (
        <>
          <path d="M6 16 L18 8" {...common} />
          <circle cx="6" cy="16" r="1.7" fill="currentColor" stroke="none" />
        </>
      )}
      {kind === "indicator" && <path d="M4 16l4-5 3 3 4-6 5 4" {...common} />}
    </svg>
  );
}

function ToolIcon({ children, label, on, click }: { children: ReactNode; label: string; on: boolean; click: () => void }) {
  return (
    <button type="button" aria-label={label} aria-pressed={on} onClick={click} className={`grid h-9 w-9 place-items-center rounded-xl ${on ? "bg-accent-soft text-accent" : "text-fg"}`}>
      {children}
    </button>
  );
}

function Round({ children, label, on, click }: { children: ReactNode; label: string; on: boolean; click: () => void }) {
  return (
    <button type="button" aria-label={label} aria-pressed={on} onClick={click} className={`grid h-10 w-10 place-items-center rounded-full ${on ? "bg-accent-soft text-accent" : "text-fg"}`}>
      {children}
    </button>
  );
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (value: boolean) => void }) {
  return (
    <button type="button" onClick={() => set(!on)} className="flex h-12 items-center justify-between rounded-2xl bg-field px-3 text-sm">
      <span>{label}</span>
      <span className={`rounded-full px-3 py-1 text-xs ${on ? "bg-ink text-bg" : "bg-bg"}`}>{on ? "On" : "Off"}</span>
    </button>
  );
}

function Num({ label, value, set }: { label: string; value: number; set: (value: number) => void }) {
  return (
    <label className="block rounded-2xl bg-field px-3 py-2 text-xs text-muted">
      {label}
      <input
        type="number"
        min={1}
        max={400}
        value={value}
        onChange={(event) => set(Math.max(1, Math.min(400, Number(event.target.value) || 1)))}
        className="mt-1 h-8 w-full bg-transparent text-base text-fg outline-none"
      />
    </label>
  );
}
