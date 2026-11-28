// The book as the app reads it, and the one rule it keeps: every transaction balances, per commodity,
// exactly.  Nothing here touches a page, a disk, or the network.
//
// A book is plain data, made from rows by `shape`:
//   base          the commodity net worth is reported in
//   closedThrough the last day no longer open to change, or null
//   commodities   id → { id, kind, name, decimals }
//   accounts      id → the chart row, with its `class` found from its ancestors
//   groups        ids that are the parent of another account
//   journal       transactions, in date order
//   postings      every readable posting, flat: { txn, …posting, when, n }, `n` in the commodity's minor units
//   prices        id → quotes of that commodity, in date order; `rejected` holds those that cannot be read
//   lines         account → its statement lines, in date order
import { decimal, units } from "../lib/money.js";

export const CLASSES = ["asset", "liability", "income", "expense", "equity"];

// Where an account's statement lines are kept.
export const statements = (account) => `statements/${account}`;

// A RangeError is a fault in the data, to be reported.  Anything else is a bug, and is not caught.
export function attempt(work) {
  try {
    return { value: work() };
  } catch (error) {
    if (error instanceof RangeError) return { fault: error.message };
    throw error;
  }
}

export function digitsOf(book, unit) {
  const row = book.commodities.get(unit);
  if (!row) throw new RangeError(`unknown commodity: ${unit}`);
  if (!Number.isInteger(row.decimals) || row.decimals < 0) throw new RangeError(`${unit} has no decimals`);
  return row.decimals;
}

export const amountOf = (book, amount, unit) => units(amount, digitsOf(book, unit));
export const text = (book, n, unit) => decimal(n, digitsOf(book, unit));

const isQuote = (commodities, quote) =>
  commodities.has(quote.commodity) && commodities.has(quote.unit) && quote.commodity !== quote.unit
  && /^\d+(?:\.\d+)?$/.test(quote.price) && /[1-9]/.test(quote.price);

export function shape({ settings = {}, chart = [], journal = [], prices = [], lines = {} }) {
  const commodities = new Map(chart.filter((row) => row.kind).map((row) => [row.id, row]));
  const rows = new Map(chart.filter((row) => !row.kind).map((row) => [row.id, row]));
  const classOf = (row, seen = new Set()) => row.class ?? (seen.has(row.id) || !rows.has(row.parent) ? null : classOf(rows.get(row.parent), seen.add(row.id)));
  const book = {
    base: settings.base,
    closedThrough: settings.closedThrough ?? null,
    commodities,
    accounts: new Map([...rows].map(([id, row]) => [id, { ...row, class: classOf(row) }])),
    groups: new Set([...rows.values()].map((row) => row.parent)),
    journal,
    prices: new Map(),
    rejected: prices.filter((quote) => !isQuote(commodities, quote)),
    lines: new Map(Object.entries(lines)),
  };
  for (const quote of prices.filter((each) => isQuote(commodities, each))) book.prices.set(quote.commodity, [...(book.prices.get(quote.commodity) ?? []), quote]);
  book.postings = flat(book);
  return book;
}

export const postingsOf = (txn) => (Array.isArray(txn.postings) ? txn.postings : []);

function flat(book) {
  const out = [];
  for (const txn of book.journal) {
    for (const posting of postingsOf(txn)) {
      const { value } = attempt(() => amountOf(book, posting.amount, posting.unit));
      if (value !== undefined) out.push({ txn, ...posting, when: posting.date ?? txn.date, n: value });
    }
  }
  return out;
}

// What each posting weighs: its cost if it has one, else its amount.  Summed by commodity.
export function weigh(book, postings) {
  const sums = new Map();
  for (const { amount, unit, cost } of postings) {
    const own = amountOf(book, amount, unit);
    const [weight, commodity] = cost ? [amountOf(book, cost.amount, cost.unit), cost.unit] : [own, unit];
    sums.set(commodity, (sums.get(commodity) ?? 0n) + weight);
  }
  return sums;
}

// What is wrong with one transaction on its own.  Errors are certain.  A warning is an account the chart
// does not hold yet, which may only be a file still in flight.
export function review(book, txn) {
  const [errors, warnings] = [[], []];
  const postings = postingsOf(txn);
  if (postings.length < 2) errors.push("A transaction needs two postings.");
  const sums = attempt(() => weigh(book, postings));
  if (sums.fault) errors.push(sums.fault);
  else for (const [unit, n] of sums.value) if (n !== 0n) errors.push(`Off by ${show(book, n, unit)}.`);
  for (const posting of postings) {
    const account = book.accounts.get(posting.account);
    if (!account) warnings.push(`Account ${posting.account} is not in the chart.`);
    else if (account.unit && account.unit !== posting.unit) errors.push(`${label(book, account.id)} holds ${account.unit} only.`);
    else if (account.closed && (posting.date ?? txn.date) > account.closed) errors.push(`${label(book, account.id)} closed on ${account.closed}.`);
  }
  return { errors, warnings };
}

// An account, then its parent, up to the root.
function* lineage(book, id) {
  const seen = new Set();
  for (let row = book.accounts.get(id); row && !seen.has(row.id); row = book.accounts.get(row.parent)) {
    seen.add(row.id);
    yield row;
  }
}

// An account's name under its parents, without the root: "Bank accounts · HDFC savings".
export function label(book, id) {
  const names = [...lineage(book, id)].filter((row) => book.accounts.has(row.parent)).map((row) => row.name ?? row.id).reverse();
  return names.join(" · ") || book.accounts.get(id)?.name || id;
}

// Whether `id` is `ancestor`, or sits under it.
export const within = (book, id, ancestor) => [...lineage(book, id)].some((row) => row.id === ancestor);

const formats = new Map();

// An amount for reading: grouped, with its currency sign, or its commodity after it.
export function show(book, n, unit) {
  const commodity = book.commodities.get(unit);
  const digits = commodity?.decimals ?? 2;
  const currency = commodity?.kind === "currency";
  const key = `${unit}/${digits}/${currency}`;
  if (!formats.has(key)) {
    const options = { minimumFractionDigits: digits, maximumFractionDigits: digits };
    formats.set(key, new Intl.NumberFormat(unit === "INR" ? "en-IN" : "en", currency ? { ...options, style: "currency", currency: unit } : options));
  }
  const number = formats.get(key).format(decimal(n, digits));
  return currency ? number : `${number} ${unit}`;
}

export const monthName = (ym) => new Date(`${ym}-01T00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

// The same, from what a row says; the row's own words when it cannot be read.
export function figure(book, amount, unit) {
  const { value } = attempt(() => amountOf(book, amount, unit));
  return value === undefined ? `${amount} ${unit}` : show(book, value, unit);
}
