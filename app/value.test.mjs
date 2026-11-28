import test from "node:test";
import assert from "node:assert/strict";
import { balances, month, months, netWorth, rate, register, worth } from "./value.js";
import { book } from "./fixture.mjs";

const byId = (rows) => Object.fromEntries(rows.map((row) => [row.id, row]));
const commodity = (id) => ({ id, date: "2026-01-01", chunk: "all", kind: "currency", name: id, decimals: 2 });
const quote = (id, date, commodity, price, unit) => ({ id, date, chunk: "2026", commodity, price, unit });

test("balances count what was posted by the day, on the posting's own date", () => {
  const b = book();
  assert.equal(balances(b, "2026-04-03").get("hdfc").get("INR"), 40000_00n);
  assert.equal(balances(b, "2026-04-04").get("hdfc").get("INR"), 124120_00n);
  assert.equal(balances(b, "2026-04-10").get("chase").get("USD"), 4990_00n);
});

test("the latest quote on or before the day wins, and nothing is guessed before the first", () => {
  const b = book();
  assert.deepEqual(rate(b, "USD", "2026-03-01"), [8500n, 100n]);
  assert.deepEqual(rate(b, "USD", "2026-04-04"), [8412n, 100n]);
  assert.equal(rate(b, "USD", "2025-12-31"), null);
  assert.deepEqual(rate(b, "INR", "2020-01-01"), [1n, 1n]);
});

test("a conversion is exact, and halves round away from zero", () => {
  const b = book();
  assert.equal(worth(b, 100_00n, "USD", "2026-04-04"), 8412_00n);
  assert.equal(worth(b, 1n, "USD", "2026-04-04"), 84n);
  assert.equal(worth(b, -1n, "USD", "2026-04-04"), -84n);
  assert.equal(worth(b, 5n, "USD", "2026-04-03"), 425n);
  assert.equal(worth(b, 200_000n, "FUND", "2026-03-31"), 10480_00n);
  assert.equal(worth(b, 1n, "FUND", "2026-01-01"), null);
});

test("a commodity quoted in a foreign currency takes one more step to the base, and no more", () => {
  const once = book((rows) => rows.prices.push(quote("p9", "2026-04-05", "FUND", "2.00", "USD")));
  assert.deepEqual(rate(once, "FUND", "2026-04-05"), [1682400n, 10000n]);
  const twice = book((rows) => {
    rows.chart.push(commodity("EUR"));
    rows.prices.push(quote("p8", "2026-04-05", "EUR", "1.10", "USD"), quote("p9", "2026-04-05", "FUND", "2.00", "EUR"));
  });
  assert.equal(rate(twice, "FUND", "2026-04-05"), null);
});

test("net worth is assets less liabilities, each at the day's price, with the pension at its letter", () => {
  const now = netWorth(book(), "2026-04-30");
  const rows = byId(now.rows);
  assert.equal(rows.hdfc.base, 124120_00n);
  assert.equal(rows.chase.base, 4990_00n * 8412n / 100n);
  assert.equal(rows.chase.base, 419758_80n);
  assert.equal(rows.folio.base, 10480_00n);
  assert.equal(rows.pension.base, 412000_00n);
  assert.equal(rows.riya.base, 3364_80n);
  assert.equal(rows.amex.base, -8412_00n);
  assert.equal(now.owed, 8412_00n);
  assert.equal(now.assets, 124120_00n + 419758_80n + 10480_00n + 412000_00n + 3364_80n);
  assert.equal(now.total, now.assets - now.owed);
  assert.deepEqual(now.unpriced, []);
});

test("a stated account moves with what is posted after its letter", () => {
  const b = book((rows) => rows.journal.push({ id: "top-up", date: "2026-04-15", chunk: "2026-04", postings: [
    { id: "a", account: "pension", amount: "1000.00", unit: "INR" }, { id: "b", account: "hdfc", amount: "-1000.00", unit: "INR" }] }));
  assert.equal(byId(netWorth(b, "2026-04-30").rows).pension.base, 413000_00n);
  assert.equal(byId(netWorth(b, "2026-04-10").rows).pension.base, 412000_00n);
  assert.equal(byId(netWorth(b, "2026-02-01").rows).pension.base, 380000_00n);
});

test("a holding with no price is listed, never guessed", () => {
  const b = book((rows) => (rows.prices = rows.prices.filter((each) => each.commodity !== "FUND")));
  const now = netWorth(b, "2026-04-30");
  assert.deepEqual(now.unpriced, ["FUND"]);
  assert.equal(byId(now.rows).folio.base, 0n);
  assert.deepEqual(byId(now.rows).folio.unpriced, ["FUND"]);
});

test("the day a price starts is the day it counts", () => {
  const before = netWorth(book(), "2026-03-30");
  assert.equal(byId(before.rows).chase.base, 2000_00n * 85n);
  assert.deepEqual(before.unpriced, ["FUND"]);
  assert.deepEqual(netWorth(book(), "2026-03-31").unpriced, []);
});

test("a month's income and spending are converted on each posting's own day", () => {
  const b = book();
  assert.deepEqual(months(b), ["2026-04", "2026-03"]);
  const april = month(b, "2026-04");
  assert.equal(april.income, 0n);
  assert.equal(april.expenses, 60_00n * 85n + 10_00n * 85n);
  assert.deepEqual(april.rows.map((row) => row.id).sort(), ["dining", "fees"]);
  const march = month(b, "2026-03");
  assert.deepEqual([march.income, march.expenses, march.net], [5000_00n * 85n, 1000_00n * 85n, 4000_00n * 85n]);
});

test("a register lists an account's postings by the day they hit it, with the balance after each", () => {
  const rows = register(book(), "hdfc");
  assert.deepEqual(rows.map((row) => [row.posting.when, row.balance]), [["2026-01-01", 50000_00n], ["2026-01-10", 40000_00n], ["2026-04-04", 124120_00n]]);
  assert.deepEqual(register(book(), "nowhere"), []);
});

test("a register keeps a balance for each commodity", () => {
  const rows = register(book((input) => input.journal.push({ id: "z", date: "2026-05-01", chunk: "2026-05", postings: [
    { id: "a", account: "riya", amount: "10.00", unit: "INR" }, { id: "b", account: "fees", amount: "-10.00", unit: "INR" }] })), "riya");
  assert.deepEqual(rows.map((row) => [row.posting.unit, row.balance]), [["USD", 40_00n], ["INR", 10_00n]]);
});
