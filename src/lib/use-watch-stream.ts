import { useEffect, useState } from "react";
import { streamIsFresh, STREAM_STALE_MS } from "./live-candles";
type Tick = { price: number; changePct: number; at: number;bid:number;ask:number;high:number;low:number;volume:number };
type Ticks = Record<string, Tick>;
export function useWatchStream(active: boolean) {
  const [ticks, set] = useState<Ticks>({});
  useEffect(() => {
    if (!active) {
      set({});
      return;
    }
    let stopped = false,
      attempt = 0,
      endpoint = 0,
      timer = 0,
      last = 0,
      ws: WebSocket | undefined;
    const hosts = ["data-stream.binance.vision", "stream.binance.com:443"];
    function retry() {
      if (stopped||document.hidden) return;
      set({});
      timer = window.setTimeout(
        connect,
        Math.min(30000, 1000 * 2 ** Math.min(5, attempt++)),
      );
    }
    function connect() {
      last = Date.now();
      try {
        ws = new WebSocket(
          "wss://" +
            hosts[endpoint++ % hosts.length] +
            "/stream?streams=btcusdt@ticker/ethusdt@ticker",
        );
        ws.onclose = retry;
        ws.onmessage = (e) => {
          if (stopped) return;
          try {
            const { data } = JSON.parse(e.data);
            const symbol =
              data.s === "BTCUSDT"
                ? "BTCUSD"
                : data.s === "ETHUSDT"
                  ? "ETHUSD"
                  : null;
            const price = Number(data.c),
              open = Number(data.o),
              at = Number(data.E);
            const now = Date.now();
            if (
              !symbol ||
              !Number.isFinite(price) ||
              price <= 0 ||
              !Number.isFinite(open) ||
              open <= 0 ||
              !streamIsFresh(now, at, now)
            )
              return;
            last = now;
            attempt = 0;
            set((old) =>
              old[symbol]?.at >= at
                ? old
                : {
                    ...old,
                    [symbol]: {
                      price,
                      changePct: 100 * (price / open - 1),
                      at,bid:Number(data.b),ask:Number(data.a),high:Number(data.h),low:Number(data.l),volume:Number(data.v),
                    },
                  },
            );
          } catch {
            /* Ignore incomplete frames. */
          }
        };
      } catch {
        retry();
      }
    }
    function resume(){
      if(document.hidden){set({});clearTimeout(timer);ws?.close();return}
      if(!ws||ws.readyState===WebSocket.CLOSED){clearTimeout(timer);connect()}
    }
    document.addEventListener("visibilitychange",resume)
    window.addEventListener("online",resume)
    if(!document.hidden)connect();
    const interval = setInterval(() => {
      const now = Date.now();
      if (now - last > STREAM_STALE_MS) ws?.close();
      set((old) =>
        Object.values(old).some((t) => now - t.at > STREAM_STALE_MS)
          ? Object.fromEntries(
              Object.entries(old).filter(
                ([, t]) => now - t.at <= STREAM_STALE_MS,
              ),
            )
          : old,
      );
    }, 1000);
    return () => {
      stopped = true;document.removeEventListener("visibilitychange",resume);window.removeEventListener("online",resume);
      clearTimeout(timer);
      clearInterval(interval);
      ws?.close();
    };
  }, [active]);
  return ticks;
}
