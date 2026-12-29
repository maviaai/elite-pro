export type Ticket = {
  symbol: string;
  kind: "market" | "limit" | "stop";
  units: number;
  trigger: number;
  loss: number;
  take: number;
};
export type Order = Ticket & {
  id: string;
  created: number;
  status: "waiting" | "open" | "closed" | "canceled";
  entry?: number;
  exit?: number;
  reason?: string;
  closed?: number;
};
export type Book = { cash: number; orders: Order[] };
export type Marks = Record<string, number>;
export const startCash = 100000;
export function submit(book: Book, t: Ticket, marks: Marks, now: number) {
  const price = marks[t.symbol];
  if (
    !price ||
    !["market", "limit", "stop"].includes(t.kind) ||
    ![t.trigger, t.units, t.loss, t.take].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) ||
    t.units < 0.000001
  )
    throw Error("Check quantity, price and feed.");
  const at = t.kind === "market" ? price : t.trigger;
  if (
    !at ||
    t.loss >= at ||
    (t.take && t.take <= at) ||
    at * t.units > book.cash
  )
    throw Error("Check funds and exit levels.");
  if (book.orders.length >= 500) throw Error("Simulation limit reached.");
  book.orders.unshift({
    ...t,
    id: crypto.randomUUID(),
    created: now,
    status: "waiting",
  });
}
export function settle(book: Book, marks: Marks, now: number, close?: string) {
  for (const o of [...book.orders].reverse()) {
    const px = marks[o.symbol];
    if (o.status === "waiting") {
      if (close === o.id) {
        o.status = "canceled";
        continue;
      }
      if (
        !px ||
        (o.kind === "limit" && px > o.trigger) ||
        (o.kind === "stop" && px < o.trigger)
      )
        continue;
      if (
        book.cash < px * o.units ||
        px <= o.loss ||
        (o.take && px >= o.take)
      ) {
        o.status = "canceled";
        o.reason = "Funds or exit levels";
        continue;
      }
      book.cash -= px * o.units;
      o.entry = px;
      o.status = "open";
      continue;
    }
    if (o.status !== "open") continue;
    if (!px) {
      if (close === o.id) throw Error("No recent quote");
      continue;
    }
    const reason =
      close === o.id
        ? "Manual"
        : px <= o.loss
          ? "Stop loss"
          : o.take && px >= o.take
            ? "Take profit"
            : "";
    if (reason) {
      o.status = "closed";
      o.reason = reason;
      o.closed = now;
      o.exit = px;
      book.cash += px * o.units;
    }
  }
}
