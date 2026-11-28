// What a book is worth: balances, prices, net worth, and a month's income and spending.  Pure.
//
// FX is a price like any other: the latest quote on or before the day.  A commodity is worth its quote;
// a quote in another commodity takes one more step to the base, and no more.  The base must be a
// commodity in the chart.  Where there is no quote, nothing is guessed: the holding is listed as unpriced.
import { amountOf, attempt, digitsOf } from "./book.js";

const ratio = (price) => {
  const [whole, fraction = ""] = price.split(".");
  return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
};

// a ÷ b, halves away from zero.  b is positive.
const divide = (a, b) => {
  const [q, r] = [a / b, a % b];
  return 2n * (r < 0n ? -r : r) >= b ? q + (a < 0n ? -1n : 1n) : q;
};

const latest = (book, unit, date) => (book.prices.get(unit) ?? []).findLast((quote) => quote.date <= date);

// One major unit of `unit` in major units of the base, as [numerator, denominator]; null without a quote.
export function rate(book, unit, date) {
  if (unit === book.base) return [1n, 1n];
  const quote = latest(book, unit, date);
  if (!quote) return null;
  const [num, den] = ratio(quote.price);
  if (quote.unit === book.base) return [num, den];
  const onward = latest(book, quote.unit, date);
  if (onward?.unit !== book.base) return null;
  const [n, d] = ratio(onward.price);
  return [num * n, den * d];
}

// `n` minor units of `unit`, in minor units of the base on `date`; null without a quote.
export function worth(book, n, unit, date) {
  const found = rate(book, unit, date);
  if (!found) return null;
  const [num, den] = found;
  return divide(n * num * 10n ** BigInt(digitsOf(book, book.base)), den * 10n ** BigInt(digitsOf(book, unit)));
}

// What each account holds on `date`: account → unit → minor units.
export function balances(book, date) {
  const held = new Map();
  for (const posting of book.postings) {
    if (posting.when > date) continue;
    if (!held.has(posting.account)) held.set(posting.account, new Map());
    const units = held.get(posting.account);
    units.set(posting.unit, (units.get(posting.unit) ?? 0n) + posting.n);
  }
  return held;
}

// A stated account is worth its latest balance line, plus what was posted after that line.
function stated(book, id, date, held) {
  const last = (book.lines.get(id) ?? []).filter((line) => line.balance !== undefined && line.date <= date).at(-1);
  const balance = last && attempt(() => amountOf(book, last.balance, last.unit)).value;
  if (balance === undefined) return held.get(id) ?? new Map();
  const units = new Map([[last.unit, balance]]);
  for (const posting of book.postings) {
    if (posting.account === id && posting.when > last.date && posting.when <= date) units.set(posting.unit, (units.get(posting.unit) ?? 0n) + posting.n);
  }
  return units;
}

// What one account holds on `date`: unit → minor units.
export function holdings(book, id, date, held = balances(book, date)) {
  return book.accounts.get(id)?.value === "stated" ? stated(book, id, date, held) : held.get(id) ?? new Map();
}

// An account's postings in the order they hit it, each with the balance after it in its own commodity.
export function register(book, id) {
  const running = new Map();
  return book.postings.filter((posting) => posting.account === id)
    .sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0))
    .map((posting) => {
      const balance = (running.get(posting.unit) ?? 0n) + posting.n;
      running.set(posting.unit, balance);
      return { posting, balance };
    });
}

const sum = (rows) => rows.reduce((total, row) => total + (row.base ?? 0n), 0n);

// Assets and liabilities in the base on `date`.  `owed` is what the liabilities come to, as a positive.
export function netWorth(book, date) {
  const held = balances(book, date);
  const rows = [];
  for (const [id, account] of book.accounts) {
    if (account.class !== "asset" && account.class !== "liability") continue;
    const owned = [...holdings(book, id, date, held)].filter(([, n]) => n !== 0n).map(([unit, n]) => ({ unit, n, base: worth(book, n, unit, date) }));
    if (!owned.length) continue;
    rows.push({ id, class: account.class, holdings: owned, base: sum(owned), unpriced: owned.filter((each) => each.base === null).map((each) => each.unit) });
  }
  const assets = sum(rows.filter((row) => row.class === "asset"));
  const owed = -sum(rows.filter((row) => row.class === "liability"));
  return { rows, assets, owed, total: assets - owed, unpriced: [...new Set(rows.flatMap((row) => row.unpriced))] };
}

const flows = (book, id) => ["income", "expense"].includes(book.accounts.get(id)?.class);

// The months with income or spending in them, latest first, as "2026-04".
export const months = (book) => [...new Set(book.postings.filter((posting) => flows(book, posting.account)).map((posting) => posting.when.slice(0, 7)))].sort().reverse();

// One month's income and spending in the base, each posting converted on its own day.  Both are positive.
export function month(book, ym) {
  const sums = new Map();
  const unpriced = new Set();
  for (const posting of book.postings) {
    if (!flows(book, posting.account) || !posting.when.startsWith(ym)) continue;
    const base = worth(book, posting.n, posting.unit, posting.when);
    if (base === null) unpriced.add(posting.unit);
    else sums.set(posting.account, (sums.get(posting.account) ?? 0n) + base);
  }
  const rows = [...sums]
    .map(([id, base]) => ({ id, class: book.accounts.get(id).class, base: book.accounts.get(id).class === "income" ? -base : base }))
    .filter((row) => row.base !== 0n);
  const [income, expenses] = ["income", "expense"].map((kind) => sum(rows.filter((row) => row.class === kind)));
  return { rows, income, expenses, net: income - expenses, unpriced: [...unpriced] };
}
