import test from "node:test";
import assert from "node:assert/strict";
import { check } from "./check.js";
import { book } from "./fixture.mjs";

const messages = (report, kind) => report[kind].map((each) => each.message);
const posting = (id, account, amount, unit, extra = {}) => ({ id, account, amount, unit, ...extra });
const txn = (id, date, postings, extra = {}) => ({ id, date, chunk: date.slice(0, 7), postings, ...extra });
const add = (...rows) => (input) => (input.journal.push(...rows), input.journal.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1)));

test("a clean book reports nothing", () => {
  assert.deepEqual(check(book()), { errors: [], findings: [], warnings: [] });
});

test("an unbalanced transaction is an error", () => {
  const report = check(book(add(txn("bad", "2026-05-01", [posting("a", "hdfc", "-5.00", "INR"), posting("b", "fees", "4.00", "INR")], { payee: "Shop" }))));
  assert.deepEqual(messages(report, "errors"), ["2026-05-01 Shop: Off by -₹1.00."]);
});

test("a line that disagrees with its posting is an error, and one line may be used once", () => {
  const wrong = check(book((rows) => (rows.journal.find((each) => each.id === "fund").postings[1].amount = "-9000.00")));
  assert.ok(messages(wrong, "errors").some((message) => /disagrees with its statement line/.test(message)));
  const twice = check(book(add(txn("again", "2026-04-20", [posting("a", "hdfc", "-10000.00", "INR", { line: "h1" }), posting("b", "fees", "10000.00", "INR")]))));
  assert.ok(messages(twice, "errors").some((message) => /used by 2 postings/.test(message)));
});

test("a line not seen yet is a warning", () => {
  const report = check(book((rows) => (rows.lines.hdfc = rows.lines.hdfc.filter((line) => line.id !== "h1"))));
  assert.deepEqual(messages(report, "warnings"), ["2026-01-10: line h1 is not on hdfc yet."]);
});

test("a posting on a statement account with no line is a finding, but an opening is not", () => {
  const report = check(book(add(txn("back", "2026-04-20", [posting("a", "chase", "40.00", "USD"), posting("b", "riya", "-40.00", "USD")]))));
  assert.deepEqual(messages(report, "findings"), ["2026-04-20: $40.00 has no statement line."]);
  assert.equal(report.findings[0].account, "chase");
});

test("a line no posting uses is a finding", () => {
  const report = check(book((rows) => rows.lines.chase.push({ id: "c9", date: "2026-04-09", chunk: "2026", amount: "-12.00", unit: "USD", description: "COFFEE" })));
  assert.deepEqual(messages(report, "findings"), ["2026-04-09 COFFEE -$12.00 matches no posting."]);
});

test("a balance the journal does not reach is a finding, and a stated account is exempt", () => {
  const report = check(book((rows) => (rows.lines.hdfc[1].balance = "124100.00")));
  assert.deepEqual(messages(report, "findings"), ["2026-04-04: the statement shows ₹1,24,100.00, the journal ₹1,24,120.00."]);
  assert.deepEqual(check(book((rows) => rows.lines.pension.push({ id: "n2", date: "2026-04-30", chunk: "2026", balance: "1.00", unit: "INR" }))).findings, []);
});

test("several balances on one day are right if any one is", () => {
  const extra = (id, balance) => ({ id, date: "2026-04-04", chunk: "2026", balance, unit: "INR" });
  assert.deepEqual(check(book((rows) => rows.lines.hdfc.push(extra("h3", "40000.00")))).findings, []);
  const neither = check(book((rows) => {
    rows.lines.hdfc[1].balance = "1.00";
    rows.lines.hdfc.push(extra("h3", "2.00"));
  }));
  assert.equal(neither.findings.length, 1);
});

test("a posting awaiting a category is a finding", () => {
  const report = check(book(add(txn("mystery", "2026-04-22", [posting("a", "unsorted", "9.00", "INR"), posting("b", "opening", "-9.00", "INR")]))));
  assert.deepEqual(messages(report, "findings"), ["2026-04-22: ₹9.00 awaits a category."]);
});

test("a book with no base, an unreadable price, or a commodity without decimals says so", () => {
  assert.ok(messages(check(book((rows) => delete rows.settings.base)), "errors").includes("The book has no base currency."));
  assert.deepEqual(messages(check(book((rows) => rows.prices.push({ id: "bad", date: "2026-05-01", chunk: "2026", commodity: "USD", price: "x", unit: "INR" }))), "errors"), ["Price bad cannot be read: USD x INR."]);
  assert.deepEqual(messages(check(book((rows) => delete rows.chart.find((row) => row.id === "FUND").decimals)), "errors").slice(0, 1), ["FUND has no decimals."]);
});

test("an account id must be able to name its statement folder", () => {
  const report = check(book((rows) => rows.chart.push({ id: "Bad_Id", name: "Bad", parent: "assets", date: "2026-01-01", chunk: "all" })));
  assert.deepEqual(messages(report, "errors"), ["Account Bad_Id cannot name a folder: use lower case words joined by hyphens."]);
});
