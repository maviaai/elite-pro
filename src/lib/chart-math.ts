import type { Bar } from "@/lib/market";

export type DrawKind =
  | "trend"
  | "hline"
  | "vline"
  | "ray"
  | "rect"
  | "fib"
  | "channel"
  | "brush"
  | "text"
  | "measure";

export type DrawPoint = { time: number; price: number };

export type Drawing = {
  id: string;
  kind: DrawKind;
  points: DrawPoint[];
  text?: string;
};

export type IndicatorId = "sma" | "ema" | "bb" | "vwap" | "volume" | "rsi" | "macd" | "atr" | "stoch";

export type IndicatorSettings = {
  sma: number;
  ema: number;
  bb: number;
  bbMult: number;
  rsi: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  atr: number;
  stoch: number;
};

export const INDICATOR_DEFAULTS: IndicatorSettings = {
  sma: 20,
  ema: 21,
  bb: 20,
  bbMult: 2,
  rsi: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  atr: 14,
  stoch: 14,
};

export const INDICATOR_LIST: { id: IndicatorId; name: string; hint: string }[] = [
  { id: "sma", name: "SMA", hint: "Simple moving average" },
  { id: "ema", name: "EMA", hint: "Exponential moving average" },
  { id: "bb", name: "Bollinger Bands", hint: "SMA with deviation bands" },
  { id: "vwap", name: "VWAP", hint: "Volume-weighted average price" },
  { id: "volume", name: "Volume", hint: "Traded volume" },
  { id: "rsi", name: "RSI", hint: "Relative strength index" },
  { id: "macd", name: "MACD", hint: "Moving average convergence" },
  { id: "atr", name: "ATR", hint: "Average true range" },
  { id: "stoch", name: "Stochastic", hint: "Stochastic oscillator" },
];

export function aggregateBars(bars: Bar[], seconds: number): Bar[] {
  if (seconds <= 0) return bars;
  const buckets = new Map<number, Bar>();
  for (const bar of bars) {
    const key = Math.floor(bar.time / seconds) * seconds;
    const current = buckets.get(key);
    if (!current) {
      buckets.set(key, { ...bar, time: key });
      continue;
    }
    current.high = Math.max(current.high, bar.high);
    current.low = Math.min(current.low, bar.low);
    current.close = bar.close;
    current.volume += bar.volume;
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

export function sma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period < 1) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function ema(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period < 1 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  let prev = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < period) {
      sum += values[i];
      if (i === period - 1) {
        prev = sum / period;
        out[i] = prev;
      }
    } else {
      prev = values[i] * k + prev * (1 - k);
      out[i] = prev;
    }
  }
  return out;
}

export function rsi(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period < 1 || values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1];
    if (delta >= 0) gain += delta;
    else loss -= delta;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  const score = () => (avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
  out[period] = score();
  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(delta, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-delta, 0)) / period;
    out[i] = score();
  }
  return out;
}

export function macd(values: number[], fast: number, slow: number, signal: number) {
  const fastLine = ema(values, fast);
  const slowLine = ema(values, slow);
  const macdLine: Array<number | null> = values.map((_, i) =>
    fastLine[i] == null || slowLine[i] == null ? null : (fastLine[i] as number) - (slowLine[i] as number),
  );
  const compact = macdLine.map((value) => value ?? 0);
  const start = macdLine.findIndex((value) => value != null);
  const signalFull = ema(start < 0 ? [] : compact.slice(start), signal);
  const signalLine: Array<number | null> = Array(values.length).fill(null);
  const hist: Array<number | null> = Array(values.length).fill(null);
  if (start >= 0) {
    for (let i = 0; i < signalFull.length; i++) {
      signalLine[start + i] = signalFull[i];
      if (signalFull[i] != null && macdLine[start + i] != null) hist[start + i] = (macdLine[start + i] as number) - (signalFull[i] as number);
    }
  }
  return { macdLine, signalLine, hist };
}

export function bollinger(values: number[], period: number, mult: number) {
  const mid = sma(values, period);
  const upper: Array<number | null> = Array(values.length).fill(null);
  const lower: Array<number | null> = Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    if (mid[i] == null) continue;
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = values[j] - (mid[i] as number);
      sum += diff * diff;
    }
    const sd = Math.sqrt(sum / period);
    upper[i] = (mid[i] as number) + mult * sd;
    lower[i] = (mid[i] as number) - mult * sd;
  }
  return { mid, upper, lower };
}

export function vwap(bars: Bar[]): Array<number | null> {
  const out: Array<number | null> = Array(bars.length).fill(null);
  let pv = 0;
  let vol = 0;
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (!(bar.volume > 0)) {
      out[i] = vol > 0 ? pv / vol : null;
      continue;
    }
    const typical = (bar.high + bar.low + bar.close) / 3;
    pv += typical * bar.volume;
    vol += bar.volume;
    out[i] = pv / vol;
  }
  return out;
}

export function atr(bars: Bar[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(bars.length).fill(null);
  if (period < 1 || bars.length <= period) return out;
  const tr: number[] = [];
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const prev = i > 0 ? bars[i - 1].close : bar.close;
    tr.push(Math.max(bar.high - bar.low, Math.abs(bar.high - prev), Math.abs(bar.low - prev)));
  }
  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let prev = sum / period;
  out[period] = prev;
  for (let i = period + 1; i < bars.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

export function stochastic(bars: Bar[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(bars.length).fill(null);
  if (period < 1) return out;
  for (let i = period - 1; i < bars.length; i++) {
    let high = -Infinity;
    let low = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      high = Math.max(high, bars[j].high);
      low = Math.min(low, bars[j].low);
    }
    const span = high - low;
    out[i] = span === 0 ? 50 : ((bars[i].close - low) / span) * 100;
  }
  return out;
}

export function candleCloseMs(openSec: number, frameId: string, seconds: number) {
  if (frameId === "1M") {
    const date = new Date(openSec * 1000);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  }
  if (frameId === "1W") return openSec * 1000 + 7 * 86_400_000;
  const step = Math.max(1, seconds);
  return (Math.floor(openSec / step) * step + step) * 1000;
}

export function fmtRemain(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function clicksFor(kind: DrawKind) {
  if (kind === "hline" || kind === "vline" || kind === "text") return 1;
  if (kind === "channel") return 3;
  if (kind === "brush") return 0;
  return 2;
}
