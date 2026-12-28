import { useEffect, useState } from "react";
import { binanceCandles } from "@/lib/binance-public";
import {
  LiveCandles,
  applyFrame,
  mergeHistory,
  streamIsFresh,
  STREAM_STALE_MS,
} from "@/lib/live-candles";
import { getCandles, type Bar, type CandlePack } from "@/lib/market";
import { BINANCE_SYMBOL, findFrame } from "@/lib/universe";

export type ChartStatus =
  | "connecting"
  | "live"
  | "updating"
  | "delayed"
  | "closed"
  | "reconnecting"
  | "down";
type ChartView = CandlePack & {
  key: string;
  status: ChartStatus;
  loading: boolean;
};

function initial(key: string): ChartView {
  return {
    key,
    bars: [],
    price: null,
    change: null,
    changePct: null,
    source: "none",
    marketState: "",
    delayed: true,
    note: "Connecting to price feed…",
    asOf: 0,
    status: "connecting",
    loading: true,
  };
}

const SOCKET_BASES = [
  "wss://data-stream.binance.vision",
  "wss://stream.binance.com:443",
  "wss://stream.binance.com:9443",
];

export function useMarketChart(symbol: string, frame: string) {
  const key = `${symbol}:${frame}`;
  const [view, setView] = useState<ChartView>(() => initial(key));
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const pair = BINANCE_SYMBOL[symbol];
    const spec = findFrame(frame);
    let current = initial(key);
    setView(current);
    const abort = new AbortController();
    let pollTimer = 0,
      reconnectTimer = 0,
      raf = 0;
    let socket: WebSocket | null = null;
    let failures = 0,
      endpoint = 0;
    let lastReceived = 0,
      lastEvent = 0,
      connectedAt = 0;
    let anchor: number | null = null;
    let loadingHistory = false;
    let everLive = false;
    const dirty = new Map<number, Bar>();
    const visible = () => document.visibilityState !== "hidden";

    const patch = (update: Partial<ChartView>) => {
      if (abort.signal.aborted) return;
      current = { ...current, ...update };
      setView(current);
    };
    const live = () =>
      socket?.readyState === WebSocket.OPEN &&
      streamIsFresh(lastReceived, lastEvent, Date.now());

    const flush = () => {
      raf = 0;
      if (abort.signal.aborted || !dirty.size) return;
      const streamed = [...dirty.values()];
      dirty.clear();
      const bars = applyFrame(
        current.source === "binance" ? current.bars : [],
        streamed,
      );
      const price = bars.at(-1)?.close ?? null;
      const change = price == null || anchor == null ? null : price - anchor;
      patch({
        bars,
        price,
        change,
        changePct: change == null || !anchor ? null : (change / anchor) * 100,
        asOf: Math.max(
          current.source === "binance" ? current.asOf : 0,
          lastEvent,
        ),
        source: "binance",
        delayed: !live(),
        marketState: "REGULAR",
        note: `Binance spot · ${pair}`,
        status: live() ? "live" : "reconnecting",
        loading: false,
      });
    };

    const load = async () => {
      if (
        abort.signal.aborted ||
        loadingHistory ||
        !visible()
      )
        return;
      window.clearTimeout(pollTimer);
      loadingHistory = true;
      try {
        const direct = pair
          ? await binanceCandles(pair, spec.binance, abort.signal)
          : null;
        if (abort.signal.aborted) return;
        const pack = direct ?? (await getCandles({ data: { symbol, frame } }));
        if (abort.signal.aborted) return;
        if (dirty.size) {
          window.cancelAnimationFrame(raf);
          flush();
        }
        if (
          pack.source === "binance" &&
          pack.price != null &&
          pack.change != null
        )
          anchor = pack.price - pack.change;
        if (
          pack.bars.length &&
          !(current.source === "binance" && pack.source !== "binance")
        ) {
          // Treat completed historical candles as authoritative, while the
          // stream owns the open candle and any newer buckets.
          const historyEnd = pack.bars.at(-1)!.time;
          const previous = current.source === pack.source ? current.bars : [];
          const old = previous.filter((bar) => bar.time < pack.bars[0].time);
          const open =
            pack.source === "binance" && everLive
              ? previous.filter(
                  (bar) =>
                    bar.time >= historyEnd &&
                    (live() || lastEvent >= pack.asOf),
                )
              : [];
          const bars = mergeHistory([...old, ...pack.bars], open);
          const fresh = pack.source === "binance" && live();
          const price = open.length
            ? bars.at(-1)!.close
            : (pack.price ?? bars.at(-1)!.close);
          const change =
            pack.source === "binance" && anchor != null
              ? price - anchor
              : pack.change;
          patch({
            ...pack,
            bars,
            price,
            change,
            changePct:
              pack.source === "binance" && anchor && change != null
                ? (change / anchor) * 100
                : pack.changePct,
            asOf: open.length ? Math.max(current.asOf, pack.asOf) : pack.asOf,
            delayed: !fresh,
            status:
              pack.source === "binance"
                ? fresh
                  ? "live"
                  : everLive
                    ? "reconnecting"
                    : "updating"
                : pack.marketState === "CLOSED"
                  ? "closed"
                  : "delayed",
            loading: false,
          });
        } else if (!current.bars.length) {
          patch({
            note: pack.note || "Chart feed unavailable",
            status: "down",
            loading: false,
          });
        } else if (!live()) {
          const note =
            current.source === "binance"
              ? `Binance spot · ${pair} · refresh unavailable`
              : "Refresh unavailable · showing last received candles";
          patch({
            status: "reconnecting",
            note,
            delayed: true,
            loading: false,
          });
        }
      } catch {
        if (!live())
          patch({
            note: "Feed unavailable · retrying",
            status: current.bars.length ? "reconnecting" : "down",
            delayed: true,
            loading: false,
          });
      } finally {
        loadingHistory = false;
        if (!abort.signal.aborted && visible())
          pollTimer = window.setTimeout(
            () => void load(),
            current.source === "binance" ? 30_000 : 8_000,
          );
      }
    };

    const connect = () => {
      if (
        !pair ||
        abort.signal.aborted ||
        !visible()
      )
        return;
      window.clearTimeout(reconnectTimer);
      const engine = new LiveCandles(pair, spec.binance, spec.seconds);
      const name = pair.toLowerCase();
      const url = `${SOCKET_BASES[endpoint % SOCKET_BASES.length]}/stream?streams=${name}@kline_${spec.binance}/${name}@trade`;
      const retrySocket = () => {
        if (abort.signal.aborted || !visible())
          return;
        failures += 1;
        endpoint += 1;
        lastReceived = 0;
        if (current.source === "binance" || !current.bars.length)
          patch({ status: "reconnecting", delayed: true });
        const delay = Math.min(25_000, 1000 * 2 ** Math.min(failures - 1, 5));
        reconnectTimer = window.setTimeout(
          connect,
          delay + Math.random() * 300,
        );
      };
      try {
        const ws = new WebSocket(url);
        socket = ws;
        connectedAt = Date.now();
        ws.onopen = () => {
          connectedAt = Date.now();
        };
        ws.onmessage = (event) => {
          if (abort.signal.aborted || socket !== ws) return;
          try {
            const next = engine.ingest(JSON.parse(String(event.data)));
            if (!next) return;
            const now = Date.now();
            if (!streamIsFresh(now, next.at, now)) return;
            const first = !lastReceived;
            lastReceived = now;
            lastEvent = Math.max(lastEvent, next.at);
            failures = 0;
            everLive = true;
            dirty.set(next.bar.time, next.bar);
            if (!raf) raf = window.requestAnimationFrame(flush);
            if (first && current.bars.length) void load();
          } catch {
            /* Ignore malformed exchange messages. */
          }
        };
        ws.onerror = () => ws.close();
        ws.onclose = () => {
          if (socket !== ws || abort.signal.aborted) return;
          socket = null;
          retrySocket();
        };
      } catch {
        retrySocket();
      }
    };

    const watchdog = window.setInterval(() => {
      if (
        socket &&
        Date.now() - (lastReceived || connectedAt) >= STREAM_STALE_MS
      )
        socket.close();
      if (current.status === "live" && !live())
        patch({ status: "reconnecting", delayed: true });
    }, 1000);
    const resume = () => {
      if (document.visibilityState !== "visible") {
        window.clearTimeout(pollTimer);
        window.clearTimeout(reconnectTimer);
        lastReceived = 0;
        socket?.close();
        if (current.status === "live")
          patch({ status: "reconnecting", delayed: true });
        return;
      }
      if (
        pair &&
        (!socket ||
          Date.now() - (lastReceived || connectedAt) >= STREAM_STALE_MS)
      ) {
        if (socket) socket.close();
        else connect();
      }
      void load();
    };

    void load();
    connect();
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      abort.abort();
      window.clearTimeout(pollTimer);
      window.clearTimeout(reconnectTimer);
      window.clearInterval(watchdog);
      window.cancelAnimationFrame(raf);
      socket?.close();
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [key, symbol, frame, retry]);

  return {
    ...(view.key === key ? view : initial(key)),
    retry: () => setRetry((n) => n + 1),
  };
}
