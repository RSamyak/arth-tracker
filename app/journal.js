// The journal: transactions found by month, words, or account, and a sheet to enter or edit one.
import { day, today } from "../lib/dates.js";
import { newId } from "../lib/layout.js";
import { ask, button, card, choose, field, h, plural, toast } from "../lib/ui.js";
import { figure, label } from "./book.js";
import { enter, unitFor } from "./entry.js";
import { find, periods } from "./find.js";
import { accountSelect, monthSelect } from "./parts.js";

const page = document.getElementById("journal");
const PAGE = 50;
const empty = () => ({ account: "", amount: "" });
const fresh = () => ({ id: newId(), date: today(), payee: "", postings: [empty(), empty()] });
const filled = (rows) => rows.filter((row) => row.account || row.amount?.trim());

let draft = null; // the transaction in the sheet, if it is open
let view = { period: null, query: "", account: "" };
let shown = PAGE;
let again = () => {};

const sheet = h("dialog", { className: "sheet", onclose: () => (draft = null) });
document.body.append(sheet);

const close = () => ((draft = null), sheet.close());

function form(book, lekha) {
  const editing = book.journal.some((txn) => txn.id === draft.id);
  const note = h("p", { className: "hint" });
  const save = h("button", { className: "btn primary" }, editing ? "Save changes" : "Add");

  function refresh() {
    const rows = filled(draft.postings);
    const { txn, problems } = enter(book, draft);
    const gap = rows.findIndex((row) => !row.amount?.trim());
    note.textContent = !rows.length ? "" : problems[0] ?? (gap >= 0 ? `Fills ${figure(book, txn.postings[gap].amount, txn.postings[gap].unit)}.` : "Balanced.");
    save.disabled = problems.length > 0;
  }

  const units = [...book.commodities.keys()].map((id) => [id, id]);
  const posting = (row) => h("div", { className: "posting" },
    accountSelect(book, row.account, (account) => ((row.account = account), (row.unit = ""), again())),
    h("input", { value: row.amount, inputMode: "decimal", placeholder: "Amount", "aria-label": "Amount", autocomplete: "off", oninput: (event) => ((row.amount = event.target.value), refresh()) }),
    choose(units, unitFor(book, draft.postings, row), (unit) => ((row.unit = unit), refresh()), { "aria-label": "Commodity" }),
    draft.postings.length > 2 ? button("×", () => ((draft.postings = draft.postings.filter((each) => each !== row)), again()), "x") : h("span"));

  const submit = async (event) => {
    event.preventDefault();
    const { txn, problems } = enter(book, draft);
    if (!txn) return toast(problems[0]);
    if (view.period !== "all") view.period = txn.date.slice(0, 7);
    try {
      await lekha.put(txn, "journal");
      close();
    } catch (error) {
      toast(error.message);
    }
  };

  const remove = async () => {
    const txn = book.journal.find((each) => each.id === draft.id);
    if (!(await ask(`Remove the transaction on ${day(txn.date)}?`, { ok: "Remove", danger: true }))) return;
    close();
    await lekha.remove(txn.id, "journal").catch((error) => toast(error.message));
  };

  refresh();
  return h("form", { className: "entry", onsubmit: submit },
    h("h2", {}, editing ? "Edit transaction" : "New transaction"),
    h("div", { className: "pair" },
      field("Date", h("input", { type: "date", value: draft.date, required: true, onchange: (event) => ((draft.date = event.target.value), refresh()) })),
      field("Payee", h("input", { value: draft.payee ?? "", autocomplete: "off", oninput: (event) => (draft.payee = event.target.value) }))),
    draft.postings.map(posting),
    h("div", { className: "row" }, button("Add posting", () => (draft.postings.push(empty()), again())), h("span", { className: "grow" }), note),
    h("div", { className: "row" }, save, button("Cancel", close),
      editing ? [h("span", { className: "grow" }), button("Remove", remove, "danger")] : null));
}

function edit(txn) {
  draft = txn ? structuredClone(txn) : fresh();
  again();
}

const entry = (book, txn) =>
  h("li", {},
    h("button", { type: "button", className: "txn", onclick: () => edit(txn) },
      h("span", { className: "head" }, h("strong", {}, day(txn.date)), txn.payee ? ` · ${txn.payee}` : ""),
      (Array.isArray(txn.postings) ? txn.postings : []).map((posting) =>
        h("span", { className: "leg" }, h("span", {}, label(book, posting.account)), h("span", {}, figure(book, posting.amount, posting.unit))))));

function toolbar(book, months, paint) {
  const move = (by) => {
    view.period = months[months.indexOf(view.period) + by];
    shown = PAGE;
    again();
  };
  const step = (title, by) => h("button", { type: "button", className: "btn", "aria-label": title, title,
    disabled: !months[months.indexOf(view.period) + by], onclick: () => move(by) }, by > 0 ? "‹" : "›");
  return card(null, h("div", { className: "toolbar" },
    h("div", { className: "row" },
      step("Earlier month", 1),
      monthSelect(months, view.period, (period) => ((view.period = period), (shown = PAGE), again()), { all: true }),
      step("Later month", -1),
      h("span", { className: "grow" }),
      button("New", () => edit(null), "primary")),
    h("input", { type: "search", value: view.query, placeholder: "Search payee, account, amount", "aria-label": "Search", autocomplete: "off",
      oninput: (event) => ((view.query = event.target.value), (shown = PAGE), paint()) }),
    accountSelect(book, view.account, (account) => ((view.account = account), (shown = PAGE), again()), { placeholder: "All accounts", parents: true })));
}

export function draw(book, report, lekha) {
  again = () => draw(book, report, lekha);
  const months = periods(book);
  if (view.period !== "all" && !months.includes(view.period)) view.period = months[0] ?? "all";

  const found = h("div", { className: "contents" });
  const paint = () => {
    const matches = find(book, view);
    found.replaceChildren(card(null,
      h("p", { className: "hint" }, matches.length ? plural(matches.length, "transaction") : "No transactions."),
      h("ul", { className: "list" }, matches.slice(0, shown).map((txn) => entry(book, txn))),
      matches.length > shown ? button(`Show ${Math.min(PAGE, matches.length - shown)} more`, () => ((shown += PAGE), paint())) : null));
  };
  paint();
  page.replaceChildren(toolbar(book, months, paint), found);

  if (draft) {
    sheet.replaceChildren(form(book, lekha));
    if (!sheet.open) sheet.showModal();
  }
}
