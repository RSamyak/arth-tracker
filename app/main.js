// The page: net worth, the journal, and one account's register, over a single book.
import { card, h } from "../lib/ui.js";
import { open } from "../lib/lekha.js";
import { shape, statements } from "./book.js";
import { check } from "./check.js";
import * as accounts from "./accounts.js";
import * as journal from "./journal.js";
import * as setup from "./setup.js";
import * as worth from "./worth.js";

const pages = [worth, journal, accounts, setup];
const idle = card(null, h("p", { className: "empty" }, "The book is empty.  In Settings, connect a repo made from the data template."));

// An account's statement lines sit in `statements/<id>`, so the chart says where to look.
function read(lekha) {
  const chart = lekha.rows("chart");
  const lines = chart.filter((row) => !row.kind).map((row) => [row.id, lekha.rows(statements(row.id))]).filter(([, rows]) => rows.length);
  return shape({
    settings: lekha.settings,
    chart,
    journal: lekha.rows("journal"),
    prices: lekha.rows("prices"),
    lines: Object.fromEntries(lines),
  });
}

function render(lekha) {
  const book = read(lekha);
  if (!book.accounts.size) {
    document.getElementById("worth").replaceChildren(idle);
    document.getElementById("journal").replaceChildren();
    document.getElementById("accounts").replaceChildren();
    document.getElementById("setup").replaceChildren();
    return;
  }
  const report = check(book);
  for (const page of pages) page.draw(book, report, lekha);
}

open({ name: "Arth", book: true, chunk: (row) => row.chunk, render });
