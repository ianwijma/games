/** What goes over the line about a casino, byte by byte: who watches somebody, behind which doors they are not welcome, and their table. */
import { expect, test } from "vitest";
import type { TableView } from "../../casino/table";
import { type Near, NearReader, NearWriter } from "../../room/wire/near";
import { BARRED, TABLE, WATCHED } from "./wire";

/** The bytes of one part, as numbers. And what comes out of them on a page that knew something else before. */
function sends<K extends "watched" | "barred" | "table">(
  part: {
    pack(w: NearWriter, near: Pick<Near, K>): void;
    read(r: NearReader, near: Pick<Near, K>): void;
  },
  near: Pick<Near, K>,
  before: Pick<Near, K>,
) {
  const w = new NearWriter(9999);
  part.pack(w, near);
  const text = w.text();
  const r = new NearReader(text);
  const out = { ...before };
  part.read(r, out);
  expect(r.left).toBe(0);
  return { bytes: Array.from(atob(text), (c) => c.charCodeAt(0)), out };
}

test("who watches them is one byte, and two in a casino", () => {
  const none = { nerves: 0, blind: false, card: null, told: false } as const;
  const was = { watched: { nerves: 1, blind: true, card: 9, told: true } } as const;
  const both = (watched: Near["watched"]) => {
    const { bytes, out } = sends(WATCHED, { watched }, was);
    expect(out).toEqual({ watched });
    return bytes;
  };
  expect(both(null)).toEqual([0]);
  expect(both(none)).toEqual([1, 0]);
  expect(both({ ...none, blind: true })).toEqual([3, 0]);
  expect(both({ ...none, told: true })).toEqual([5, 0]);
  expect([1, 2].map((nerves) => both({ ...none, nerves: nerves as 1 | 2 }))).toEqual([
    ...[
      [9, 0],
      [17, 0],
    ],
  ]);
  // No table, a table where nothing is hidden now, and the first and the last card.
  expect([-1, 0, 51].map((card) => both({ ...none, card })[1])).toEqual([1, 2, 53]);
  expect(both({ nerves: 2, blind: true, card: 12, told: true })).toEqual([23, 14]);
});
test("more nerves than there are, from a message that somebody made up, are the most", () => {
  const out = { watched: null } as Pick<Near, "watched">;
  const w = new NearWriter(9999);
  w.u8(1 | (3 << 3));
  w.u8(0);
  WATCHED.read(new NearReader(w.text()), out);
  expect(out.watched?.nerves).toBe(2);
});
test("the doors that stay shut are a number each", () => {
  const was = { barred: [7] };
  expect(sends(BARRED, { barred: [] }, was)).toEqual({ bytes: [0], out: { barred: [] } });
  expect(sends(BARRED, { barred: [258, 4_000_000_000] }, was)).toEqual({
    bytes: [2, ...[0, 0, 1, 2], ...[238, 107, 40, 0]],
    out: { barred: [258, 4_000_000_000] },
  });
  const many = Array.from({ length: 255 }, (_, k) => k);
  expect(sends(BARRED, { barred: many }, was).out).toEqual({ barred: many });
});
test("a table goes along as it is, in the order of its fields, and no table is nothing", () => {
  const was = { table: { game: "one" } as unknown as TableView };
  const table = { game: "two", b: 1, a: [null, "x"] } as unknown as TableView;
  const { bytes, out } = sends(TABLE, { table }, was);
  expect(String.fromCharCode(...bytes.slice(2))).toBe('{"game":"two","b":1,"a":[null,"x"]}');
  expect(out).toEqual({ table });
  expect(sends(TABLE, { table: null }, was)).toEqual({ bytes: [0, 0], out: { table: null } });
});
