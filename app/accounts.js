// One account at a time: what it holds, what moved through it, and what its statement says.
import { today } from "../lib/dates.js";
import { button, card, choose, h } from "../lib/ui.js";
import { figure, show } from "./book.js";
import { accountSelect } from "./parts.js";
import { holdings, register } from "./value.js";

const page = document.getElementById("accounts");
const PAGE = 50;
const NOTES = 8;
let chosen = null;
let year = null;
let shown = PAGE;
let again = () => {};

const leaf = (book) => (account) => account.parent && account.class && !book.groups.has(account.id);

function header(book, account) {
  const held = [...holdings(book, account.id, today())].filter(([, n]) => n !== 0n).map(([unit, n]) => show(book, n, unit));
  const letter = (book.lines.get(account.id) ?? []).filter((line) => line.balance !== undefined).at(-1);
  return card(null,
    h("p", { className: "big" }, held.join(" · ") || "Nothing held"),
    h("p", { className: "hint" }, [account.class, account.institution, account.owner, account.tax].filter(Boolean).join(" · ")),
    account.value === "stated" && letter ? h("p", { className: "hint" }, `Worth what the statement of ${letter.date} says, ${figure(book, letter.balance, letter.unit)}, plus what was posted since.`) : null);
}

// Newest first, a year at a time.
function ledger(book, account) {
  const statement = (book.lines.get(account.id) ?? []).length > 0;
  const all = register(book, account.id);
  const years = [...new Set(all.map(({ posting }) => posting.when.slice(0, 4)))].sort().reverse();
  if (year !== "all" && !years.includes(year)) year = years[0] ?? "all";
  const rows = all.filter(({ posting }) => year === "all" || posting.when.startsWith(year)).reverse();
  const row = ({ posting, balance }) => {
    const mark = posting.line ? "✓" : statement && posting.txn.event !== "opening" ? "–" : "";
    return h("tr", {}, h("td", {}, posting.when), h("td", {}, posting.txn.payee ?? ""), h("td", { className: "num" }, show(book, posting.n, posting.unit)), h("td", { className: "num" }, show(book, balance, posting.unit)), h("td", { title: mark === "–" ? "No statement line" : "" }, mark));
  };
  return card("Register",
    years.length > 1 ? choose([["all", "All years"], ...years.map((each) => [each, each])], year, (each) => ((year = each), (shown = PAGE), again()), { "aria-label": "Year" }) : null,
    rows.length
      ? h("div", { className: "scroll" }, h("table", { className: "register" }, h("thead", {}, h("tr", {}, ["Date", "Payee", "Amount", "Balance", ""].map((title) => h("th", {}, title)))), h("tbody", {}, rows.slice(0, shown).map(row))))
      : h("p", { className: "empty" }, "Nothing posted."),
    rows.length > shown ? button(`Show ${Math.min(PAGE, rows.length - shown)} more`, () => ((shown += PAGE), again())) : null);
}

function statement(book, report, account) {
  const mine = ["errors", "findings", "warnings"].flatMap((kind) => report[kind].filter((each) => each.account === account.id).map((each) => ({ ...each, kind })));
  if (!mine.length && !(book.lines.get(account.id) ?? []).length) return null;
  return card("Statement", mine.length
    ? [h("ul", { className: "list" }, mine.slice(0, NOTES).map(({ message, kind }) => h("li", { className: kind === "errors" ? "error" : "hint" }, message))),
      mine.length > NOTES ? h("p", { className: "hint" }, `And ${mine.length - NOTES} more.`) : null]
    : h("p", { className: "empty" }, "The statement agrees."));
}

export function draw(book, report) {
  again = () => draw(book, report);
  const accounts = [...book.accounts.values()].filter(leaf(book));
  const account = book.accounts.get(chosen) && leaf(book)(book.accounts.get(chosen)) ? book.accounts.get(chosen) : accounts.find((each) => each.class === "asset") ?? accounts[0];
  if (account?.id !== chosen) shown = PAGE;
  chosen = account?.id ?? null;
  page.replaceChildren(...(account
    ? [card(null, accountSelect(book, chosen, (id) => ((chosen = id), (shown = PAGE), again()), { placeholder: "Account", blank: false })), header(book, account), ledger(book, account), statement(book, report, account)]
    : []));
}
