import { createServerFn } from "@tanstack/react-start";
import { binanceCandles } from "@/lib/binance-public";
import { aggregateBars, rsi } from "@/lib/chart-math";
import { BINANCE_SYMBOL, findFrame, findInst, UNIVERSE } from "@/lib/universe";

export type Quote = {
  symbol: string;
  name: string;
  group: string;
  badge: string;
  tone: string;
  title: string;
  price: number | null;
  changePct: number | null;
  closes?: number[];
  previousClose?: number;
  high?: number;
  low?: number;
  volume?: number | null;
  rsi?: number | null;
  asOf?: number;
  marketState?: string;
};

export type Bar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type CandlePack = {
  bars: Bar[];
  price: number | null;
  change: number | null;
  changePct: number | null;
  source: "binance" | "yahoo" | "none";
  delayed: boolean;
  marketState: string;
  note: string;
  asOf: number;
};

export type Headline = {
  title: string;
  url: string;
  time: string;
  source: string;
};

export type CalEvent = {
  title: string;
  country: string;
  when: string;
  impact: string;
};

type Yahoo = {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
      meta?: {
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        marketState?: string;
        regularMarketTime?: number;
      };
    }>;
    error?: { description?: string };
  };
};

const cache = new Map<string, { at: number; body: Yahoo }>();

async function yahoo(
  symbol: string,
  interval: string,
  range: string,
): Promise<Yahoo> {
  const key = `${symbol}|${interval}|${range}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 8_000) return hit.body;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`;
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error("Quote feed unavailable");
  const body = (await res.json()) as Yahoo;
  if (body.chart?.error)
    throw new Error(body.chart.error.description || "Quote feed unavailable");
  cache.set(key, { at: Date.now(), body });
  return body;
}

function readQuote(body: Yahoo): {
  price: number | null;
  change: number | null;
  changePct: number | null;
  marketState: string;
  asOf: number;
} {
  const meta = body.chart?.result?.[0]?.meta;
  const price =
    typeof meta?.regularMarketPrice === "number"
      ? meta.regularMarketPrice
      : null;
  const prev = meta?.previousClose;
  const change =
    price != null && typeof prev === "number" ? price - prev : null;
  const changePct =
    change != null && typeof prev === "number" && prev !== 0
      ? (change / prev) * 100
      : null;
  return {
    price,
    change,
    changePct,
    marketState: meta?.marketState ?? "",
    asOf:
      typeof meta?.regularMarketTime === "number"
        ? meta.regularMarketTime * 1000
        : 0,
  };
}

function readBars(body: Yahoo): Bar[] {
  const result = body.chart?.result?.[0];
  const times = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote) return [];
  const bars: Bar[] = [];
  for (let i = 0; i < times.length; i++) {
    const open = quote.open?.[i];
    const high = quote.high?.[i];
    const low = quote.low?.[i];
    const close = quote.close?.[i];
    if (
      open == null ||
      high == null ||
      low == null ||
      close == null ||
      ![open, high, low, close, times[i]].every(Number.isFinite) ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      times[i] <= (bars.at(-1)?.time ?? 0)
    )
      continue;
    const volume = quote.volume?.[i];
    bars.push({
      time: times[i],
      open,
      high,
      low,
      close,
      volume: typeof volume === "number" ? volume : 0,
    });
  }
  return bars;
}

function feedNote(symbol: string, source: CandlePack["source"]) {
  if (source === "binance") return "Binance spot";
  if (symbol === "XAUUSD") return "COMEX gold futures (GC=F) · not spot gold";
  if (symbol === "EURUSD" || symbol === "USDJPY")
    return "Yahoo FX public print";
  return "Yahoo Finance public print";
}

async function oneQuote(inst: (typeof UNIVERSE)[number]): Promise<Quote> {
  try {
    const body = await yahoo(inst.yahoo, "1d", "3mo");
    const { price, asOf, marketState } = readQuote(body);
    const bars = readBars(body),
      closes = bars.map((b) => b.close);
    const previous =
      body.chart?.result?.[0]?.meta?.previousClose ?? closes.at(-2);
    const changePct =
      price != null && previous ? (price / previous - 1) * 100 : null;
    return {
      ...inst,
      price,
      asOf,
      marketState,
      changePct,
      previousClose: previous,
      high: bars.at(-1)?.high,
      low: bars.at(-1)?.low,
      volume: bars.at(-1)?.volume || null,
      rsi: rsi(closes, 14).at(-1) ?? null,
      closes: closes.slice(-5),
    };
  } catch {
    return { ...inst, price: null, changePct: null };
  }
}

let inFlight: Promise<Quote[]> | null = null;
let quoteCache: { at: number; rows: Quote[] } | null = null;

export const getQuotes = createServerFn({ method: "GET" }).handler(async () => {
  if (quoteCache && Date.now() - quoteCache.at < 15_000) return quoteCache.rows;
  if (!inFlight)
    inFlight = Promise.all(UNIVERSE.map(oneQuote))
      .then((rows) => {
        quoteCache = { at: Date.now(), rows };
        return rows;
      })
      .finally(() => {
        inFlight = null;
      });
  return inFlight;
});

const INTRADAY = new Set(["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h"]);

export const getCandles = createServerFn({ method: "POST" })
  .validator((input: { symbol: string; frame: string }) => ({
    symbol: String(input?.symbol ?? "XAUUSD").toUpperCase(),
    frame: String(input?.frame ?? "5m"),
  }))
  .handler(async ({ data }): Promise<CandlePack> => {
    const inst = findInst(data.symbol);
    const empty = (note: string): CandlePack => ({
      bars: [],
      price: null,
      change: null,
      changePct: null,
      source: "none",
      delayed: true,
      marketState: "",
      note,
      asOf: 0,
    });
    if (!inst) return empty("Unknown symbol");
    const frame = findFrame(data.frame);
    if (frame.cryptoOnly && inst.group !== "Crypto")
      return empty("1 second candles are only available on crypto streams");
    const pair = BINANCE_SYMBOL[inst.symbol];
    if (pair) {
      const pack = await binanceCandles(pair, frame.binance);
      if (pack) return pack;
      if (frame.cryptoOnly)
        return empty(
          "Waiting for Binance 1-second candles. No substitute prices are used.",
        );
    }
    try {
      const [body, snapshot] = await Promise.all([
        yahoo(inst.yahoo, frame.interval, frame.range),
        oneQuote(inst),
      ]);
      const quote = readQuote(body);
      // Historical range baselines must never be displayed as daily change.
      if (quote.change == null && quote.price != null) {
        const close = snapshot.previousClose;
        if (
          close &&
          snapshot.changePct != null &&
          snapshot.asOf &&
          quote.asOf &&
          Math.abs(snapshot.asOf - quote.asOf) < 3600000
        ) {
          quote.change = quote.price - close;
          quote.changePct = (100 * quote.change) / close;
        }
      }
      const raw = readBars(body);
      const bars = INTRADAY.has(frame.id)
        ? aggregateBars(raw, frame.seconds)
        : raw;
      const last = bars[bars.length - 1];
      return {
        bars,
        price: quote.price ?? last?.close ?? null,
        change: quote.change,
        changePct: quote.changePct,
        source: "yahoo",
        delayed: true,
        marketState: quote.marketState,
        note: feedNote(inst.symbol, "yahoo"),
        asOf: quote.asOf || (last ? last.time * 1000 : 0),
      };
    } catch {
      return empty("Chart feed unavailable");
    }
  });

function decode(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function safeHttp(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:")
      return parsed.toString();
  } catch {
    /* ignore */
  }
  return "";
}

async function loadNews(): Promise<Headline[]> {
  const res = await fetch("https://feeds.bbci.co.uk/news/business/rss.xml", {
    headers: { accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12);
  return items
    .map((match) => {
      const block = match[1];
      const title = decode(
        block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "",
      );
      const url = safeHttp(
        decode(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? ""),
      );
      const time = decode(
        block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? "",
      );
      if (!title || !url) return null;
      return { title, url, time, source: "BBC Business" };
    })
    .filter((item): item is Headline => item !== null);
}

async function loadCalendar(): Promise<CalEvent[]> {
  const res = await fetch(
    "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
    {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as Array<{
    title?: string;
    country?: string;
    date?: string;
    impact?: string;
  }>;
  const now = Date.now();
  return rows
    .filter(
      (row) =>
        row.title && row.date && new Date(row.date).getTime() >= now - 3600_000,
    )
    .slice(0, 10)
    .map((row) => ({
      title: String(row.title),
      country: String(row.country ?? ""),
      when: String(row.date),
      impact: String(row.impact ?? ""),
    }));
}

let briefCache: { at: number; news: Headline[]; calendar: CalEvent[] } | null =
  null;

export const getBriefing = createServerFn({ method: "GET" }).handler(
  async () => {
    if (briefCache && Date.now() - briefCache.at < 60_000) {
      return { news: briefCache.news, calendar: briefCache.calendar };
    }
    const [news, calendar] = await Promise.all([
      loadNews().catch(() => [] as Headline[]),
      loadCalendar().catch(() => [] as CalEvent[]),
    ]);
    briefCache = { at: Date.now(), news, calendar };
    return { news, calendar };
  },
);
