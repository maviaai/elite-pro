import { applyFrame } from "./live-candles.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  LiveCandles,
  bucketStart,
  mergeHistory,
  streamIsFresh,
} from "./live-candles.ts";

const START = Date.UTC(2026, 11, 29, 12);
const PAIR = "BTCUSDT";
function kline(
  t: number,
  lastId: number,
  o: number,
  high: number,
  low: number,
  c: number,
  v: number,
  final = false,
  interval = "1m",
) {
  return {
    stream: `btcusdt@kline_${interval}`,
    data: {
      e: "kline",
      E: t + 500,
      s: PAIR,
      k: {
        t,
        s: PAIR,
        i: interval,
        L: lastId,
        o: String(o),
        h: String(high),
        l: String(low),
        c: String(c),
        v: String(v),
        x: final,
      },
    },
  };
}
function trade(t: number, id: number, price: number, qty = 1) {
  return {
    e: "trade",
    E: t,
    T: t,
    s: PAIR,
    t: id,
    p: String(price),
    q: String(qty),
  };
}

test("real trades change OHLC within the active candle and preserve its open", () => {
  const engine = new LiveCandles(PAIR, "1m", 60);
  assert.equal(engine.ingest(trade(START + 1, 100, 9)), null);
  engine.ingest(kline(START, 100, 10, 11, 9, 10, 7));
  assert.deepEqual(engine.ingest(trade(START + 1000, 101, 12, 2))?.bar, {
    time: START / 1000,
    open: 10,
    high: 12,
    low: 9,
    close: 12,
    volume: 9,
  });
  assert.deepEqual(engine.ingest(trade(START + 1200, 102, 8, 3))?.bar, {
    time: START / 1000,
    open: 10,
    high: 12,
    low: 8,
    close: 8,
    volume: 12,
  });
  assert.equal(engine.ingest(trade(START + 1200, 102, 8, 3)), null);
});

test("slower exchange snapshot never rolls back a more recent trade or double counts volume", () => {
  const engine = new LiveCandles(PAIR, "1m", 60);
  engine.ingest(kline(START, 100, 10, 11, 9, 10, 7));
  engine.ingest(trade(START + 1000, 101, 12, 2));
  engine.ingest(trade(START + 1100, 102, 8, 3));
  assert.deepEqual(engine.ingest(kline(START, 101, 10, 12, 9, 12, 9))?.bar, {
    time: START / 1000,
    open: 10,
    high: 12,
    low: 8,
    close: 8,
    volume: 12,
  });
  assert.equal(engine.ingest(kline(START, 100, 10, 11, 9, 10, 7)), null);
  assert.equal(
    engine.ingest(kline(START, 102, 10, 12, 8, 8, 12))?.bar.volume,
    12,
  );
});

test("new second opens only from a real trade; close correction doesn't overwrite the next candle", () => {
  const engine = new LiveCandles(PAIR, "1s", 1);
  engine.ingest(kline(START, 100, 10, 11, 9, 10, 7, false, "1s"));
  const next = engine.ingest(trade(START + 1000, 101, 13, 2))!.bar;
  assert.deepEqual(next, {
    time: START / 1000 + 1,
    open: 13,
    high: 13,
    low: 13,
    close: 13,
    volume: 2,
  });
  const closed = engine.ingest(
    kline(START, 100, 10, 11, 9, 10, 7, true, "1s"),
  )!.bar;
  assert.deepEqual(
    mergeHistory([next], [closed]).map((bar) => bar.close),
    [10, 13],
  );
  assert.equal(engine.ingest(trade(START + 900, 99, 20)), null);
  const later = engine.ingest(trade(START + 4000, 102, 15))!.bar;
  assert.equal(later.time, START / 1000 + 4); // no artificial intervening bars
});

test("weekly and monthly trade buckets match exchange UTC candle boundaries", () => {
  assert.equal(bucketStart(START, "1w", 604800), Date.UTC(2026, 11, 28) / 1000);
  assert.equal(bucketStart(START, "1M", 2592000), Date.UTC(2026, 11, 1) / 1000);
  assert.equal(bucketStart(START + 59999, "1m", 60), START / 1000);
});

test("malformed and wrong-symbol messages are ignored", () => {
  const engine = new LiveCandles(PAIR, "1m", 60);
  assert.equal(engine.ingest(null), null);
  for (const event of [
    { ...trade(START, 5, 10), s: "ETHUSDT" },
    { ...trade(START, 5, 10), p: "NaN" },
    kline(START, 1, 10, 9, 11, 10, 1),
    kline(START, 1, 10, 11, 9, 10, 1, false, "1s"),
  ])
    assert.equal(engine.ingest(event), null);
});

test("history merge deduplicates and bounds, and protects the most recent live candle", () => {
  const bar = {
    time: START / 1000,
    open: 10,
    high: 11,
    low: 9,
    close: 10,
    volume: 7,
  };
  const newBar = { ...bar, close: 11 };
  assert.deepEqual(
    mergeHistory([bar, { ...bar, time: bar.time - 60 }], [newBar], 1),
    [newBar],
  );
  assert.equal(mergeHistory([{ ...bar, time: NaN }]).length, 0);
});

test("stream freshness rejects stalled and stale exchange events", () => {
  assert.equal(streamIsFresh(START, START, START + 1000), true);
  assert.equal(streamIsFresh(START, START, START + 12_000), false);
  assert.equal(streamIsFresh(START, START - 15_000, START), false);
  assert.equal(streamIsFresh(START, START + 60_000, START), false);
});

test("frame fast path matches history reconciliation without mutating the input", () => {
  const bars = Array.from({length:1500}, (_,i)=>({time:i+1,open:10,close:10,high:11,low:9,volume:2}));
  for (const time of [1499,1500,1501]) {
    const update = {...bars[0],time,close:11};
    assert.deepEqual(applyFrame(bars,[update]),mergeHistory(bars,[update]));
  }
  assert.equal(bars[1499].close,10);
  assert.equal(bars.length,1500);
});
