import test from "node:test";
import assert from "node:assert/strict";
import { figure, label, review, shape, show, statements, weigh, within } from "./book.js";
import { book } from "./fixture.mjs";

const paid = (postings) => ({ id: "t", date: "2026-04-10", postings });
const post = (account, amount, unit, extra = {}) => ({ id: account, account, amount, unit, ...extra });

test("a transaction balances when each commodity sums to exactly zero", () => {
  const b = book();
  assert.deepEqual(review(b, paid([post("hdfc", "-5.00", "INR"), post("fees", "5.00", "INR")])).errors, []);
  assert.deepEqual(review(b, paid([post("hdfc", "-5.00", "INR"), post("fees", "4.99", "INR")])).errors, ["Off by -₹0.01."]);
});

test("a stray paisa is an error, not a tolerance", () => {
  const sums = weigh(book(), [post("hdfc", "0.01", "INR"), post("fees", "-0.01", "INR"), post("chase", "1.00", "USD")]);
  assert.deepEqual([...sums], [["INR", 0n], ["USD", 100n]]);
});

test("a posting weighs its cost when it has one, so a conversion balances in the currency it left", () => {
  const b = book();
  const wise = b.journal.find((txn) => txn.id === "wise");
  assert.deepEqual(review(b, wise), { errors: [], warnings: [] });
  assert.deepEqual([...weigh(b, wise.postings)], [["USD", 0n]]);
});

test("a security bought at cost balances against the money that paid for it", () => {
  const b = book();
  assert.deepEqual(review(b, b.journal.find((txn) => txn.id === "fund")).errors, []);
});

test("precision, commodity, and posting count are checked", () => {
  const b = book();
  assert.match(review(b, paid([post("hdfc", "-5.001", "INR"), post("fees", "5.001", "INR")])).errors[0], /at most 2 decimals/);
  assert.match(review(b, paid([post("hdfc", "-5", "EUR"), post("fees", "5", "EUR")])).errors[0], /unknown commodity: EUR/);
  assert.deepEqual(review(b, paid([post("hdfc", "0.00", "INR")])).errors, ["A transaction needs two postings."]);
  assert.match(review(b, { id: "t", date: "2026-04-10" }).errors[0], /two postings/);
});

test("an account holds only its own commodity, and is not used after it closes", () => {
  const b = book((rows) => (rows.chart.find((row) => row.id === "dining").closed = "2026-03-01"));
  assert.match(review(b, paid([post("hdfc", "-5.00", "USD"), post("fees", "5.00", "USD")])).errors[0], /hdfc holds INR only/);
  assert.match(review(b, paid([post("amex", "-5.00", "USD"), post("dining", "5.00", "USD")])).errors[0], /closed on 2026-03-01/);
});

test("an account the chart lacks is a warning, since its file may be in flight", () => {
  const { errors, warnings } = review(book(), paid([post("hdfc", "-5.00", "INR"), post("elsewhere", "5.00", "INR")]));
  assert.deepEqual([errors, warnings], [[], ["Account elsewhere is not in the chart."]]);
});

test("a class comes from the nearest ancestor that has one", () => {
  const b = book();
  assert.equal(b.accounts.get("dining").class, "expense");
  assert.equal(b.accounts.get("hdfc").class, "asset");
  assert.deepEqual([b.groups.has("food"), b.groups.has("dining")], [true, false]);
  const loop = book((rows) => rows.chart.push({ id: "x", parent: "y", name: "x", date: "2026-01-01", chunk: "all" }, { id: "y", parent: "x", name: "y", date: "2026-01-01", chunk: "all" }));
  assert.equal(loop.accounts.get("x").class, null);
});

test("an account is named under its parents, without the root", () => {
  const b = shape({ chart: [
    { id: "assets", name: "Assets", class: "asset" },
    { id: "bank", name: "Bank accounts", parent: "assets" },
    { id: "hdfc", name: "HDFC savings", parent: "bank" },
  ] });
  assert.equal(label(b, "hdfc"), "Bank accounts · HDFC savings");
  assert.equal(label(b, "assets"), "Assets");
  assert.equal(label(b, "nowhere"), "nowhere");
});

test("amounts read in the owner's grouping, with a sign for currencies and the unit for securities", () => {
  const b = book();
  assert.equal(show(b, 10012345n, "INR"), "₹1,00,123.45");
  assert.equal(show(b, -6000n, "USD"), "-$60.00");
  assert.equal(show(b, 200000n, "FUND"), "200.000 FUND");
  assert.equal(figure(b, "12.5", "USD"), "$12.50");
  assert.equal(figure(b, "1.234", "USD"), "1.234 USD");
});

test("postings that cannot be read are left out of the flat list", () => {
  const b = book((rows) => rows.journal.push({ id: "z", date: "2026-05-01", chunk: "2026-05", postings: [{ id: "a", account: "hdfc", amount: "x", unit: "INR" }] }));
  assert.equal(b.postings.some((posting) => posting.txn.id === "z"), false);
});

test("an account is within itself and its ancestors, and a loop does not hang", () => {
  const b = book();
  assert.deepEqual([within(b, "dining", "dining"), within(b, "dining", "food"), within(b, "dining", "expenses"), within(b, "dining", "assets")], [true, true, true, false]);
  assert.equal(within(b, "nowhere", "food"), false);
  const loop = book((rows) => rows.chart.push({ id: "x", parent: "y", name: "x", date: "2026-01-01", chunk: "all" }, { id: "y", parent: "x", name: "y", date: "2026-01-01", chunk: "all" }));
  assert.equal(within(loop, "x", "assets"), false);
});

test("an account's statement lines have a folder of their own", () => {
  assert.equal(statements("hdfc"), "statements/hdfc");
});
