# Lekha

The template for a lekha: a page over a book of JSON files, kept in a repo the owner controls.  The example is a list.  It is at [rsamyak.github.io/kaystandard-template-app-lekha](https://rsamyak.github.io/kaystandard-template-app-lekha/).

```
index.html   the page and its tabs
sw.js        keeps the app's files for offline use
app/         the app: its logic and its page
lib/         the shell, the store, sync, the remotes, and the parts
```

The shell is the header, the tabs, Settings last, and the phone and desktop layout.  The app draws only inside its own tabs.

## Start an app

1. On GitHub, use this template.  Turn on Pages, from `main`, at the root.
2. Make the app's data template, `<app>-template-data`, from [kaystandard-template-app-lekha-data](https://github.com/RSamyak/kaystandard-template-app-lekha-data), with the app's own sample.
3. Replace `app/`, the sections and title in `index.html`, and `icon.svg`.  Change `lib/` as the app needs.

## The book

The repo is the book.  An account is a folder; its rows are JSON arrays in chunks.

```
book.json                  the app's book-wide settings, optional
<account>/account.json     { name, locked, …the app's account settings }
<account>/<chunk>.json     an array of rows, each { id, date, … }, sorted
```

A row is a plain object with a string `id` and a `date`.  An edit changes it in place; a removal deletes it.  The git log is the history.  Which chunk a row belongs to is the app's rule: `"all"` by default; the year or month for an account that grows.

## The app

```js
open({ name: "Fuel", noun: "vehicle", chunk, sort, render, snapshot, settings });
```

- `render(lekha)` draws `lekha.rows()` and `lekha.info` into the app's sections.  A change is `lekha.put(row)` or `lekha.remove(id)`; account settings are `lekha.update(patch)`.
- `chunk(row)` names the row's chunk.  `sort(a, b)` orders rows; by date, then id, by default.
- `snapshot(rows, info)` returns `{ columns, rows }`.  Settings downloads it as CSV and as JSON.
- `settings(lekha)` returns the app's own controls for the open account.  They sit in the account's card in Settings.
- `lekha.accounts()` and `lekha.rows(slug)` read across accounts, for a summary.
- `book: true` is for an app over the whole book.  No account is open and there is no picker; a change names its account, `lekha.put(row, slug)`.
- Each `<section id="…" data-tab="…">` in `<main>` is a tab.  Two to four, one word each.  Settings is added last.
- `lib/money.js` keeps exact amounts; `lib/dates.js` dates; `lib/ui.js` the parts.

## Sync

The repo is the truth; each device keeps a copy and the changes it has not sent.  A file is sent as the repo's rows with this device's changes applied.  If another device wrote first, this one reads again, applies the same changes to what it wrote, and retries.  Both survive unless they touched the same row; then the later writer stands.  Commits carry the device's name from Settings.

The remote is an interface: `files()`, `read(id)`, `write(path, text, message, id)`.  GitHub and a folder are its adapters, and the host is a transport, never the data model.  A server of your own would be a third.

## Connect

1. Make a private repo from the app's data template.
2. Make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for that repo only, with Contents read and write.
3. Settings, Sync: paste `owner/repo` and the token, then Connect.  Or, in Chrome, Edge, or Arc, choose the folder holding the accounts.
4. Share link sends the repo and token to another device, after `#`, so the token never reaches a server.  On iPhone, open the link in Safari and add it to the Home Screen.  The icon keeps the link.

Revoke the token when it is no longer needed.

## Test

```sh
node --test
python3 -m http.server -b 127.0.0.1
```
