import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../lib/store.js";
import { sync } from "../lib/sync.js";
import { memoryKv, memoryRepo } from "../lib/testing.js";
import { done, pending, snapshot } from "./list.js";

const item = (id, text, rest = {}) => ({ id, date: "2026-11-28", text, done: false, ...rest });

test("items are added, edited, struck, and removed, and two devices agree", async () => {
  const repo = memoryRepo();
  const [phone, laptop] = [await createStore(memoryKv()), await createStore(memoryKv())];
  await phone.put("sample", item("milk", "Milk"));
  await phone.put("sample", item("bread", "Bread"));
  await sync(phone, repo);
  await sync(laptop, repo);
  await laptop.put("sample", item("milk", "Milk, two litres"));
  await laptop.put("sample", item("bread", "Bread", { done: true }));
  await phone.put("sample", item("tea", "Tea"));
  await phone.remove("sample", "tea");
  await sync(laptop, repo);
  await sync(phone, repo);
  await sync(laptop, repo);

  for (const store of [phone, laptop]) {
    const rows = store.rows("sample");
    assert.deepEqual(pending(rows).map((i) => i.text), ["Milk, two litres"]);
    assert.deepEqual(done(rows).map((i) => i.text), ["Bread"]);
    assert.deepEqual(snapshot(rows).columns, ["id", "date", "text", "done"]);
  }
});
