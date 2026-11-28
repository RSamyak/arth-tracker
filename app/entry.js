// A transaction from what the form holds.  Pure.
//
// The draft is the transaction's own fields, with postings whose amounts are still text.  One blank
// amount is filled so the rest balances.  The answer is the transaction, or what stops it.
import { isDate } from "../lib/dates.js";
import { attempt, review, text, weigh } from "./book.js";

// The commodity of a row: the one chosen, else its account's, else what the entry is mostly in, else the base.
export function unitFor(book, rows, row) {
  const own = (each) => each.unit || book.accounts.get(each.account)?.unit;
  return own(row) || rows.map(own).find(Boolean) || book.base;
}

export function enter(book, draft) {
  const problems = [];
  const { postings: rows, payee, ...rest } = draft;
  const taken = new Set(rows.map((row) => row.id));
  const fresh = (n = 0) => {
    while (taken.has(`p${++n}`));
    taken.add(`p${n}`);
    return `p${n}`;
  };
  const postings = rows
    .filter((row) => row.account || row.amount?.trim())
    .map((row) => ({ ...row, id: row.id ?? fresh(), amount: row.amount?.trim() ?? "", unit: unitFor(book, rows, row) }));

  if (!isDate(draft.date)) problems.push("The date is missing.");
  else if (book.closedThrough && draft.date <= book.closedThrough) problems.push(`The books are closed through ${book.closedThrough}.`);

  const blanks = postings.filter((posting) => !posting.amount);
  if (blanks.length === 1) {
    const sums = attempt(() => weigh(book, postings.filter((posting) => posting !== blanks[0])));
    const open = sums.fault ? [] : [...sums.value].filter(([, n]) => n !== 0n);
    if (open.length === 1) Object.assign(blanks[0], { amount: text(book, -open[0][1], open[0][0]), unit: open[0][0] });
  }
  if (postings.some((posting) => !posting.account)) problems.push("Every posting needs an account.");
  if (postings.some((posting) => !posting.amount)) problems.push("Every posting needs an amount.");

  const txn = { ...rest, chunk: draft.chunk ?? String(draft.date).slice(0, 7), postings, ...(payee?.trim() && { payee: payee.trim() }) };
  if (!problems.length) {
    const { errors, warnings } = review(book, txn);
    problems.push(...errors, ...warnings);
  }
  return problems.length ? { problems } : { txn, problems };
}
