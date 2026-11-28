import test from "node:test";
import assert from "node:assert/strict";
import { enter } from "./entry.js";
import { book } from "./fixture.mjs";

const draft = (postings, extra = {}) => ({ id: "t", date: "2026-05-02", payee: "", postings, ...extra });
const row = (account, amount, unit = "") => ({ account, amount, unit });

test("a balanced draft becomes a transaction in its month's file", () => {
  const { txn, problems } = enter(book(), draft([row("hdfc", "-250.00"), row("food", "250.00")], { payee: "  Market " }));
  assert.deepEqual(problems, []);
  assert.deepEqual(txn, {
    id: "t", date: "2026-05-02", chunk: "2026-05", payee: "Market",
    postings: [{ account: "hdfc", amount: "-250.00", unit: "INR", id: "p1" }, { account: "food", amount: "250.00", unit: "INR", id: "p2" }],
  });
});

test("one blank amount is filled so the rest balances, in the commodity that is off", () => {
  const { txn } = enter(book(), draft([row("amex", "-100.00"), row("dining", "60.00"), row("riya", "")]));
  assert.equal(txn.postings[2].amount, "40.00");
  assert.equal(txn.postings[2].unit, "USD");
});

test("a draft that does not balance says by how much, and gives no transaction", () => {
  const answer = enter(book(), draft([row("hdfc", "-250.00"), row("food", "200.00", "INR")]));
  assert.deepEqual(answer, { problems: ["Off by -₹50.00."] });
});

test("two blanks, or a blank with nothing to balance, cannot be filled", () => {
  assert.deepEqual(enter(book(), draft([row("hdfc", ""), row("food", "")])).problems, ["Every posting needs an amount."]);
  assert.deepEqual(enter(book(), draft([row("hdfc", "-5.00"), row("food", "5.00"), row("riya", "")])).problems, ["Every posting needs an amount."]);
});

test("rows left wholly empty are ignored; a row with an amount needs an account", () => {
  assert.equal(enter(book(), draft([row("hdfc", "-5.00"), row("food", "5.00"), row("", "")])).problems.length, 0);
  assert.deepEqual(enter(book(), draft([row("hdfc", "-5.00"), row("", "5.00")])).problems, ["Every posting needs an account."]);
});

test("the date must be a real day, and not inside a closed period", () => {
  assert.deepEqual(enter(book(), draft([row("hdfc", "-5.00"), row("food", "5.00")], { date: "" })).problems[0], "The date is missing.");
  const closed = book();
  closed.closedThrough = "2026-04-30";
  assert.deepEqual(enter(closed, draft([row("hdfc", "-5.00"), row("food", "5.00")], { date: "2026-04-30" })).problems, ["The books are closed through 2026-04-30."]);
  assert.deepEqual(enter(closed, draft([row("hdfc", "-5.00"), row("food", "5.00")])).problems, []);
});

test("an account that holds one commodity is refused another", () => {
  assert.match(enter(book(), draft([row("hdfc", "-5.00", "USD"), row("food", "5.00", "USD")])).problems[0], /holds INR only/);
});

test("an edit keeps the chunk, the ids, and what the form does not show", () => {
  const b = book();
  const before = b.journal.find((txn) => txn.id === "wise");
  const edited = { ...structuredClone(before), payee: "Wise Ltd", date: "2026-05-02" };
  edited.postings.push(row("fees", "0.00", "USD"));
  const { txn } = enter(b, edited);
  assert.equal(txn.chunk, "2026-04");
  assert.equal(txn.payee, "Wise Ltd");
  assert.deepEqual(txn.postings.slice(0, 3), before.postings);
  assert.equal(txn.postings[3].id, "p1");
});

test("a new row takes the lowest id not already in the transaction", () => {
  const { txn } = enter(book(), draft([{ id: "p2", account: "hdfc", amount: "-5.00", unit: "" }, row("food", "5.00")]));
  assert.deepEqual(txn.postings.map((posting) => posting.id), ["p2", "p1"]);
});
