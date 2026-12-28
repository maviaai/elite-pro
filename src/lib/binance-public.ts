import type { Bar, CandlePack } from "@/lib/market";

export async function binanceCandles(pair: string, interval: string): Promise<CandlePack | null> {
  try {
    const [klineRes, tickerRes] = await Promise.all([
      fetch(`https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=500`),
      fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`),
    ]);
    if (!klineRes.ok) return null;
    const rows = (await klineRes.json()) as unknown[];
    if (!Array.isArray(rows) || !rows.length) return null;
    const bars: Bar[] = [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const time = Number(row[0]) / 1000;
      const open = Number(row[1]);
      const high = Number(row[2]);
      const low = Number(row[3]);
      const close = Number(row[4]);
      const volume = Number(row[5]);
      if (![time, open, high, low, close].every(Number.isFinite)) continue;
      bars.push({ time, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 });
    }
    if (!bars.length) return null;
    let price: number | null = bars[bars.length - 1].close;
    let change: number | null = null;
    let changePct: number | null = null;
    if (tickerRes.ok) {
      const ticker = (await tickerRes.json()) as { lastPrice?: string; priceChange?: string; priceChangePercent?: string };
      const last = Number(ticker.lastPrice);
      const delta = Number(ticker.priceChange);
      const pct = Number(ticker.priceChangePercent);
      if (Number.isFinite(last)) price = last;
      if (Number.isFinite(delta)) change = delta;
      if (Number.isFinite(pct)) changePct = pct;
    }
    return {
      bars,
      price,
      change,
      changePct,
      source: "binance",
      delayed: false,
      marketState: "REGULAR",
      note: "Binance spot",
      asOf: Date.now(),
    };
  } catch {
    return null;
  }
}
