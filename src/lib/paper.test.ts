import { test } from "node:test";
import assert from "node:assert/strict";
import { submit, settle, type Book } from "./paper.ts";
const ticket = {
  symbol: "TSLA",
  units: 2,
  trigger: 95,
  loss: 90,
  take: 110,
  kind: "limit" as const,
};
test("limit waits through missing prints, fills and exits at observed price", () => {
  const b: Book = { cash: 200, orders: [] };
  submit(b, ticket, { TSLA: 100 }, 0);
  settle(b, {}, 1);
  settle(b, { TSLA: 100 }, 2);
  assert.equal(b.cash, 200);
  settle(b, { TSLA: 94 }, 3);
  assert.equal(b.cash, 12);
  settle(b, { TSLA: 111 }, 4);
  settle(b, { TSLA: 112 }, 5);
  assert.equal(b.cash, 234);
});
test("stop entry, protective exit and invalid inputs", () => {
  const b: Book = { cash: 300, orders: [] };
  assert.throws(() => submit(b, ticket, {}, 0));
  assert.throws(() => submit(b, { ...ticket, units: -1 }, { TSLA: 100 }, 0));
  submit(b, { ...ticket, kind: "stop", trigger: 105 }, { TSLA: 100 }, 1);
  settle(b, { TSLA: 100 }, 2);
  assert.equal(b.cash, 300);
  settle(b, { TSLA: 106 }, 3);
  settle(b, { TSLA: 89 }, 4);
  assert.equal(b.cash, 266);
});
