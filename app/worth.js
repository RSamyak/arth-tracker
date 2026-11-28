// The first page: net worth, a month's income and spending, and what the book says about itself.
import { today } from "../lib/dates.js";
import { card, h } from "../lib/ui.js";
import { label, show } from "./book.js";
import { monthSelect } from "./parts.js";
import { month, months, netWorth } from "./value.js";

const page = document.getElementById("worth");
let chosen = null;
let again = () => {};

const line = (name, note, amount) => h("li", { className: "line" }, h("span", {}, name, note && h("small", {}, note)), h("strong", {}, amount));
const group = (title, rows) => (rows.length ? [h("h3", {}, title), h("ul", { className: "list" }, rows)] : null);

function holding(book, row) {
  const abroad = row.holdings.filter((each) => each.unit !== book.base).map((each) => show(book, each.n, each.unit));
  return [...abroad, ...row.unpriced.map((unit) => `no price for ${unit}`)].join(" · ");
}

function worth(book) {
  const now = netWorth(book, today());
  const rows = (kind) => now.rows.filter((row) => row.class === kind).map((row) => line(label(book, row.id), holding(book, row), show(book, row.base, book.base)));
  return card("Net worth",
    h("p", { className: "big" }, show(book, now.total, book.base)),
    now.unpriced.length ? h("p", { className: "hint" }, `Not counted: no price for ${now.unpriced.join(", ")}.`) : null,
    group("Assets", rows("asset")),
    group("Liabilities", rows("liability")));
}

function spending(book) {
  const list = months(book);
  if (!list.length) return null;
  if (!list.includes(chosen)) chosen = list[0];
  const sum = month(book, chosen);
  const rows = (kind) => sum.rows.filter((row) => row.class === kind).sort((a, b) => (a.base < b.base ? 1 : -1))
    .map((row) => line(label(book, row.id), "", show(book, row.base, book.base)));
  return card("Month",
    monthSelect(list, chosen, (ym) => ((chosen = ym), again())),
    h("ul", { className: "list" }, line("Income", "", show(book, sum.income, book.base)), line("Spending", "", show(book, sum.expenses, book.base)), line("Saved", "", show(book, sum.net, book.base))),
    sum.unpriced.length ? h("p", { className: "hint" }, `Not counted: no price for ${sum.unpriced.join(", ")}.`) : null,
    group("Income", rows("income")),
    group("Spending", rows("expense")));
}

const KINDS = [["errors", "Errors", "error"], ["findings", "To look at", "hint"], ["warnings", "Not seen yet", "hint"]];
const SHOWN = 8;

function checks(report) {
  const kinds = KINDS.filter(([kind]) => report[kind].length);
  return card("Checks", kinds.length
    ? kinds.map(([kind, title, tone]) => [
      h("h3", {}, `${title} · ${report[kind].length}`),
      h("ul", { className: "list" }, report[kind].slice(0, SHOWN).map(({ message }) => h("li", { className: tone }, message))),
      report[kind].length > SHOWN ? h("p", { className: "hint" }, `And ${report[kind].length - SHOWN} more.`) : null])
    : h("p", { className: "empty" }, "Nothing to report."));
}

export function draw(book, report) {
  again = () => draw(book, report);
  const base = book.commodities.has(book.base);
  page.replaceChildren(
    ...(base ? [worth(book), spending(book)] : [card(null, h("p", { className: "error" }, "The book has no base currency.  Choose one in Settings."))]),
    checks(report));
}
