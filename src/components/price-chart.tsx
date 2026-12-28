import { forwardRef, memo, useEffect, useImperativeHandle, useRef, type PointerEvent } from "react";
import type { Bar } from "@/lib/market";
import {
  atr,
  bollinger,
  clicksFor,
  ema,
  macd,
  rsi,
  sma,
  stochastic,
  vwap,
  type Drawing,
  type DrawKind,
  type DrawPoint,
  type IndicatorId,
  type IndicatorSettings,
} from "@/lib/chart-math";

export type ChartStyle = "candle" | "bar" | "line" | "area";
export type ChartTool = "cursor" | "move" | DrawKind;

export type PriceChartHandle = { reset: () => void };

type Props = {
  bars: Bar[];
  resetKey: string;
  frameSeconds: number;
  style: ChartStyle;
  theme: "light" | "dark";
  indicators: IndicatorId[];
  settings: IndicatorSettings;
  crosshair: boolean;
  grid: boolean;
  showDrawings: boolean;
  tool: ChartTool;
  drawings: Drawing[];
  selectedId: string | null;
  textLabel: string;
  spacing: number;
  priceText: string;
  countdown: string;
  onDrawings: (next: Drawing[]) => void;
  onSelect: (id: string | null) => void;
  onHover: (bar: Bar | null) => void;
};

type PointFn = {
  timeToX: (time: number) => number | null;
  priceToY: (price: number) => number | null;
  xToTime: (x: number) => number | null;
  yToPrice: (y: number) => number | null;
  reset: () => void;
};

const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

function readColors() {
  const css = getComputedStyle(document.documentElement);
  const pick = (name: string) => css.getPropertyValue(name).trim();
  return {
    bg: pick("--ep-bg"),
    muted: pick("--ep-muted"),
    line: pick("--ep-line"),
    accent: pick("--ep-accent"),
    up: pick("--ep-up"),
    down: pick("--ep-down"),
  };
}

function asTime(time: number) {
  return time as never;
}

export const PriceChart = memo(forwardRef<PriceChartHandle, Props>(function PriceChart(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barsRef = useRef(props.bars);
  const propsRef = useRef(props);
  const apiRef = useRef<PointFn | null>(null);
  const paintRef = useRef<((bars: Bar[]) => void) | null>(null);
  const redrawRef = useRef<() => void>(() => {});
  const draftRef = useRef<DrawPoint[]>([]);
  const labelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; origin: DrawPoint[]; x: number; y: number; next: Drawing } | null>(null);
  barsRef.current = props.bars;
  propsRef.current = props;

  useImperativeHandle(ref, () => ({ reset: () => apiRef.current?.reset() }));

  useEffect(() => {
    const node = host.current;
    const canvas = canvasRef.current;
    if (!node || !canvas) return;
    let dead = false;
    let teardown = () => {};
    void (async () => {
      const lc = await import("lightweight-charts");
      if (dead || !host.current || !canvasRef.current) return;
      const colors = readColors();
      const bull = propsRef.current.theme === "dark" ? "#5b8def" : "#2f6fed";
      const bear = propsRef.current.theme === "dark" ? "#f3efe6" : "#1a1814";
      const precision = (barsRef.current.at(-1)?.close ?? 1) >= 50 ? 3 : 5;
      const chart = lc.createChart(node, {
        autoSize: true,
        layout: {
          background: { type: lc.ColorType.Solid, color: colors.bg },
          textColor: colors.muted,
          fontFamily: "Inter, sans-serif",
          attributionLogo: false,
        },
        grid: {
          vertLines: { color: propsRef.current.grid ? colors.line : "transparent" },
          horzLines: { color: propsRef.current.grid ? colors.line : "transparent" },
        },
        rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.16 } },
        timeScale: {
          borderVisible: false,
          timeVisible: propsRef.current.frameSeconds < 86_400,
          secondsVisible: propsRef.current.frameSeconds <= 1,
          rightOffset: 5,
          barSpacing: propsRef.current.spacing,
        },
        crosshair: {
          mode: propsRef.current.crosshair ? lc.CrosshairMode.Normal : lc.CrosshairMode.Hidden,
          vertLine: { color: bull, width: 1, style: lc.LineStyle.Dashed, labelBackgroundColor: bear },
          horzLine: { color: bull, width: 1, style: lc.LineStyle.Dashed, labelBackgroundColor: bear },
        },
        handleScroll: { vertTouchDrag: true, horzTouchDrag: true, pressedMouseMove: true, mouseWheel: true },
        handleScale: { pinch: true, mouseWheel: true, axisPressedMouseMove: true },
        kineticScroll: { touch: true, mouse: false },
      });
      const priceFormat = {
        type: "custom" as const,
        minMove: precision === 3 ? 0.001 : 0.00001,
        formatter: (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision }),
      };
      const style = propsRef.current.style;
      const priceLine = { priceLineVisible: true, lastValueVisible: false, priceLineStyle: lc.LineStyle.Dotted, priceLineColor: bear, priceLineWidth: 1 as const };
      const main =
        style === "line"
          ? chart.addSeries(lc.LineSeries, { color: bull, lineWidth: 2, priceFormat, ...priceLine, crosshairMarkerRadius: 6, crosshairMarkerBorderColor: bull, crosshairMarkerBackgroundColor: colors.bg })
          : style === "area"
            ? chart.addSeries(lc.AreaSeries, { lineColor: bull, topColor: bull, bottomColor: "transparent", lineWidth: 2, priceFormat, priceLineVisible: true, priceLineColor: bear, priceLineStyle: lc.LineStyle.Dotted })
            : style === "bar"
              ? chart.addSeries(lc.BarSeries, { upColor: bull, downColor: bear, priceFormat, ...priceLine })
              : chart.addSeries(lc.CandlestickSeries, {
                  upColor: bull,
                  downColor: bear,
                  borderVisible: false,
                  wickUpColor: bull,
                  wickDownColor: bear,
                  priceFormat,
                  ...priceLine,
                });

      type Series = { setData: (data: object[]) => void; update: (bar: object) => void };
      const extras: { id: string; series: Series; pane: boolean }[] = [];
      const addLine = (id: string, color: string, pane: number) => {
        const series = chart.addSeries(lc.LineSeries, { color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane) as unknown as Series;
        extras.push({ id, series, pane: pane > 0 });
      };
      const closes = () => barsRef.current.map((bar) => bar.close);
      const wanted = new Set(propsRef.current.indicators);
      const tune = propsRef.current.settings;
      if (wanted.has("sma")) addLine("sma", colors.accent, 0);
      if (wanted.has("ema")) addLine("ema", colors.up, 0);
      if (wanted.has("bb")) {
        addLine("bb-mid", colors.muted, 0);
        addLine("bb-up", colors.accent, 0);
        addLine("bb-dn", colors.accent, 0);
      }
      if (wanted.has("vwap")) addLine("vwap", colors.down, 0);
      let pane = 1;
      if (wanted.has("volume")) {
        const series = chart.addSeries(lc.HistogramSeries, { priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false }, pane) as unknown as Series;
        extras.push({ id: "volume", series, pane: true });
        pane += 1;
      }
      if (wanted.has("rsi")) {
        const series = chart.addSeries(lc.LineSeries, { color: colors.accent, lineWidth: 1, priceLineVisible: false, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }, pane) as unknown as Series;
        extras.push({ id: "rsi", series, pane: true });
        pane += 1;
      }
      if (wanted.has("macd")) {
        const hist = chart.addSeries(lc.HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane) as unknown as Series;
        extras.push({ id: "macd-h", series: hist, pane: true });
        addLine("macd", colors.accent, pane);
        addLine("macd-s", colors.muted, pane);
        pane += 1;
      }
      if (wanted.has("atr")) {
        addLine("atr", colors.down, pane);
        pane += 1;
      }
      if (wanted.has("stoch")) {
        const series = chart.addSeries(lc.LineSeries, { color: colors.accent, lineWidth: 1, priceLineVisible: false, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }, pane) as unknown as Series;
        extras.push({ id: "stoch", series, pane: true });
      }
      const panes = chart.panes();
      panes.forEach((item, index) => item.setStretchFactor(index === 0 ? 4 : 1));

      const byTime = new Map<number, Bar>();
      let memory = { n: 0, t0: 0, t1: 0, fitted: "" };

      const points = (values: Array<number | null>) => {
        const data: { time: never; value: number }[] = [];
        const bars = barsRef.current;
        for (let i = 0; i < bars.length; i++) if (values[i] != null) data.push({ time: asTime(bars[i].time), value: values[i] as number });
        return data;
      };
      const pack = (id: string) => {
        const bars = barsRef.current;
        const values = closes();
        if (id === "sma") return points(sma(values, tune.sma));
        if (id === "ema") return points(ema(values, tune.ema));
        if (id === "vwap") return points(vwap(bars));
        if (id === "rsi") return points(rsi(values, tune.rsi));
        if (id === "atr") return points(atr(bars, tune.atr));
        if (id === "stoch") return points(stochastic(bars, tune.stoch));
        if (id === "bb-mid" || id === "bb-up" || id === "bb-dn") {
          const band = bollinger(values, tune.bb, tune.bbMult);
          return points(id === "bb-mid" ? band.mid : id === "bb-up" ? band.upper : band.lower);
        }
        if (id === "macd" || id === "macd-s" || id === "macd-h") {
          const line = macd(values, tune.macdFast, tune.macdSlow, tune.macdSignal);
          if (id === "macd") return points(line.macdLine);
          if (id === "macd-s") return points(line.signalLine);
          const data: object[] = [];
          for (let i = 0; i < bars.length; i++) {
            const value = line.hist[i];
            if (value == null) continue;
            data.push({ time: asTime(bars[i].time), value, color: value >= 0 ? colors.up : colors.down });
          }
          return data;
        }
        if (id === "volume") {
          return bars.map((bar) => ({ time: asTime(bar.time), value: bar.volume, color: bar.close >= bar.open ? colors.up : colors.down }));
        }
        return [];
      };
      const mainPoint = (bar: Bar) =>
        style === "line" || style === "area"
          ? { time: asTime(bar.time), value: bar.close }
          : { time: asTime(bar.time), open: bar.open, high: bar.high, low: bar.low, close: bar.close };

      const paint = (next: Bar[]) => {
        byTime.clear();
        for (const bar of next) byTime.set(bar.time, bar);
        barsRef.current = next;
        if (!next.length) {
          (main as unknown as Series).setData([]);
          for (const extra of extras) extra.series.setData([]);
          memory = { n: 0, t0: 0, t1: 0, fitted: "" };
          redrawRef.current();
          return;
        }
        const last = next[next.length - 1];
        const incremental =
          memory.n > 0 &&
          memory.t0 === next[0].time &&
          ((memory.n === next.length && memory.t1 === last.time) || (memory.n + 1 === next.length && next[next.length - 2]?.time === memory.t1));
        const write = (series: Series, data: object[], update: object | null) => {
          if (incremental && update) {
            try {
              series.update(update);
              return;
            } catch {
              /* fall through */
            }
          }
          series.setData(data);
        };
        if (style === "line" || style === "area") {
          write(main as unknown as Series, next.map((bar) => ({ time: asTime(bar.time), value: bar.close })), mainPoint(last));
        } else {
          write(main as unknown as Series, next.map((bar) => mainPoint(bar)), mainPoint(last));
        }
        for (const extra of extras) {
          const data = pack(extra.id);
          const update = data.length ? (data[data.length - 1] as object) : null;
          write(extra.series, data, incremental ? update : null);
        }
        memory.n = next.length;
        memory.t0 = next[0].time;
        memory.t1 = last.time;
        if (memory.fitted !== propsRef.current.resetKey) {
          chart.timeScale().fitContent();
          memory.fitted = propsRef.current.resetKey;
        }
        redrawRef.current();
      };

      apiRef.current = {
        timeToX: (time) => chart.timeScale().timeToCoordinate(asTime(time)) as number | null,
        priceToY: (price) => main.priceToCoordinate(price),
        xToTime: (x) => {
          const time = chart.timeScale().coordinateToTime(x);
          return typeof time === "number" ? time : null;
        },
        yToPrice: (y) => main.coordinateToPrice(y),
        reset: () => chart.timeScale().fitContent(),
      };
      paintRef.current = paint;
      const placeTag = () => {
        const tag = labelRef.current;
        const price = barsRef.current.at(-1)?.close;
        const y = price == null ? null : main.priceToCoordinate(price);
        if (!tag) return;
        if (y == null) {
          tag.style.opacity = "0";
          return;
        }
        tag.style.opacity = "1";
        tag.style.top = `${y}px`;
      };
      const redraw = () => {
        const surface = canvasRef.current;
        const api = apiRef.current;
        if (!surface || !api) return;
        const width = surface.clientWidth;
        const height = surface.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        surface.width = Math.max(1, Math.floor(width * dpr));
        surface.height = Math.max(1, Math.floor(height * dpr));
        const ctx = surface.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        if (!propsRef.current.showDrawings) {
          placeTag();
          return;
        }
        const live = dragRef.current;
        const list = propsRef.current.drawings.map((item) => (live && item.id === live.id ? live.next : item));
        const draft = draftRef.current;
        if (draft.length) list.push({ id: "draft", kind: propsRef.current.tool === "cursor" || propsRef.current.tool === "move" ? "trend" : propsRef.current.tool, points: draft, text: propsRef.current.textLabel });
        for (const drawing of list) paintDrawing(ctx, api, drawing, drawing.id === propsRef.current.selectedId || drawing.id === "draft", colors, width, height, propsRef.current.frameSeconds);
        placeTag();
      };
      redrawRef.current = redraw;
      chart.timeScale().subscribeVisibleLogicalRangeChange(redraw);
      chart.subscribeCrosshairMove((param) => {
        const time = param.time;
        propsRef.current.onHover(typeof time === "number" ? byTime.get(time) ?? null : null);
      });
      const observer = new ResizeObserver(() => redraw());
      observer.observe(node);
      paint(barsRef.current);
      teardown = () => {
        observer.disconnect();
        chart.remove();
        apiRef.current = null;
        paintRef.current = null;
      };
    })();
    return () => {
      dead = true;
      teardown();
    };
  }, [props.theme, props.style, props.grid, props.crosshair, props.indicators, props.settings, props.frameSeconds, props.spacing]);

  useEffect(() => {
    paintRef.current?.(props.bars);
  }, [props.bars]);

  useEffect(() => {
    redrawRef.current();
  }, [props.drawings, props.selectedId, props.showDrawings, props.tool, props.theme]);

  const localPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const tool = props.tool;
    if (tool === "cursor") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = localPoint(event);
    if (tool === "brush") {
      const hit = propsRef.current && apiRef.current?.xToTime(point.x);
      const price = apiRef.current?.yToPrice(point.y);
      if (hit == null || price == null) return;
      draftRef.current = [{ time: hit, price }];
      return;
    }
    if (tool === "move" && props.selectedId) {
      const drawing = props.drawings.find((item) => item.id === props.selectedId);
      if (!drawing) return;
      dragRef.current = { id: drawing.id, origin: drawing.points.map((item) => ({ ...item })), x: point.x, y: point.y, next: drawing };
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const api = apiRef.current;
    if (!api) return;
    const point = localPoint(event);
    if (props.tool === "brush" && draftRef.current.length) {
      const time = api.xToTime(point.x);
      const price = api.yToPrice(point.y);
      const last = draftRef.current[draftRef.current.length - 1];
      if (time == null || price == null || !last) return;
      if (Math.abs(time - last.time) < 1 && Math.abs(price - last.price) / Math.abs(last.price || 1) < 0.00005) return;
      draftRef.current = [...draftRef.current, { time, price }];
      redrawRef.current();
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const t0 = api.xToTime(drag.x);
    const t1 = api.xToTime(point.x);
    const p0 = api.yToPrice(drag.y);
    const p1 = api.yToPrice(point.y);
    if (t0 == null || t1 == null || p0 == null || p1 == null) return;
    drag.next = {
      ...drag.next,
      points: drag.origin.map((item) => ({ time: item.time + (t1 - t0), price: item.price + (p1 - p0) })),
    };
    redrawRef.current();
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const api = apiRef.current;
    const tool = props.tool;
    if (!api || tool === "cursor") return;
    if (tool === "move") {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag) return;
      props.onDrawings(props.drawings.map((item) => (item.id === drag.id ? drag.next : item)));
      return;
    }
    if (tool === "brush") {
      const points = draftRef.current;
      draftRef.current = [];
      if (points.length > 1) props.onDrawings([...props.drawings, { id: newId(), kind: "brush", points }]);
      redrawRef.current();
      return;
    }
    const point = localPoint(event);
    const time = api.xToTime(point.x);
    const price = api.yToPrice(point.y);
    if (time == null || price == null) return;
    const next = [...draftRef.current, { time, price }];
    if (next.length >= clicksFor(tool)) {
      draftRef.current = [];
      const id = newId();
      props.onDrawings([...props.drawings, { id, kind: tool, points: next, text: tool === "text" ? props.textLabel : undefined }]);
      props.onSelect(id);
    } else {
      draftRef.current = next;
    }
    redrawRef.current();
  };

  return (
    <div className="relative h-full w-full">
      <div ref={host} className="h-full w-full" />
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full ${props.tool === "cursor" ? "pointer-events-none" : "touch-none"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      />
      <div
        ref={labelRef}
        className="pointer-events-none absolute right-1 z-10 -translate-y-1/2 rounded-md bg-ink px-2 py-1 text-right text-[11px] font-semibold leading-tight text-bg tabular-nums"
        style={{ opacity: 0 }}
      >
        <div>{props.priceText}</div>
        {props.countdown ? <div className="font-medium opacity-90">{props.countdown}</div> : null}
      </div>
    </div>
  );
}));

function newId() {
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function paintDrawing(
  ctx: CanvasRenderingContext2D,
  api: PointFn,
  drawing: Drawing,
  active: boolean,
  colors: { accent: string; up: string; down: string; muted: string },
  width: number,
  height: number,
  frameSeconds: number,
) {
  const xy = drawing.points.map((point) => ({ ...point, x: api.timeToX(point.time), y: api.priceToY(point.price) }));
  if (xy.some((point) => point.x == null || point.y == null)) return;
  const pts = xy as { time: number; price: number; x: number; y: number }[];
  ctx.save();
  ctx.strokeStyle = colors.accent;
  ctx.fillStyle = colors.accent;
  ctx.lineWidth = active ? 2 : 1.25;
  ctx.font = "11px Inter, sans-serif";
  ctx.beginPath();
  if (drawing.kind === "hline" && pts[0]) {
    ctx.moveTo(0, pts[0].y);
    ctx.lineTo(width, pts[0].y);
    ctx.stroke();
    ctx.fillText(pts[0].price.toFixed(2), 8, pts[0].y - 4);
  } else if (drawing.kind === "vline" && pts[0]) {
    ctx.moveTo(pts[0].x, 0);
    ctx.lineTo(pts[0].x, height);
    ctx.stroke();
  } else if ((drawing.kind === "trend" || drawing.kind === "measure") && pts[1]) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.stroke();
    if (drawing.kind === "measure") {
      const delta = pts[1].price - pts[0].price;
      const pct = pts[0].price ? (delta / pts[0].price) * 100 : 0;
      const bars = frameSeconds > 0 ? Math.round(Math.abs(pts[1].time - pts[0].time) / frameSeconds) : 0;
      ctx.fillStyle = delta >= 0 ? colors.up : colors.down;
      ctx.fillText(`${delta >= 0 ? "+" : ""}${delta.toFixed(2)}  ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%  ${bars} bars`, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2 - 6);
    }
  } else if (drawing.kind === "ray" && pts[1]) {
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    const target = dx >= 0 ? width : 0;
    const y = dx === 0 ? pts[1].y : pts[0].y + (dy * (target - pts[0].x)) / dx;
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(target, y);
    ctx.stroke();
  } else if (drawing.kind === "rect" && pts[1]) {
    ctx.strokeRect(Math.min(pts[0].x, pts[1].x), Math.min(pts[0].y, pts[1].y), Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y));
  } else if (drawing.kind === "fib" && pts[1]) {
    const left = Math.min(pts[0].x, pts[1].x);
    const right = Math.max(pts[0].x, pts[1].x);
    for (const level of FIB) {
      const price = pts[0].price + (pts[1].price - pts[0].price) * level;
      const y = api.priceToY(price);
      if (y == null) continue;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.fillText(`${(level * 100).toFixed(1)}  ${price.toFixed(2)}`, right + 4, y - 2);
    }
  } else if (drawing.kind === "channel" && pts[1]) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    if (pts[2]) {
      const off = pts[2].price - pts[1].price;
      const y0 = api.priceToY(pts[0].price + off);
      const y1 = api.priceToY(pts[1].price + off);
      if (y0 != null && y1 != null) {
        ctx.moveTo(pts[0].x, y0);
        ctx.lineTo(pts[1].x, y1);
      }
    }
    ctx.stroke();
  } else if (drawing.kind === "brush" && pts.length > 1) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const point of pts.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.stroke();
  } else if (drawing.kind === "text" && pts[0]) {
    ctx.fillText(drawing.text || "Text", pts[0].x, pts[0].y);
  }
  if (active) {
    ctx.fillStyle = colors.accent;
    for (const point of pts) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
