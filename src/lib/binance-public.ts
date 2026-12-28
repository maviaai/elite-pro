import type { Bar, CandlePack } from "@/lib/market";
import { mergeHistory } from "@/lib/live-candles";

const BASES = ["https://data-api.binance.vision", "https://api.binance.com"];

async function api(path: string, signal?: AbortSignal): Promise<unknown> {
  for (const base of BASES) {
    if (signal?.aborted) break;
    try {
      const timeout = AbortSignal.timeout(5_000);
      const res = await fetch(base + path, {
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      // Respect throttling rather than retrying it against another hostname.
      if (res.status === 429 || res.status === 418) return null;
      if (res.ok) return await res.json();
    } catch {
      /* try the other official public endpoint */
    }
  }
  return null;
}

export async function binanceCandles(
  pair: string,
  interval: string,
  signal?: AbortSignal,
): Promise<CandlePack | null> {
  const [rows, rawTicker] = await Promise.all([
    api(
      `/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${encodeURIComponent(interval)}&limit=500`,
      signal,
    ),
    api(`/api/v3/ticker/24hr?symbol=${encodeURIComponent(pair)}`, signal),
  ]);
  if (!Array.isArray(rows)) return null;
  const parsed: Bar[] = rows
    .filter((row) => Array.isArray(row) && row.length >= 6)
    .map((row) => ({
      time: Number(row[0]) / 1000,
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    }));
  const bars = mergeHistory(parsed);
  if (!bars.length) return null;
  const ticker = rawTicker as {
    lastPrice?: string;
    priceChange?: string;
    priceChangePercent?: string;
    closeTime?: number;
  } | null;
  const price = Number(ticker?.lastPrice);
  const change = Number(ticker?.priceChange);
  const pct = Number(ticker?.priceChangePercent);
  return {
    bars,
    price: Number.isFinite(price) ? price : bars.at(-1)!.close,
    change: Number.isFinite(change) ? change : null,
    changePct: Number.isFinite(pct) ? pct : null,
    source: "binance",
    delayed: false,
    marketState: "REGULAR",
    note: `Binance spot · ${pair}`,
    asOf: Number(ticker?.closeTime) || Date.now(),
  };
}
