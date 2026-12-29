import { createFileRoute, Link } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  Ellipsis,
  Pencil,
  Search,
  Trash2,
  X,
  Radio,
  RefreshCw,
  ArrowRight,
  Maximize2,
  Minimize2,
  ChartSpline,
  Undo2,
  RectangleHorizontal,
  Ruler,
  TrendingUp,
  Minus,
  MousePointer2,
} from "lucide-react";
import type { Bar } from "@/lib/market";
import { useMarketChart, type ChartStatus } from "@/lib/use-market-chart";
import {
  findFrame,
  findInst,
  framesFor,
  UNIVERSE,
  type Frame,
} from "@/lib/universe";
import { fmtChange, fmtPct } from "@/lib/format";
import { fieldClass } from "@/components/bits";
import {
  PriceChart,
  type ChartStyle,
  type ChartTool,
  type PriceChartHandle,
} from "@/components/price-chart";
import {
  INDICATOR_DEFAULTS,
  INDICATOR_LIST,
  candleCloseMs,
  fmtRemain,
  type Drawing,
  type IndicatorId,
  type IndicatorSettings,
} from "@/lib/chart-math";
import { useTheme, type ThemeChoice } from "@/lib/theme";

export const Route = createFileRoute("/_app/chart")({
  validateSearch: (search: Record<string, unknown>) => ({
    symbol:
      typeof search.symbol === "string" && search.symbol
        ? search.symbol.toUpperCase()
        : "XAUUSD",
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

import { readLayouts, saveLayout } from "@/lib/layouts";
import { useCurrentUser } from "@/lib/auth/use-current-user";

function readPrefs(raw: unknown): {
  frame: string;
  style: ChartStyle;
  indicators: IndicatorId[];
  settings: IndicatorSettings;
  crosshair: boolean;
  grid: boolean;
  showDrawings: boolean;
} {
  const base = {
    frame: "5m",
    style: "candle" as ChartStyle,
    indicators: [] as IndicatorId[],
    settings: INDICATOR_DEFAULTS,
    crosshair: true,
    grid: true,
    showDrawings: true,
  };
  if (typeof window === "undefined") return base;
  try {
    const parsed = (raw ?? {}) as Partial<typeof base> & {
      settings?: Partial<IndicatorSettings>;
    };
    return {
      ...base,
      ...parsed,
      settings: { ...INDICATOR_DEFAULTS, ...(parsed.settings ?? {}) },
      indicators: Array.isArray(parsed.indicators)
        ? parsed.indicators.filter((id): id is IndicatorId =>
            INDICATOR_LIST.some((item) => item.id === id),
          )
        : [],
    };
  } catch {
    return base;
  }
}

function readDrawings(raw: unknown): Drawing[] {
  try {
    const parsed = raw as Drawing[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const feedClock = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function ChartPage() {
  const user = useCurrentUser();
  if (!user) return null;
  return <Workspace key={user.id} owner={user.id} />;
}
function Workspace({ owner }: { owner: string }) {
  const [initial, setInitial] = useState<Record<string, unknown> | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    readLayouts()
      .then((raw) => {
        if (active) setInitial(JSON.parse(raw));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  if (!initial)
    return (
      <div className="p-6">
        {failed ? (
          <button
            onClick={() => {
              setFailed(false);
              setRetry((x) => x + 1);
            }}
          >
            Could not load your charts. Retry
          </button>
        ) : (
          "Loading your charts…"
        )}
      </div>
    );
  return <Desk owner={owner} initial={initial} />;
}
function Desk({
  owner,
  initial,
}: {
  owner: string;
  initial: Record<string, unknown>;
}) {
  const queue = useRef(Promise.resolve());
  const [unsaved, setUnsaved] = useState(false);
  const persist = useCallback(
    (key: string, raw: unknown) => {
      const value = JSON.stringify(raw);
      if (JSON.stringify(initial[key]) === value) return;
      initial[key] = raw;
      queue.current = queue.current
        .then(async () => {
          await saveLayout({ data: { owner, key, value } });
        })
        .catch(() => setUnsaved(true));
    },
    [owner, initial],
  );
  const { symbol } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { resolved, choice, setChoice } = useTheme();
  const inst = findInst(symbol) ?? UNIVERSE[0];
  const chartRef = useRef<PriceChartHandle>(null);
  const [prefsReady, setPrefsReady] = useState(false);
  const [frame, setFrame] = useState("5m");
  const [style, setStyle] = useState<ChartStyle>("candle");
  const [indicators, setIndicators] = useState<IndicatorId[]>([]);
  const [settings, setSettings] =
    useState<IndicatorSettings>(INDICATOR_DEFAULTS);
  const [crosshair, setCrosshair] = useState(true);
  const [grid, setGrid] = useState(true);
  const [showDrawings, setShowDrawings] = useState(true);
  const effectiveFrame =
    frame === "1s" && inst.group !== "Crypto" ? "1m" : findFrame(frame).id;
  const {
    bars,
    price,
    change,
    changePct,
    source,
    note,
    status,
    loading,
    asOf,
    retry,
  } = useMarketChart(inst.symbol, effectiveFrame);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [spacing, setSpacing] = useState(6);
  const [spacingOpen, setSpacingOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [indQuery, setIndQuery] = useState("");
  const [tool, setTool] = useState<ChartTool>("cursor");
  const [textLabel, setTextLabel] = useState("Note");
  const [history, setHistory] = useState<Drawing[][]>([]);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hover, setHover] = useState<Bar | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const saved = readPrefs(initial.prefs);
    setFrame(saved.frame);
    setStyle(saved.style);
    setIndicators(saved.indicators);
    setSettings(saved.settings);
    setCrosshair(saved.crosshair);
    setGrid(saved.grid);
    setShowDrawings(saved.showDrawings);
    setPrefsReady(true);
  }, [initial]);

  useEffect(() => {
    if (!prefsReady) return;
    persist("prefs", {
      frame,
      style,
      indicators,
      settings,
      crosshair,
      grid,
      showDrawings,
    });
  }, [
    persist,
    prefsReady,
    frame,
    style,
    indicators,
    settings,
    crosshair,
    grid,
    showDrawings,
  ]);

  useEffect(() => {
    setHistory([]);
    setDrawings(readDrawings(initial[inst.symbol]));
    setSelectedId(null);
    setTool("cursor");
  }, [inst.symbol, initial]);

  useEffect(() => {
    if (frame === "1s" && inst.group !== "Crypto") setFrame("1m");
  }, [frame, inst.group]);

  useEffect(() => {
    if (status !== "live" || source !== "binance") return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [status, source]);

  useEffect(() => {
    setHover(null);
  }, [inst.symbol, effectiveFrame]);

  const saveDrawings = useCallback(
    (next: Drawing[]) => {
      setHistory((prev) => [...prev.slice(-19), drawings]);
      setDrawings(next);
      persist(inst.symbol, next);
    },
    [inst.symbol, drawings, persist],
  );

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setDrawings(previous);
    setSelectedId(null);
    persist(inst.symbol, previous);
  }

  const onHover = useCallback((bar: Bar | null) => {
    setHover((prev) => {
      if (!bar) return prev ? null : prev;
      if (
        prev &&
        prev.time === bar.time &&
        prev.close === bar.close &&
        prev.high === bar.high &&
        prev.low === bar.low
      )
        return prev;
      return bar;
    });
  }, []);

  const [focus, setFocus] = useState(false);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (sheet) setSheet(null);
      else if (spacingOpen) setSpacingOpen(false);
      else if (tool !== "cursor") setTool("cursor");
      else setFocus(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [sheet, spacingOpen, tool]);
  const frames = framesFor(inst.group);
  const activeFrame = findFrame(effectiveFrame);
  const last = bars[bars.length - 1];
  const up = (changePct ?? 0) >= 0;
  const remain =
    last && status === "live" && source === "binance"
      ? Math.max(
          0,
          candleCloseMs(last.time, activeFrame.id, activeFrame.seconds) - now,
        )
      : 0;
  const title =
    inst.symbol === "XAUUSD" && source === "yahoo"
      ? "Gold futures (GC=F)"
      : inst.title;
  const feedTime = asOf ? feedClock.format(asOf) : null;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return UNIVERSE;
    return UNIVERSE.filter((item) =>
      `${item.symbol} ${item.name} ${item.title}`.toLowerCase().includes(q),
    );
  }, [query]);
  const indicatorRows = INDICATOR_LIST.filter((item) =>
    item.name.toLowerCase().includes(indQuery.trim().toLowerCase()),
  );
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
    setIndicators((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <main
      className={`chart-desk flex min-h-0 flex-col bg-bg ${focus ? "fixed inset-0 z-50 h-dvh pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" : "relative h-full"}`}
    >
      {unsaved && (
        <p role="alert" className="text-down">
          Chart changes could not all be saved. Check your connection.
        </p>
      )}
      <header className="flex items-center gap-2 px-3 pt-3">
        <button
          type="button"
          onClick={() => setSheet("symbol")}
          className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-bg px-1.5 pr-3 shadow-[var(--shadow-dock)]"
        >
          <img width="24" height="24" alt="" src="/__grok/icon-192.png" />
          <span title={title} className="text-base font-semibold">
            {inst.symbol}
          </span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted" />
        </button>
        <button
          type="button"
          aria-label={focus ? "Exit focus mode" : "Enter focus mode"}
          onClick={() => setFocus((v) => !v)}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface"
        >
          {focus ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )}
        </button>
        <button
          type="button"
          aria-label="Chart settings"
          onClick={() => setSheet("more")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-bg shadow-[var(--shadow-dock)]"
        >
          <Ellipsis className="h-5 w-5" />
        </button>
        <Link
          to="/"
          aria-label="Close chart"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-bg shadow-[var(--shadow-dock)]"
        >
          <X className="h-5 w-5" />
        </Link>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pb-1 pt-3">
        <p className="min-w-0 font-semibold tabular-nums tracking-tight text-xl">
          {quotePx(price)}{" "}
          <span
            className={`text-xs font-medium ${change == null ? "text-muted" : up ? "text-up" : "text-down"}`}
          >
            {fmtChange(change, price)} ({fmtPct(changePct)})
          </span>
        </p>
        <div
          className="flex items-center gap-1.5 rounded-full border border-line bg-field px-2.5 py-1 text-[11px] font-semibold"
          role="status"
          aria-live="polite"
        >
          <span
            className={`size-2 rounded-full ${status === "live" ? "bg-up motion-safe:animate-pulse" : status === "down" ? "bg-down" : "bg-accent"}`}
          />
          {labelFor(status)}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 text-[11px] text-muted">
        <span className="min-w-0 truncate" title={note}>
          {inst.symbol === "XAUUSD" && source === "yahoo"
            ? "Gold futures · GC=F"
            : note}
        </span>
        {feedTime && (
          <span
            className="shrink-0 tabular-nums"
            title="Time of last provider update (local time)"
          >
            {feedTime}
          </span>
        )}
      </div>
      {hover && (
        <p className="flex flex-wrap gap-x-2 gap-y-0.5 px-4 pb-2 text-[10px] tabular-nums text-muted sm:text-xs">
          <span>O {quotePx((hover ?? last).open)}</span>
          <span>H {quotePx((hover ?? last).high)}</span>
          <span>L {quotePx((hover ?? last).low)}</span>
          <span
            className={
              (hover ?? last).close >= (hover ?? last).open
                ? "text-up"
                : "text-down"
            }
          >
            C {quotePx((hover ?? last).close)}
          </span>
        </p>
      )}
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-t-2xl border-t border-line">
        {bars.length > 0 && (
          <div
            className="chart-palette absolute left-2 top-2 z-10 hidden lg:flex rounded-2xl border border-line bg-surface p-0.5 shadow-sm"
            role="toolbar"
            aria-label="Quick drawing tools"
          >
            {(
              [
                ["cursor", "Pan", MousePointer2],
                ["trend", "Trend line", TrendingUp],
                ["hline", "Horizontal line", Minus],
                ["rect", "Rectangle", RectangleHorizontal],
                ["measure", "Measure", Ruler],
              ] as const
            ).map(([id, name, Icon]) => (
              <button
                type="button"
                key={id}
                title={name}
                aria-label={name}
                aria-pressed={tool === id}
                className="grid size-9 place-items-center rounded-xl text-muted aria-pressed:bg-accent-soft aria-pressed:text-accent"
                onClick={() => setTool(tool === id ? "cursor" : id)}
              >
                <Icon className="size-4" />
              </button>
            ))}
            <button
              type="button"
              title="Undo drawing"
              aria-label="Undo drawing"
              disabled={!history.length}
              onClick={undo}
              className="grid size-9 place-items-center rounded-xl text-muted"
            >
              <Undo2 className="size-4" />
            </button>
          </div>
        )}
        {loading && bars.length === 0 && (
          <div className="h-full animate-pulse bg-field" />
        )}
        {!loading && bars.length === 0 && (
          <div className="grid h-full place-content-center gap-3 px-8 text-center text-sm text-muted">
            <p>{note || "No candles for this symbol."}</p>
            <button
              onClick={retry}
              type="button"
              className="mx-auto flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-fg"
            >
              <RefreshCw className="size-4" />
              Retry feed
            </button>
          </div>
        )}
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
      </div>
      <div className="chart-controls flex shrink-0 items-center justify-between gap-1 border-t border-line bg-surface px-2 py-1">
        <div className="flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSheet("frame")}
            className="flex h-10 items-center gap-1 px-1 text-sm font-medium"
          >
            {activeFrame.label}
            <ChevronDown className="h-3.5 w-3.5 text-muted" />
          </button>
        </div>
        {tool !== "cursor" && (
          <button
            type="button"
            className="truncate rounded-lg bg-accent-soft p-2 text-xs text-accent"
            onClick={() => setTool("cursor")}
          >
            Pan
          </button>
        )}
        <div className="flex shrink-0 items-center gap-1">
          <Round
            label="Drawing tools"
            on={tool !== "cursor"}
            click={() => setSheet("draw")}
          >
            <Pencil className="h-5 w-5" />
          </Round>
          <Round
            label="Indicators"
            on={indicators.length > 0}
            click={() => setSheet("ind")}
          >
            <ChartSpline className="size-5" />
          </Round>
          <button
            type="button"
            aria-label="Undo last drawing"
            className="icon-key"
            disabled={!history.length}
            onClick={undo}
          >
            <Undo2 />
          </button>
          <Round
            label="More chart settings"
            on={sheet === "more"}
            click={() => setSheet("more")}
          >
            <Ellipsis className="h-5 w-5" />
          </Round>
        </div>
      </div>
      {sheet && (
        <div
          className="absolute inset-0 z-20 flex flex-col justify-end bg-black/40"
          onClick={() => setSheet(null)}
        >
          <section
            role="dialog"
            aria-label="Chart tools"
            className="chart-sheet mx-auto w-full max-w-xl max-h-[88%] overflow-y-auto rounded-t-3xl bg-bg px-4 pb-6 pt-3"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex justify-between items-center">
              <span className="font-semibold">
                {sheet === "draw"
                  ? "Drawing tools"
                  : sheet === "symbol"
                    ? "Instruments"
                    : sheet === "ind"
                      ? "Indicators"
                      : sheet === "frame"
                        ? "Timeframe"
                        : "Chart"}
              </span>
              <button
                className="icon-key"
                aria-label="Close tools"
                onClick={() => setSheet(null)}
              >
                <X />
              </button>
            </div>
            {sheet === "symbol" && (
              <>
                <p className="text-sm font-semibold">Timeframe</p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {frames.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => pickFrame(item)}
                      className={`h-11 rounded-2xl text-sm font-medium ${frame === item.id ? "bg-ink text-bg" : "bg-field"}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">
                  1-second candles and real-time trades are available for
                  crypto. Other markets refresh from delayed public data until a
                  licensed live feed is connected.
                </p>
                <label className="mt-4 flex h-12 items-center gap-2 rounded-2xl bg-field px-3">
                  <Search className="h-4 w-4 text-muted" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search symbols"
                    className="h-full w-full bg-transparent text-base outline-none"
                  />
                </label>
                <div className="mt-2">
                  {filtered.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => pickSymbol(item.symbol)}
                      className="flex h-12 w-full items-center justify-between border-b border-line text-left text-sm last:border-b-0"
                    >
                      <span>
                        {item.symbol} · {item.name}
                      </span>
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
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => pickFrame(item)}
                      className={`h-11 rounded-2xl text-sm font-medium ${frame === item.id ? "bg-ink text-bg" : "bg-field"}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">
                  Crypto streams update every timeframe as trades arrive. Other
                  markets refresh from delayed public data.
                </p>
              </>
            )}
            {sheet === "draw" && (
              <>
                <p className="text-sm font-semibold">Drawing tools</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {TOOLS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTool(item.id);
                        setSheet(null);
                      }}
                      className={`h-11 rounded-2xl text-sm ${tool === item.id ? "bg-ink text-bg" : "bg-field"}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {tool === "text" && (
                  <input
                    value={textLabel}
                    onChange={(event) => setTextLabel(event.target.value)}
                    className={`${fieldClass} mt-3`}
                    placeholder="Annotation"
                  />
                )}
                <div className="mt-3 space-y-2">
                  {drawings.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex h-11 w-full items-center justify-between rounded-2xl px-3 text-sm ${selectedId === item.id ? "bg-accent-soft text-accent" : "bg-field"}`}
                    >
                      <span className="capitalize">
                        {item.kind}
                        {item.text ? ` · ${item.text}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
                {selected?.kind === "text" && (
                  <input
                    value={selected.text ?? ""}
                    onChange={(event) =>
                      saveDrawings(
                        drawings.map((item) =>
                          item.id === selected.id
                            ? { ...item, text: event.target.value }
                            : item,
                        ),
                      )
                    }
                    className={`${fieldClass} mt-3`}
                  />
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={!selected}
                    onClick={() => {
                      saveDrawings(
                        drawings.filter((item) => item.id !== selectedId),
                      );
                      setSelectedId(null);
                    }}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-field text-sm disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveDrawings([]);
                      setSelectedId(null);
                    }}
                    className="h-11 flex-1 rounded-2xl bg-field text-sm"
                  >
                    Clear
                  </button>
                </div>
              </>
            )}
            {sheet === "ind" && (
              <>
                <p className="text-sm font-semibold">Indicators</p>
                <label className="mt-2 flex h-12 items-center gap-2 rounded-2xl bg-field px-3">
                  <Search className="h-4 w-4 text-muted" />
                  <input
                    value={indQuery}
                    onChange={(event) => setIndQuery(event.target.value)}
                    placeholder="Search indicators"
                    className="h-full w-full bg-transparent outline-none"
                  />
                </label>
                <div className="mt-2">
                  {indicatorRows.map((item) => {
                    const on = indicators.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleIndicator(item.id)}
                        className="flex h-14 w-full items-center justify-between border-b border-line text-left last:border-b-0"
                      >
                        <span>
                          <span className="block text-sm font-medium">
                            {item.name}
                          </span>
                          <span className="block text-xs text-muted">
                            {item.hint}
                          </span>
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${on ? "bg-ink text-bg" : "bg-field"}`}
                        >
                          {on ? "On" : "Add"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {indicators.includes("sma") && (
                    <Num
                      label="SMA"
                      value={settings.sma}
                      set={(sma) => setSettings({ ...settings, sma })}
                    />
                  )}
                  {indicators.includes("ema") && (
                    <Num
                      label="EMA"
                      value={settings.ema}
                      set={(ema) => setSettings({ ...settings, ema })}
                    />
                  )}
                  {indicators.includes("bb") && (
                    <Num
                      label="BB period"
                      value={settings.bb}
                      set={(bb) => setSettings({ ...settings, bb })}
                    />
                  )}
                  {indicators.includes("rsi") && (
                    <Num
                      label="RSI"
                      value={settings.rsi}
                      set={(rsi) => setSettings({ ...settings, rsi })}
                    />
                  )}
                  {indicators.includes("atr") && (
                    <Num
                      label="ATR"
                      value={settings.atr}
                      set={(atr) => setSettings({ ...settings, atr })}
                    />
                  )}
                  {indicators.includes("stoch") && (
                    <Num
                      label="Stochastic"
                      value={settings.stoch}
                      set={(stoch) => setSettings({ ...settings, stoch })}
                    />
                  )}
                </div>
              </>
            )}
            {sheet === "more" && (
              <>
                <p className="text-sm font-semibold">Chart settings</p>
                <div className="relative flex items-center gap-2 pb-2">
                  <button
                    type="button"
                    aria-label="Bar spacing"
                    onClick={() => setSpacingOpen((open) => !open)}
                    className="flex h-8 items-center gap-1 rounded-lg border border-line bg-bg px-2 text-sm font-medium"
                  >
                    <ChevronDown className="h-3.5 w-3.5 text-muted" />
                    {spacing}
                  </button>
                  <div
                    className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]"
                    aria-label="Quick timeframes"
                  >
                    {frames
                      .filter((f) =>
                        [
                          "1s",
                          "1m",
                          "5m",
                          "15m",
                          "1h",
                          "4h",
                          "1D",
                          effectiveFrame,
                        ].includes(f.id),
                      )
                      .map((f) => (
                        <button
                          type="button"
                          key={f.id}
                          aria-pressed={f.id === effectiveFrame}
                          onClick={() => pickFrame(f)}
                          className="h-9 shrink-0 rounded-lg px-2 text-xs font-medium text-muted aria-pressed:bg-accent-soft aria-pressed:text-accent"
                        >
                          {f.label}
                        </button>
                      ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => chartRef.current?.follow()}
                    disabled={!bars.length}
                    className="ml-auto flex shrink-0 h-8 items-center gap-1.5 rounded-lg border border-line bg-bg px-2 text-xs font-medium disabled:opacity-40"
                  >
                    <Radio className="size-3.5" />
                    Latest <ArrowRight className="size-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Reconnect price feed"
                    title="Reconnect price feed"
                    onClick={retry}
                    className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-bg"
                  >
                    <RefreshCw className="size-3.5" />
                  </button>
                  {spacingOpen && (
                    <div className="absolute left-4 top-12 z-20 flex gap-1 rounded-xl border border-line bg-bg p-1 shadow-[var(--shadow-dock)]">
                      {[4, 6, 8, 12].map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => {
                            setSpacing(item);
                            setSpacingOpen(false);
                          }}
                          className={`h-9 w-9 rounded-lg text-sm ${spacing === item ? "bg-ink text-bg" : "bg-field"}`}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <p className="mt-1 text-xs text-muted">
                  {labelFor(status)} · {note}
                </p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(["candle", "bar", "line", "area"] as ChartStyle[]).map(
                    (item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setStyle(item)}
                        className={`h-11 rounded-2xl text-sm capitalize ${style === item ? "bg-ink text-bg" : "bg-field"}`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(["light", "dark", "system"] as ThemeChoice[]).map(
                    (item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setChoice(item)}
                        className={`h-11 rounded-2xl text-sm capitalize ${choice === item ? "bg-accent text-bg" : "bg-field"}`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                </div>
                <div className="mt-3 space-y-2">
                  <Toggle label="Grid" on={grid} set={setGrid} />
                  <Toggle label="Crosshair" on={crosshair} set={setCrosshair} />
                  <Toggle
                    label="Drawings"
                    on={showDrawings}
                    set={setShowDrawings}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => chartRef.current?.reset()}
                  className="mt-3 h-11 w-full rounded-2xl bg-field text-sm font-medium"
                >
                  Reset chart view
                </button>
                <p className="mt-3 text-xs leading-5 text-muted">
                  Crypto uses Binance spot USDT markets. Gold is a gold futures
                  proxy, not XAU/USD spot. Stocks, indices and forex use Yahoo
                  Finance public prints, which may be delayed. Live broker-grade
                  data for these symbols requires a licensed feed. Preferences
                  stay on this device.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-sm font-medium text-bg"
            >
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
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function Round({
  children,
  label,
  on,
  click,
}: {
  children: ReactNode;
  label: string;
  on: boolean;
  click: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={click}
      className={`grid h-10 w-10 place-items-center rounded-full ${on ? "bg-accent-soft text-accent" : "text-fg"}`}
    >
      {children}
    </button>
  );
}

function Toggle({
  label,
  on,
  set,
}: {
  label: string;
  on: boolean;
  set: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => set(!on)}
      className="flex h-12 items-center justify-between rounded-2xl bg-field px-3 text-sm"
    >
      <span>{label}</span>
      <span
        className={`rounded-full px-3 py-1 text-xs ${on ? "bg-ink text-bg" : "bg-bg"}`}
      >
        {on ? "On" : "Off"}
      </span>
    </button>
  );
}

function Num({
  label,
  value,
  set,
}: {
  label: string;
  value: number;
  set: (value: number) => void;
}) {
  return (
    <label className="block rounded-2xl bg-field px-3 py-2 text-xs text-muted">
      {label}
      <input
        type="number"
        min={1}
        max={400}
        value={value}
        onChange={(event) =>
          set(Math.max(1, Math.min(400, Number(event.target.value) || 1)))
        }
        className="mt-1 h-8 w-full bg-transparent text-base text-fg outline-none"
      />
    </label>
  );
}
