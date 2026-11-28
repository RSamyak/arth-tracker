// Settings: the book's base currency, and a way to add accounts.
import { today } from "../lib/dates.js";
import { slugify } from "../lib/layout.js";
import { card, choose, field, h, toast } from "../lib/ui.js";
import { accountSelect } from "./parts.js";

const page = document.getElementById("setup");
const fail = (error) => toast(error.message);

function base(book, lekha) {
  const currencies = [...book.commodities.values()].filter((row) => row.kind === "currency").map((row) => [row.id, row.id]);
  const options = book.commodities.has(book.base) ? currencies : [["", "Choose…"], ...currencies];
  return card("Book", field("Base currency", choose(options, book.base, (id) => id && lekha.setSettings({ base: id }).catch(fail))));
}

function adding(book, lekha) {
  const name = h("input", { placeholder: "Name", "aria-label": "Name", autocomplete: "off", required: true });
  const parent = accountSelect(book, "", () => {}, { placeholder: "Under", parents: true });
  const unit = choose([["", "Any commodity"], ...[...book.commodities.keys()].map((id) => [id, id])], "", () => {}, { "aria-label": "Commodity" });
  parent.required = true;
  async function add(event) {
    event.preventDefault();
    const stem = slugify(name.value) || "account";
    let id = stem;
    for (let n = 2; book.accounts.has(id); n += 1) id = `${stem}-${n}`;
    await lekha.put({ id, date: today(), chunk: "all", name: name.value.trim(), parent: parent.value, ...(unit.value && { unit: unit.value }) }, "chart").catch(fail);
  }
  return card("New account", h("form", { className: "entry", onsubmit: add }, name, h("div", { className: "pair" }, parent, unit), h("div", { className: "row" }, h("button", { className: "btn primary" }, "Add"))));
}

export function draw(book, _report, lekha) {
  page.replaceChildren(base(book, lekha), adding(book, lekha));
}
