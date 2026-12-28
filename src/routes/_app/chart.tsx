import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Ellipsis, Pencil, Search, Trash2, X } from "lucide-react";
import { getCandles, type Bar, type CandlePack } from "@/lib/market";
import { binanceCandles } from "@/lib/binance-public";
import { BINANCE_SYMBOL, findFrame, findInst, framesFor, UNIVERSE, type Frame } from "@/lib/universe";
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

type Status = "connecting" | "live" | "updating" | "delayed" | "closed" | "reconnecting" | "down";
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

function mergeBars(prev: Bar[], next: Bar[]) {
  const map = new Map<number, Bar>();
  for (const bar of next) map.set(bar.time, bar);
  const last = next[next.length - 1]?.time ?? 0;
  for (const bar of prev) if (bar.time >= last) map.set(bar.time, bar);
  return [...map.values()].sort((a, b) => a.time - b.time);
}

function statusOf(pack: CandlePack, live: boolean): Status {
  if (!pack.bars.length) return "down";
  if (pack.source === "binance") return live ? "live" : "updating";
  if (pack.marketState === "CLOSED") return "closed";
  return "delayed";
}

function ChartPage() {
  const { symbol } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { resolved, choice, setChoice } = useTheme();
  const inst = findInst(symbol) ?? UNIVERSE[0];
  const chartRef = useRef<PriceChartHandle>(null);
  const anchorRef = useRef<number | null>(null);
  const liveRef = useRef(false);
  const [prefsReady, setPrefsReady] = useState(false);
  const [frame, setFrame] = useState("5m");
  const [style, setStyle] = useState<ChartStyle>("candle");
  const [indicators, setIndicators] = useState<IndicatorId[]>([]);
  const [settings, setSettings] = useState<IndicatorSettings>(INDICATOR_DEFAULTS);
  const [crosshair, setCrosshair] = useState(true);
  const [grid, setGrid] = useState(true);
  const [showDrawings, setShowDrawings] = useState(true);
  const [bars, setBars] = useState<Bar[]>([]);
  const [price, setPrice] = useState<number | null>(null);
  const [change, setChange] = useState<number | null>(null);
  const [changePct, setChangePct] = useState<number | null>(null);
  const [source, setSource] = useState<CandlePack["source"]>("none");
  const [note, setNote] = useState("Connecting");
  const [status, setStatus] = useState<Status>("connecting");
  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
    let stop = false;
    let timer = 0;
    liveRef.current = false;
    setBars([]);
    setHover(null);
    setPrice(null);
    setChange(null);
    setChangePct(null);
    setLoading(true);
    setStatus("connecting");
    const load = async (first: boolean) => {
      try {
        const spec = findFrame(frame);
        const pair = BINANCE_SYMBOL[inst.symbol];
        const direct = pair ? await binanceCandles(pair, spec.binance) : null;
        const pack = direct ?? (await getCandles({ data: { symbol: inst.symbol, frame } }));
        if (stop) return;
        setNote(pack.note || "Chart feed unavailable");
        setSource(pack.source);
        if (pack.price != null && pack.change != null) anchorRef.current = pack.price - pack.change;
        if (!pack.bars.length) {
          if (first) setBars([]);
          setStatus("down");
        } else {
          setBars((prev) => (first || !prev.length ? pack.bars : mergeBars(prev, pack.bars)));
          setPrice(pack.price);
          setChange(pack.change);
          setChangePct(pack.changePct);
          setStatus(statusOf(pack, liveRef.current));
        }
        const wait = pack.source === "binance" ? 20_000 : 8_000;
        if (!stop) timer = window.setTimeout(() => void load(false), wait);
      } catch {
        if (stop) return;
        setStatus((prev) => (prev === "live" || prev === "delayed" || prev === "updating" ? "reconnecting" : "down"));
        setNote("Chart feed unavailable");
        if (!stop) timer = window.setTimeout(() => void load(false), 8_000);
      } finally {
        if (!stop) setLoading(false);
      }
    };
    void load(true);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [inst.symbol, frame]);

  useEffect(() => {
    const pair = BINANCE_SYMBOL[inst.symbol];
    if (!pair || source !== "binance") return;
    let stop = false;
    let ws: WebSocket | null = null;
    let retry = 0;
    let raf = 0;
    let pending: Bar | null = null;
    const spec = findFrame(frame);
    const connect = () => {
      if (stop) return;
      ws = new WebSocket(`wss://stream.binance.com:9443/ws/${pair.toLowerCase()}@kline_${spec.binance}`);
      ws.onmessage = (event) => {
        let payload: { k?: { t: number; o: string; h: string; l: string; c: string; v: string } };
        try {
          payload = JSON.parse(String(event.data)) as typeof payload;
        } catch {
          return;
        }
        const candle = payload.k;
        if (!candle) return;
        const next: Bar = {
          time: Math.floor(candle.t / 1000),
          open: Number(candle.o),
          high: Number(candle.h),
          low: Number(candle.l),
          close: Number(candle.c),
          volume: Number(candle.v) || 0,
        };
        if (![next.open, next.high, next.low, next.close].every(Number.isFinite)) return;
        pending = next;
        if (raf) return;
        raf = window.requestAnimationFrame(() => {
          raf = 0;
          const bar = pending;
          if (!bar || stop) return;
          liveRef.current = true;
          setBars((prev) => {
            if (!prev.length) return [bar];
            const last = prev[prev.length - 1];
            if (last.time === bar.time) return [...prev.slice(0, -1), bar];
            if (bar.time > last.time) return [...prev, bar];
            return prev;
          });
          setPrice(bar.close);
          const anchor = anchorRef.current;
          if (anchor != null && anchor !== 0) {
            setChange(bar.close - anchor);
            setChangePct(((bar.close - anchor) / anchor) * 100);
          }
          setStatus("live");
          setNote("Binance spot");
        });
      };
      ws.onclose = () => {
        if (stop) return;
        liveRef.current = false;
        setStatus("reconnecting");
        retry = window.setTimeout(connect, 1500);
      };
      ws.onerror = () => ws?.close();
    };
    connect();
    return () => {
      stop = true;
      window.clearTimeout(retry);
      window.cancelAnimationFrame(raf);
      ws?.close();
    };
  }, [inst.symbol, frame, source]);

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
  const activeFrame = findFrame(frame);
  const last = bars[bars.length - 1];
  const up = (changePct ?? 0) >= 0;
  const remain = last ? nextBucketRemain(last.time, activeFrame.id, activeFrame.seconds, now) : 0;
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
          <GoldMark />
          <span className="truncate text-sm font-semibold">{inst.title}</span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted" />
        </button>
        <button type="button" aria-label="Chart settings" onClick={() => setSheet("more")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-bg shadow-[var(--shadow-dock)]">
          <Ellipsis className="h-5 w-5" />
        </button>
        <Link to="/" aria-label="Close chart" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-bg shadow-[var(--shadow-dock)]">
          <X className="h-5 w-5" />
        </Link>
      </header>
      <div className="flex items-center gap-3 px-4 pb-1 pt-2">
        <p className="min-w-0 truncate text-[17px] font-medium tabular-nums tracking-tight">
          {quotePx(price)}{" "}
          <span className={change == null ? "text-muted" : up ? "text-up" : "text-down"}>
            {fmtChange(change, price)} ({fmtPct(changePct)})
          </span>
        </p>
      </div>
      <div className="relative px-4 pb-1">
        <button type="button" aria-label="Bar spacing" onClick={() => setSpacingOpen((open) => !open)} className="flex h-8 items-center gap-1 rounded-lg border border-line bg-bg px-2 text-sm font-medium">
          <ChevronDown className="h-3.5 w-3.5 text-muted" />
          {spacing}
        </button>
        {spacingOpen && (
          <div className="absolute left-4 top-9 z-20 flex gap-1 rounded-xl border border-line bg-bg p-1 shadow-[var(--shadow-dock)]">
            {[4, 6, 8, 12].map((item) => (
              <button key={item} type="button" onClick={() => { setSpacing(item); setSpacingOpen(false); }} className={`h-9 w-9 rounded-lg text-sm ${spacing === item ? "bg-ink text-bg" : "bg-field"}`}>{item}</button>
            ))}
          </div>
        )}
      </div>
      {hover && (
        <p className="px-4 pb-1 text-xs tabular-nums text-muted">
          O {quotePx(hover.open)} H {quotePx(hover.high)} L {quotePx(hover.low)} C {quotePx(hover.close)}
        </p>
      )}
      <div className="relative min-h-0 flex-1">
        {loading && bars.length === 0 && <div className="h-full animate-pulse bg-field" />}
        {!loading && bars.length === 0 && <p className="grid h-full place-items-center px-8 text-center text-sm text-muted">{note || "No candles for this symbol."}</p>}
        {bars.length > 0 && (
          <PriceChart
            ref={chartRef}
            bars={bars}
            resetKey={`${inst.symbol}:${frame}`}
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
            priceText={quotePx(price)}
            countdown={remain > 0 ? fmtRemain(remain) : ""}
            onDrawings={saveDrawings}
            onSelect={setSelectedId}
            onHover={onHover}
          />
        )}
        <div className="pointer-events-none absolute left-3 top-[34%] z-10">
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
                <p className="mt-2 text-xs text-muted">1 second is a Binance crypto stream. Other markets use the closest real candles from the public print. 3m, 2h and 4h are built from those prints, not invented prices.</p>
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
                <p className="mt-2 text-xs text-muted">1 second is a Binance crypto stream. 3m, 2h and 4h are built from real prints, not invented prices.</p>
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
                <p className="mt-3 text-xs leading-5 text-muted">Crypto uses the Binance spot stream. Metals, indices, FX and stocks use Yahoo Finance public prints, which are delayed and are not a broker feed. Preferences stay on this device.</p>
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

function nextBucketRemain(openSec: number, frameId: string, seconds: number, now: number) {
  let close = candleCloseMs(openSec, frameId, seconds);
  if (frameId !== "1M" && frameId !== "1W" && seconds > 0 && close <= now) {
    const step = seconds * 1000;
    close += Math.ceil((now - close) / step) * step;
  }
  return Math.max(0, close - now);
}

function labelFor(status: Status) {
  if (status === "live") return "Live";
  if (status === "updating") return "Updating";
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

function GoldMark() {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center text-accent" aria-hidden>
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
        <path d="M3.2 16.6h17.6l-1.7 3.6H4.9l-1.7-3.6zm1.2-1.8h15.2L18 11.6H6L4.4 14.8zm1.5-4.6h12.2L16.4 6.4H7.6L5.9 10.2z" />
      </svg>
    </span>
  );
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
