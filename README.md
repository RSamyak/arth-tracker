# Arth

A double-entry ledger over one book: net worth, a month's income and spending, the journal, and each account's register.  The journal is found by month, words, or account; Settings holds the base currency and new accounts.  Pages publishes it at `rsamyak.github.io/arth-tracker`.

Connect the private repo from Settings.  The sample data is [arth-tracker-template-data](https://github.com/RSamyak/arth-tracker-template-data).

Made from [kaystandard-template-app-lekha](https://github.com/RSamyak/kaystandard-template-app-lekha), in its whole-book mode.  The app is `app/`; the shell, sync, and parts are `lib/`.

## Records

```
book.json                  { settings: { base, closedThrough? } }
chart/all.json             accounts and commodities, one row each
journal/<yyyy-mm>.json     transactions
prices/<yyyy>.json         prices of commodities, currencies included
statements/<account>/<yyyy>.json   that account's statement lines: the evidence
```

- A transaction is one row holding all its postings, so it is balanced wherever it is read.  Each posting has a signed `amount`, debit positive, as an exact decimal string.  A posting may carry a `cost`: the total it was exchanged for in another commodity.  Per commodity, the weights sum to exactly zero.
- A statement line is what an institution said, and is never edited.  A posting points to its line.
- Every row has a `chunk`, its file, set once.  Editing a date never moves a row.
- Balances, values, and net worth are derived, never stored.

The checks, on the first page, report what the book says against itself: an unbalanced transaction, a line that disagrees with its posting, a balance a statement shows that the journal does not reach.

## Not yet

Sales and lots, import adapters, rules, closing a period, tax.

## Test

```sh
node --test
python3 -m http.server -b 127.0.0.1
```
