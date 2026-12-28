import { useEffect, useRef } from "react";
import type { Bar } from "@/lib/market";

type Props = {
  bars: Bar[];
  frame: string;
  style: "candle" | "line";
  sma: boolean;
  crosshair: boolean;
  drawing: boolean;
};

export function PriceChart({ bars, frame, style, sma, crosshair, drawing }: Props) {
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
      const chart = lc.createChart(host.current, {
        autoSize: true,
        layout: {
          background: { type: lc.ColorType.Solid, color: "#ffffff" },
          textColor: "#8b909a",
          fontFamily: "Inter, sans-serif",
        },
        grid: { vertLines: { visible: false }, horzLines: { color: "#f3f4f6" } },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false, timeVisible: frame !== "1D" },
        crosshair: { mode: crosshair ? lc.CrosshairMode.Normal : lc.CrosshairMode.Hidden },
        handleScroll: { vertTouchDrag: false },
      });
      const series =
        style === "line"
          ? chart.addSeries(lc.LineSeries, { color: "#111111", lineWidth: 2 })
          : chart.addSeries(lc.CandlestickSeries, {
              upColor: "#111111",
              downColor: "#3b82f6",
              borderVisible: false,
              wickUpColor: "#111111",
              wickDownColor: "#3b82f6",
            });
      if (style === "line") {
        series.setData(bars.map((bar) => ({ time: bar.time as never, value: bar.close })));
      } else {
        series.setData(bars.map((bar) => ({ time: bar.time as never, open: bar.open, high: bar.high, low: bar.low, close: bar.close })));
      }
      if (sma && bars.length > 20) {
        const line = chart.addSeries(lc.LineSeries, { color: "#6d4aff", lineWidth: 1 });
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
          color: "#6d4aff",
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
  }, [bars, frame, style, sma, crosshair]);

  return <div ref={host} className="h-[52vh] min-h-72 w-full" />;
}
