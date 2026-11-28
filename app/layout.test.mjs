import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../lib/store.js";
import { sync } from "../lib/sync.js";
import { memoryKv, memoryRepo } from "../lib/testing.js";
import { shape, statements } from "./book.js";
import { check } from "./check.js";
import { enter } from "./entry.js";
import { rows } from "./fixture.mjs";

const device = () => createStore(memoryKv(), { chunk: (row) => row.chunk });

// The book as the page reads it, from one device's store.
function read(store, settings) {
  const chart = store.rows("chart");
  const lines = chart.filter((row) => !row.kind).map((row) => [row.id, store.rows(statements(row.id))]).filter(([, found]) => found.length);
  return shape({ settings, chart, journal: store.rows("journal"), prices: store.rows("prices"), lines: Object.fromEntries(lines) });
}

async function fill(store, input) {
  for (const row of input.chart) await store.put("chart", { ...row, chunk: "all" });
  for (const row of input.journal) await store.put("journal", row);
  for (const row of input.prices) await store.put("prices", row);
  for (const [account, lines] of Object.entries(input.lines)) for (const line of lines) await store.put(statements(account), line);
}

test("a book is rows in chart, journal, and prices, and statement lines in a folder for each account", async () => {
  const [repo, phone, laptop] = [memoryRepo(), await device(), await device()];
  const input = rows();
  await fill(phone, input);
  await sync(phone, repo);
  await sync(laptop, repo);

  assert.deepEqual(repo.paths(), [
    "chart/all.json", "journal/2026-01.json", "journal/2026-03.json", "journal/2026-04.json", "prices/2026.json",
    "statements/amex/2026.json", "statements/chase/2026.json", "statements/hdfc/2026.json", "statements/pension/2026.json",
  ]);
  for (const store of [phone, laptop]) assert.deepEqual(check(read(store, input.settings)), { errors: [], findings: [], warnings: [] });
});

test("two devices each add a transaction in the same month, and both survive", async () => {
  const [repo, phone, laptop] = [memoryRepo(), await device(), await device()];
  const input = rows();
  await fill(phone, input);
  await sync(phone, repo);
  await sync(laptop, repo);

  const add = (store, id, payee) => {
    const { txn } = enter(read(store, input.settings), {
      id, date: "2026-04-10", payee,
      postings: [{ account: "hdfc", amount: "-100.00", unit: "" }, { account: "fees", amount: "", unit: "" }],
    });
    return store.put("journal", txn);
  };
  await add(phone, "from-phone", "Phone");
  await add(laptop, "from-laptop", "Laptop");
  for (const store of [phone, laptop, phone]) await sync(store, repo);

  for (const store of [phone, laptop]) {
    const book = read(store, input.settings);
    assert.deepEqual(book.journal.filter((txn) => txn.date === "2026-04-10").map((txn) => txn.id), ["from-laptop", "from-phone"]);
    assert.deepEqual(check(book).errors, []);
  }
});

test("a transaction stays in its month's file when its date is edited", async () => {
  const [repo, phone] = [memoryRepo(), await device()];
  const input = rows();
  await fill(phone, input);
  const book = read(phone, input.settings);
  const dinner = structuredClone(book.journal.find((txn) => txn.id === "dinner"));
  dinner.date = "2026-05-02";
  await phone.put("journal", enter(book, dinner).txn);
  await sync(phone, repo);
  assert.equal(JSON.parse(repo.text("journal/2026-04.json")).some((txn) => txn.id === "dinner" && txn.date === "2026-05-02"), true);
  assert.equal(repo.paths().includes("journal/2026-05.json"), false);
});
