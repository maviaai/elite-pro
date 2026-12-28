import assert from "node:assert/strict";
import test from "node:test";
import { aggregateBars, candleCloseMs, ema, rsi, sma } from "./chart-math.ts";

test("sma and ema use the close series", () => {
  const values = [1, 2, 3, 4, 5];
  assert.deepEqual(sma(values, 3), [null, null, 2, 3, 4]);
  const line = ema(values, 3);
  assert.equal(line[2], 2);
  assert.ok((line[4] ?? 0) > 3);
});

test("rsi rises when closes rise", () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8];
  const score = rsi(values, 3);
  assert.equal(score[3], 100);
});

test("aggregateBars groups real prints without inventing prices", () => {
  const bars = [
    { time: 0, open: 10, high: 12, low: 9, close: 11, volume: 1 },
    { time: 60, open: 11, high: 14, low: 10, close: 13, volume: 2 },
    { time: 180, open: 13, high: 15, low: 12, close: 14, volume: 4 },
  ];
  const grouped = aggregateBars(bars, 180);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].open, 10);
  assert.equal(grouped[0].high, 14);
  assert.equal(grouped[0].low, 9);
  assert.equal(grouped[0].close, 13);
  assert.equal(grouped[0].volume, 3);
  assert.equal(grouped[1].time, 180);
});

test("partial prints fold into the open candle", () => {
  const bars = [
    { time: 300, open: 10, high: 12, low: 9, close: 11, volume: 1 },
    { time: 390, open: 11, high: 11.5, low: 11, close: 11.4, volume: 0 },
  ];
  const grouped = aggregateBars(bars, 300);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].time, 300);
  assert.equal(grouped[0].close, 11.4);
  assert.equal(grouped[0].high, 12);
});

test("candle countdown uses the bar open", () => {
  assert.equal(candleCloseMs(120, "1m", 60), 180_000);
  assert.equal(candleCloseMs(Date.UTC(2026, 0, 1) / 1000, "1M", 2_592_000), Date.UTC(2026, 1, 1));
});
