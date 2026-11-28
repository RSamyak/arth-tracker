// Which transactions to show: in a period, with some words, under an account.  Pure.
import { label, postingsOf, within } from "./book.js";

// The months that have transactions, latest first, as "2026-04".
export const periods = (book) => [...new Set(book.journal.map((txn) => txn.date.slice(0, 7)))].sort().reverse();

// Newest first.  `period` is "all" or a month.  Every word must appear in the date, payee, note, an
// account's name, or an amount.  `account` is an account or a group: its transactions, and its children's.
export function find(book, { period = "all", query = "", account = "" } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const names = new Map();
  const name = (id) => names.get(id) ?? names.set(id, label(book, id).toLowerCase()).get(id);
  const text = (txn) => [txn.date, txn.payee, txn.note, ...postingsOf(txn).flatMap((posting) => [name(posting.account), posting.amount, posting.unit])].join(" ").toLowerCase();
  return book.journal
    .filter((txn) => period === "all" || txn.date.startsWith(period))
    .filter((txn) => !account || postingsOf(txn).some((posting) => within(book, posting.account, account)))
    .filter((txn) => !words.length || words.every((word) => text(txn).includes(word)))
    .reverse();
}
