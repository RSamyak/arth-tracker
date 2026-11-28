// A small synthetic book, as the rows `shape` takes, for the tests.  Everything in it is clean: it balances,
// every statement line has its posting, and the statements agree.  Tests spoil one thing at a time.
import { shape } from "./book.js";

const common = { date: "2026-01-01", chunk: "all" };
const account = (id, parent, extra = {}) => ({ ...common, id, name: id, parent, ...extra });
const posting = (id, account, amount, unit, extra = {}) => ({ id, account, amount, unit, ...extra });
const txn = (id, date, postings, extra = {}) => ({ id, date, chunk: date.slice(0, 7), postings, ...extra });

export const rows = () => ({
  settings: { base: "INR" },
  chart: [
    { ...common, id: "INR", kind: "currency", name: "Indian rupee", decimals: 2 },
    { ...common, id: "USD", kind: "currency", name: "US dollar", decimals: 2 },
    { ...common, id: "FUND", kind: "security", name: "A fund", decimals: 3 },
    ...Object.entries({ assets: "asset", liabilities: "liability", income: "income", expenses: "expense", equity: "equity" })
      .map(([id, kind]) => ({ ...common, id, name: id, class: kind })),
    account("hdfc", "assets", { unit: "INR" }),
    account("chase", "assets", { unit: "USD" }),
    account("folio", "assets", { unit: "FUND" }),
    account("pension", "assets", { unit: "INR", value: "stated" }),
    account("riya", "assets"),
    account("amex", "liabilities", { unit: "USD" }),
    account("salary", "income"),
    account("food", "expenses"),
    account("dining", "food"),
    account("fees", "expenses"),
    account("opening", "equity"),
    account("unsorted", "expenses"),
  ],
  journal: [
    txn("open-hdfc", "2026-01-01", [posting("a", "hdfc", "50000.00", "INR"), posting("b", "opening", "-50000.00", "INR")], { event: "opening" }),
    txn("open-chase", "2026-01-01", [posting("a", "chase", "2000.00", "USD"), posting("b", "opening", "-2000.00", "USD")], { event: "opening" }),
    txn("open-pension", "2026-01-01", [posting("a", "pension", "380000.00", "INR"), posting("b", "opening", "-380000.00", "INR")], { event: "opening" }),
    txn("fund", "2026-01-10", [
      posting("units", "folio", "200.000", "FUND", { cost: { amount: "10000.00", unit: "INR" } }),
      posting("bank", "hdfc", "-10000.00", "INR", { line: "h1" })]),
    txn("pay", "2026-03-31", [
      posting("gross", "salary", "-5000.00", "USD"),
      posting("tax", "fees", "1000.00", "USD"),
      posting("net", "chase", "4000.00", "USD", { line: "c1" })], { payee: "Acme" }),
    txn("dinner", "2026-04-03", [
      posting("card", "amex", "-100.00", "USD", { line: "a1" }),
      posting("food", "dining", "60.00", "USD"),
      posting("riya", "riya", "40.00", "USD")], { payee: "Saffron" }),
    txn("wise", "2026-04-02", [
      posting("out", "chase", "-1010.00", "USD", { line: "c2" }),
      posting("fee", "fees", "10.00", "USD"),
      posting("in", "hdfc", "84120.00", "INR", { cost: { amount: "1000.00", unit: "USD" }, date: "2026-04-04", line: "h2" })], { payee: "Wise" }),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1)),
  prices: [
    { id: "p1", date: "2026-01-01", chunk: "2026", commodity: "USD", price: "85.00", unit: "INR" },
    { id: "p2", date: "2026-03-31", chunk: "2026", commodity: "FUND", price: "52.40", unit: "INR" },
    { id: "p3", date: "2026-04-04", chunk: "2026", commodity: "USD", price: "84.12", unit: "INR" },
  ],
  lines: {
    hdfc: [
      { id: "h1", date: "2026-01-10", chunk: "2026", amount: "-10000.00", unit: "INR", description: "FUND PURCHASE", balance: "40000.00" },
      { id: "h2", date: "2026-04-04", chunk: "2026", amount: "84120.00", unit: "INR", description: "WISE INWARD", balance: "124120.00" },
    ],
    chase: [
      { id: "c1", date: "2026-03-31", chunk: "2026", amount: "4000.00", unit: "USD", description: "ACME PAYROLL" },
      { id: "c2", date: "2026-04-02", chunk: "2026", amount: "-1010.00", unit: "USD", description: "WISE TRANSFER" },
    ],
    amex: [{ id: "a1", date: "2026-04-03", chunk: "2026", amount: "-100.00", unit: "USD", description: "SAFFRON" }],
    pension: [{ id: "n1", date: "2026-03-31", chunk: "2026", balance: "412000.00", unit: "INR", description: "Annual letter" }],
  },
});

// The book, made from the rows after `change` has had its way with them.
export function book(change = () => {}) {
  const input = rows();
  change(input);
  return shape(input);
}
