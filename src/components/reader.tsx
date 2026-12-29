import { useState } from "react";
import { getCandles } from "@/lib/market";
import { rsi, sma } from "@/lib/chart-math";
import { UNIVERSE } from "@/lib/universe";
import { fieldClass } from "./bits";

export function Reader() {
  const [symbol, choose] = useState("BTCUSD"),
    [result, set] = useState<string[]>([]),
    [busy, wait] = useState(false);
  async function read() {
    wait(true);
    set([]);
    try {
      const pack = await getCandles({ data: { symbol, frame: "1D" } });
      const bars = pack.bars.slice(-150);
      if (
        bars.length < 45 ||
        bars.some((b) => !Number.isFinite(b.close) || b.close <= 0)
      )
        throw Error();
      const values = bars.map((b) => b.close),
        strength = rsi(values, 14),
        avg = sma(values, 20);
      const points = bars
        .map((bar, i) => ({
          time: bar.time,
          price: bar.close,
          rsi: strength[i],
          avg: avg[i],
        }))
        .flatMap((p) =>
          p.rsi == null || p.avg == null
            ? []
            : [
                {
                  ...p,
                  rsi: p.rsi,
                  avg: p.avg,
                  gap: 100 * (p.price / p.avg - 1),
                },
              ],
        );
      const last = points.pop();
      if (!last || points.length < 10) throw Error();
      // Match momentum and distance to the moving average, excluding the last week.
      const distance = (p: typeof last) =>
        Math.hypot((p.rsi - last.rsi) / 10, (p.gap - last.gap) / 2);
      const match = points
        .slice(0, -7)
        .sort((a, b) => distance(a) - distance(b))[0];
      const date = (s: number) => new Date(1000 * s).toISOString().slice(0, 10);
      set([
        symbol +
          " · " +
          pack.note +
          " · " +
          date(last.time) +
          " UTC · latest daily bar may be incomplete",
        "The last price was " +
          last.price.toFixed(4) +
          ", " +
          Math.abs(last.gap).toFixed(2) +
          "% " +
          (last.gap >= 0 ? "above" : "below") +
          " its 20-day average of " +
          last.avg.toFixed(4) +
          ". This measures distance from the recent trend.",
        "RSI (14) was " +
          last.rsi.toFixed(1) +
          ". " +
          (last.rsi >= 70
            ? "Recent gains dominated."
            : last.rsi <= 30
              ? "Recent losses dominated."
              : "Momentum was between the conventional 30 and 70 thresholds.") +
          " RSI alone cannot predict a reversal.",
        "Closest historical match in this sample · " +
          date(match.time) +
          " UTC. RSI " +
          match.rsi.toFixed(1) +
          ", distance from average " +
          match.gap.toFixed(2) +
          "%. This compares indicators only, without forecasting returns.",
      ]);
    } catch {
      set(["Insufficient market history. Try another symbol or retry later."]);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="my-4 rounded-3xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-semibold">
        Chart assistant · Daily trend
      </summary>
      <div className="mt-4 space-y-3 text-sm leading-6">
        <select
          className={fieldClass}
          aria-label="Explain symbol"
          disabled={busy}
          value={symbol}
          onChange={(e) => {
            choose(e.target.value);
            set([]);
          }}
        >
          {UNIVERSE.map((i) => (
            <option key={i.symbol} value={i.symbol}>
              {i.name}
            </option>
          ))}
        </select>
        <button className="primary-action" disabled={busy} onClick={read}>
          {busy ? "Reading daily bars…" : "Explain price and momentum"}
        </button>
        <div aria-live="polite" className="space-y-2">
          {result.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <p className="text-xs text-muted">
          Uses delayed or public data and nearest-neighbor matching. For
          education only. Trading can lose money.
        </p>
      </div>
    </details>
  );
}
