// Controls the pages share.
import { CLASSES, label, monthName } from "./book.js";
import { choose, h } from "../lib/ui.js";

const TITLES = { asset: "Assets", liability: "Liabilities", income: "Income", expense: "Expenses", equity: "Equity" };

// The chart as a list to choose from, by class.  Leaves only, unless `parents`: a group or root is a place
// to put a new account.  `blank` offers the placeholder as a choice.  A closed account is offered only while it is the one chosen.
export function accountSelect(book, value, onchange, { placeholder = "Account", parents = false, blank = true } = {}) {
  const offered = [...book.accounts.values()].filter((account) =>
    account.class && (parents || (account.parent && !book.groups.has(account.id))) && (!account.closed || account.id === value));
  const named = offered.map((account) => ({ id: account.id, class: account.class, name: label(book, account.id) }));
  return h("select", { "aria-label": placeholder, onchange: (event) => onchange(event.target.value) },
    blank && h("option", { value: "" }, placeholder),
    value && !offered.some((account) => account.id === value) && h("option", { value, selected: true }, value),
    CLASSES.map((kind) => {
      const these = named.filter((account) => account.class === kind).sort((a, b) => a.name.localeCompare(b.name));
      return these.length ? h("optgroup", { label: TITLES[kind] }, these.map((account) => h("option", { value: account.id, selected: account.id === value }, account.name))) : null;
    }));
}

// Months to choose from, as "April 2026".  `all` adds "All time", whose value is "all".
export const monthSelect = (months, value, onchange, { all = false } = {}) =>
  choose([...(all ? [["all", "All time"]] : []), ...months.map((ym) => [ym, monthName(ym)])], value, onchange, { "aria-label": "Month" });
