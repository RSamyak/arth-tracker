// The example page: a list.
import { today } from "../lib/dates.js";
import { newId } from "../lib/layout.js";
import { open } from "../lib/lekha.js";
import { adder, ask, card, h } from "../lib/ui.js";
import { done, pending, snapshot } from "./list.js";

let lekha;
const add = adder("Add an item", (text) => lekha.put({ id: newId(), date: today(), text, done: false }));
const adding = card(null, add);
const [todo, finished] = [h("div", { className: "contents" }), h("div", { className: "contents" })];
document.getElementById("list").append(adding, todo);
document.getElementById("done").append(finished);

async function edit(item) {
  const text = await ask("Edit item", { input: "Item", value: item.text, ok: "Save" });
  if (text) lekha.put({ ...item, text });
}

const row = (item, locked) =>
  h("li", { className: "item" },
    h("button", { type: "button", className: item.done ? "text done" : "text", disabled: locked, onclick: () => lekha.put({ ...item, done: !item.done }) }, item.text),
    !locked && h("button", { type: "button", className: "btn link", onclick: () => edit(item) }, "Edit"),
    !locked && h("button", { type: "button", className: "btn x", "aria-label": `Remove ${item.text}`, onclick: () => lekha.remove(item.id) }, "×"));

const list = (items, empty, locked) => card(null, items.length ? h("ul", { className: "list" }, items.map((item) => row(item, locked))) : h("p", { className: "empty" }, empty));

function render(current) {
  lekha = current;
  const { locked } = lekha.info;
  const rows = lekha.rows();
  adding.hidden = locked;
  todo.replaceChildren(list(pending(rows), "Nothing to do.", locked));
  finished.replaceChildren(list(done(rows), "Nothing done yet.", locked));
}

open({ name: "List", noun: "list", render, snapshot });
