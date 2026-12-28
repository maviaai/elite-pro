import { useEffect, useRef } from "react";
import type { Bar } from "@/lib/market";

type Props = {
  bars: Bar[];
  frame: string;
  style: "candle" | "line";
  sma: boolean;
  crosshair: boolean;
  drawing: boolean;
  theme: "light" | "dark";
};

export function PriceChart({ bars, frame, style, sma, crosshair, drawing, theme }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const draw = useRef(drawing);
  draw.current = drawing;

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let dead = false;
    let remove = () => {};
    void (async () => {
      const lc = await import("lightweight-charts");
      if (dead || !host.current) return;
      const dark = theme === "dark";
      const chart = lc.createChart(host.current, {
        autoSize: true,
        layout: {
          background: { type: lc.ColorType.Solid, color: dark ? "#0c0d10" : "#f6f4ef" },
          textColor: dark ? "#a39b8e" : "#6f6a62",
          fontFamily: "Inter, sans-serif",
        },
        grid: { vertLines: { color: dark ? "#1c1e24" : "#ebe6dc" }, horzLines: { color: dark ? "#1c1e24" : "#ebe6dc" } },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false, timeVisible: frame !== "1D" },
        crosshair: { mode: crosshair ? lc.CrosshairMode.Normal : lc.CrosshairMode.Hidden },
        handleScroll: { vertTouchDrag: false },
      });
      const up = dark ? "#3dd68c" : "#0f7a45";
      const down = dark ? "#f07167" : "#c24141";
      const series =
        style === "line"
          ? chart.addSeries(lc.LineSeries, { color: dark ? "#d4b483" : "#1a1814", lineWidth: 2 })
          : chart.addSeries(lc.CandlestickSeries, {
              upColor: up,
              downColor: down,
              borderVisible: false,
              wickUpColor: up,
              wickDownColor: down,
            });
      if (style === "line") {
        series.setData(bars.map((bar) => ({ time: bar.time as never, value: bar.close })));
      } else {
        series.setData(bars.map((bar) => ({ time: bar.time as never, open: bar.open, high: bar.high, low: bar.low, close: bar.close })));
      }
      if (sma && bars.length > 20) {
        const line = chart.addSeries(lc.LineSeries, { color: dark ? "#d4b483" : "#8a6a2f", lineWidth: 1 });
        const points = bars.map((bar, index) => {
          if (index < 19) return null;
          let sum = 0;
          for (let i = index - 19; i <= index; i++) sum += bars[i].close;
          return { time: bar.time as never, value: sum / 20 };
        }).filter((point): point is { time: never; value: number } => point !== null);
        line.setData(points);
      }
      chart.timeScale().fitContent();
      const click = (param: { point?: { x: number; y: number } }) => {
        if (!draw.current || !param.point || !("coordinateToPrice" in series)) return;
        const price = (series as { coordinateToPrice: (y: number) => number | null }).coordinateToPrice(param.point.y);
        if (price == null || !("createPriceLine" in series)) return;
        (series as { createPriceLine: (o: object) => void }).createPriceLine({
          price,
          color: dark ? "#d4b483" : "#8a6a2f",
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
        });
      };
      chart.subscribeClick(click);
      remove = () => {
        chart.unsubscribeClick(click);
        chart.remove();
      };
    })();
    return () => {
      dead = true;
      remove();
    };
  }, [bars, frame, style, sma, crosshair, theme]);

  return <div ref={host} className="h-[52vh] min-h-72 w-full" />;
}
