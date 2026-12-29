import type { Bar } from "./market.ts";

export const MAX_CHART_BARS = 1500;
export const STREAM_STALE_MS = 12_000;

type Trade = { id: number; time: number; price: number; quantity: number };
type Kline = { bar: Bar; lastId: number; final: boolean };
type Bucket = {
  snapshot: Kline | null;
  trades: Trade[];
  bar: Bar;
  lastId: number;
  overflow: boolean;
};

export function bucketStart(ms: number, interval: string, seconds: number) {
  const sec = Math.floor(ms / 1000);
  if (interval === "1M") {
    const date = new Date(ms);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000;
  }
  // Binance weekly candles start Monday at 00:00 UTC.
  const offset = interval === "1w" ? 4 * 86400 : 0;
  return Math.floor((sec - offset) / seconds) * seconds + offset;
}

export function validBar(bar: Bar) {
  return (
    Number.isSafeInteger(bar.time) &&
    bar.time > 0 &&
    [bar.open, bar.high, bar.low, bar.close].every(
      (v) => Number.isFinite(v) && v > 0,
    ) &&
    Number.isFinite(bar.volume) &&
    bar.volume >= 0 &&
    bar.high >= Math.max(bar.open, bar.close) &&
    bar.low <= Math.min(bar.open, bar.close)
  );
}

export function mergeHistory(
  history: Bar[],
  streamed: Bar[] = [],
  limit = MAX_CHART_BARS,
) {
  const map = new Map<number, Bar>();
  for (const bar of [...history, ...streamed])
    if (validBar(bar)) map.set(bar.time, bar);
  return [...map.values()].sort((a, b) => a.time - b.time).slice(-limit);
}

function addTrade(bar: Bar, trade: Trade): Bar {
  return {
    ...bar,
    high: Math.max(bar.high, trade.price),
    low: Math.min(bar.low, trade.price),
    close: trade.price,
    volume: bar.volume + trade.quantity,
  };
}

// Keep the authoritative exchange candle and the individual trades not yet
// included in it. This prevents a slower kline message rewinding the price or
// counting the same trades twice. Each bucket is reconciled independently.
export class LiveCandles {
  private buckets = new Map<number, Bucket>();
  private latest = 0;
  private pair: string;
  private interval: string;
  private seconds: number;
  constructor(pair: string, interval: string, seconds: number) {
    this.pair = pair;
    this.interval = interval;
    this.seconds = seconds;
  }

  ingest(raw: unknown): { bar: Bar; at: number } | null {
    if (!raw || typeof raw !== "object") return null;
    const outer = raw as Record<string, any>;
    const event = outer.data ?? outer;
    if (!event || event.s !== this.pair) return null;
    const at = Number(event.E);
    if (!Number.isFinite(at) || at <= 0) return null;
    if (event.e === "kline") {
      const k = event.k;
      if (!k || k.i !== this.interval || k.s !== this.pair) return null;
      const bar: Bar = {
        time: Number(k.t) / 1000,
        open: Number(k.o),
        high: Number(k.h),
        low: Number(k.l),
        close: Number(k.c),
        volume: Number(k.v),
      };
      const lastId = Number(k.L);
      if (!validBar(bar) || !Number.isSafeInteger(lastId)) return null;
      const previous = this.buckets.get(bar.time);
      if (
        previous?.snapshot &&
        (previous.snapshot.final || previous.snapshot.lastId > lastId)
      )
        return null;
      if (bar.time < this.latest && !previous) return null;
      const trades =
        k.x === true
          ? []
          : (previous?.trades ?? []).filter((trade) => trade.id > lastId);
      // If a very busy exchange overflowed the bounded buffer, wait for the
      // exchange snapshot to catch up instead of producing incomplete volume.
      if (previous?.overflow && lastId < previous.lastId) return null;
      let next = bar;
      for (const trade of trades) next = addTrade(next, trade);
      this.save(bar.time, {
        snapshot: { bar, lastId, final: k.x === true },
        trades,
        bar: next,
        lastId: trades.at(-1)?.id ?? lastId,
        overflow: false,
      });
      return { bar: next, at };
    }
    if (event.e !== "trade") return null;
    const trade: Trade = {
      id: Number(event.t),
      time: Number(event.T),
      price: Number(event.p),
      quantity: Number(event.q),
    };
    if (
      !Number.isSafeInteger(trade.id) ||
      !Number.isFinite(trade.time) ||
      trade.time <= 0 ||
      !Number.isFinite(trade.price) ||
      trade.price <= 0 ||
      !Number.isFinite(trade.quantity) ||
      trade.quantity <= 0
    )
      return null;
    const time = bucketStart(trade.time, this.interval, this.seconds);
    const previous = this.buckets.get(time);
    // A fresh stream waits for the first exchange candle, so reconnecting in
    // the middle of a candle cannot invent an opening price.
    if (!previous && (!this.latest || time <= this.latest)) return null;
    if (
      previous &&
      (previous.snapshot?.final ||
        trade.id <= previous.lastId ||
        previous.overflow)
    )
      return null;
    const bar = previous
      ? addTrade(previous.bar, trade)
      : {
          time,
          open: trade.price,
          high: trade.price,
          low: trade.price,
          close: trade.price,
          volume: trade.quantity,
        };
    const trades = previous?.trades ?? [];
    if (trades.length >= 5000) {
      if (previous) previous.overflow = true;
      return null;
    }
    trades.push(trade);
    this.save(time, {
      snapshot: previous?.snapshot ?? null,
      trades,
      bar,
      lastId: trade.id,
      overflow: false,
    });
    return { bar, at };
  }

  private save(time: number, bucket: Bucket) {
    this.buckets.set(time, bucket);
    this.latest = Math.max(this.latest, time);
    if (this.buckets.size > 4) {
      for (const key of [...this.buckets.keys()]
        .sort((a, b) => a - b)
        .slice(0, -4))
        this.buckets.delete(key);
    }
  }
}

export function streamIsFresh(
  lastReceived: number,
  lastEvent: number,
  now: number,
) {
  return (
    lastReceived > 0 &&
    lastEvent > 0 &&
    now - lastReceived < STREAM_STALE_MS &&
    now - lastEvent < STREAM_STALE_MS &&
    lastEvent - now < 5000
  );
}

// An exchange frame normally changes only the tail of the sorted series.
export function applyFrame(history: Bar[], updates: Bar[]) {
  if (updates.length !== 1) return mergeHistory(history, updates);
  const bar = updates[0];
  if (!validBar(bar)) return history;
  const last = history.at(-1);
  if (last && bar.time < last.time) return mergeHistory(history, updates);
  const next = history.slice(history.length >= MAX_CHART_BARS && last?.time !== bar.time ? 1 : 0);
  if (last?.time === bar.time) next[next.length - 1] = bar;
  else next.push(bar);
  return next;
}
