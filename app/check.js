// What a book says about itself.  Pure, and run each time the book is read.
//
//   errors    the book contradicts itself.
//   findings  the book is incomplete or disagrees with a statement.  The owner decides.
//   warnings  something referred to is not seen yet.  Its file may still be in flight.
//
// Each is { message, account? }.  `account` places a message on that account's page.
import { isName } from "../lib/layout.js";
import { amountOf, attempt, digitsOf, figure, review, show } from "./book.js";

const [OPENING, UNSORTED] = ["opening", "unsorted"];
const who = (txn) => `${txn.date} ${txn.payee ?? ""}`.trim();
const key = (account, line) => `${account}\0${line}`;

export function check(book) {
  const out = { errors: [], findings: [], warnings: [] };
  const say = (kind, message, account) => out[kind].push({ message, account });

  if (!book.commodities.has(book.base)) say("errors", "The book has no base currency.");
  for (const id of book.commodities.keys()) {
    const { fault } = attempt(() => digitsOf(book, id));
    if (fault) say("errors", `${fault}.`);
  }
  for (const id of book.accounts.keys()) if (!isName(id)) say("errors", `Account ${id} cannot name a folder: use lower case words joined by hyphens.`);
  for (const quote of book.rejected) say("errors", `Price ${quote.id} cannot be read: ${quote.commodity} ${quote.price} ${quote.unit}.`);

  for (const txn of book.journal) {
    const { errors, warnings } = review(book, txn);
    errors.forEach((message) => say("errors", `${who(txn)}: ${message}`));
    warnings.forEach((message) => say("warnings", `${who(txn)}: ${message}`));
  }

  const lineOf = new Map([...book.lines].map(([account, lines]) => [account, new Map(lines.map((line) => [line.id, line]))]));
  const used = new Map();
  for (const posting of book.postings) {
    const { account, txn } = posting;
    const amount = show(book, posting.n, posting.unit);
    if (account === UNSORTED) say("findings", `${who(txn)}: ${amount} awaits a category.`, account);
    if (!posting.line) {
      if (book.lines.get(account)?.length && txn.event !== OPENING) say("findings", `${who(txn)}: ${amount} has no statement line.`, account);
      continue;
    }
    const line = lineOf.get(account)?.get(posting.line);
    if (!line) {
      say("warnings", `${who(txn)}: line ${posting.line} is not on ${account} yet.`, account);
      continue;
    }
    used.set(key(account, line.id), [...(used.get(key(account, line.id)) ?? []), posting]);
    const read = attempt(() => amountOf(book, line.amount, line.unit));
    if (read.value !== posting.n || line.unit !== posting.unit) say("errors", `${who(txn)}: ${amount} disagrees with its statement line, ${figure(book, line.amount, line.unit)}.`, account);
  }
  for (const [at, postings] of used) {
    if (postings.length > 1) say("errors", `A statement line is used by ${postings.length} postings: ${postings.map((posting) => who(posting.txn)).join(", ")}.`, at.split("\0")[0]);
  }

  for (const [account, lines] of book.lines) {
    for (const line of lines.filter((each) => each.amount !== undefined && !used.has(key(account, each.id)))) {
      const { fault } = attempt(() => amountOf(book, line.amount, line.unit));
      if (fault) say("errors", `${account}, ${line.date}: ${fault}.`, account);
      else say("findings", `${[line.date, line.description, figure(book, line.amount, line.unit)].filter(Boolean).join(" ")} matches no posting.`, account);
    }
    if (book.accounts.get(account)?.value !== "stated") agree(book, account, lines, say);
  }
  return out;
}

// A statement's balance on a day is the journal's, once everything posted by then is counted.  Several lines
// on one day cannot be put in order, so the day is right if any of its balances agrees.
function agree(book, account, lines, say) {
  const days = new Map();
  for (const line of lines.filter((each) => each.balance !== undefined)) {
    const { value, fault } = attempt(() => amountOf(book, line.balance, line.unit));
    if (fault) say("errors", `${account}, ${line.date}: ${fault}.`, account);
    else days.set(key(line.date, line.unit), [...(days.get(key(line.date, line.unit)) ?? []), value]);
  }
  const mine = book.postings.filter((posting) => posting.account === account);
  for (const [at, stated] of days) {
    const [date, unit] = at.split("\0");
    const held = mine.filter((posting) => posting.unit === unit && posting.when <= date).reduce((total, posting) => total + posting.n, 0n);
    if (!stated.includes(held)) say("findings", `${date}: the statement shows ${show(book, stated[0], unit)}, the journal ${show(book, held, unit)}.`, account);
  }
}
