// The example: a list.  Each item is a row; its date is the day it was added.

export const pending = (rows) => rows.filter((item) => !item.done);
export const done = (rows) => rows.filter((item) => item.done);

export function snapshot(rows) {
  return {
    columns: ["id", "date", "text", "done"],
    rows: rows.map(({ id, date, text, done }) => ({ id, date, text, done })),
  };
}
