import test from "node:test";
import assert from "node:assert/strict";
import { find, periods } from "./find.js";
import { book } from "./fixture.mjs";

const ids = (found) => found.map((txn) => txn.id);

test("the periods are the months that have transactions, latest first", () => {
  assert.deepEqual(periods(book()), ["2026-04", "2026-03", "2026-01"]);
  assert.deepEqual(periods(book((rows) => (rows.journal = []))), []);
});

test("a period is one month, newest first, or all time", () => {
  const b = book();
  assert.deepEqual(ids(find(b, { period: "2026-04" })), ["dinner", "wise"]);
  assert.deepEqual(ids(find(b, { period: "2026-03" })), ["pay"]);
  assert.deepEqual(ids(find(b)).slice(0, 3), ["dinner", "wise", "pay"]);
  assert.equal(find(b).length, b.journal.length);
});

test("every word must appear in the payee, an account, an amount, or the date", () => {
  const b = book();
  assert.deepEqual(ids(find(b, { query: "saffron" })), ["dinner"]);
  assert.deepEqual(ids(find(b, { query: "SAFFRON riya" })), ["dinner"]);
  assert.deepEqual(ids(find(b, { query: "saffron wise" })), []);
  assert.deepEqual(ids(find(b, { query: "1010.00" })), ["wise"]);
  assert.deepEqual(ids(find(b, { query: "pension" })), ["open-pension"]);
  assert.deepEqual(ids(find(b, { query: "2026-03" })), ["pay"]);
  assert.deepEqual(ids(find(b, { query: "  " })), ids(find(b)));
});

test("a period, words, and an account narrow together", () => {
  const b = book();
  assert.deepEqual(ids(find(b, { period: "2026-04", query: "usd" })), ["dinner", "wise"]);
  assert.deepEqual(ids(find(b, { period: "2026-03", query: "saffron" })), []);
});

test("an account filter takes the account, or a group and everything under it", () => {
  const b = book();
  assert.deepEqual(ids(find(b, { account: "riya" })), ["dinner"]);
  assert.deepEqual(ids(find(b, { account: "food" })), ["dinner"]);
  assert.deepEqual(ids(find(b, { account: "fees" })), ["wise", "pay"]);
  assert.deepEqual(ids(find(b, { account: "equity" })), ["open-pension", "open-hdfc", "open-chase"]);
});
