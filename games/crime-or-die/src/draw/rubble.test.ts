/** What lies on the floor where something broke: of what it was made, or ash when it burned. */
import { expect, test } from "vitest";
import type { Piece } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import { ASH, rubble } from "./room/broken";
import { Calls } from "./testcalls";

const SHOP = { key: "0:1:0", x: 0, y: 0, ux: 1, uy: 0, wide: 8, deep: 6, seed: 3 } as Unit;
const AT = { a0: 2, a1: 4, b0: 1, b1: 1.8, less: 0 };
const shelf = { ...AT, key: "shelf", kind: { name: "boards" } } as unknown as Piece;
const gate = { ...AT, key: "gate", kind: { name: "metal" }, gate: true } as unknown as Piece;

/** The colours of all that lies there. */
function lies(broken: Piece[], isAsh?: (p: Piece) => boolean): string[] {
  const s = new Calls();
  rubble(s, SHOP, broken, isAsh);
  const boxes = s.calls.filter((call) => call.startsWith("box "));
  return boxes.map((call) => JSON.stringify(JSON.parse(call.slice(4))[3]));
}
const ash = ASH.map((c) => JSON.stringify(c));

test("of a big door that went up or fell in nothing is left on the ground", () => {
  expect(lies([gate])).toEqual([]);
  expect(lies([gate], () => true)).toEqual([]);
  // What broke beside it does lie there.
  expect(lies([gate, shelf])).toEqual(lies([shelf]));
  expect(lies([shelf]).length).toBeGreaterThan(2);
});

test("what burned is ash on a black floor, and what only broke has the colour that it had", () => {
  const [floor, ...rest] = lies([shelf], () => true);
  expect(floor).toBe("[44,39,41]");
  expect(rest.length).toBe(lies([shelf]).length);
  expect(rest.filter((c) => !ash.includes(c))).toEqual([]);
  expect(lies([shelf], () => false)).toEqual(lies([shelf]));
  expect(lies([shelf]).filter((c) => ash.includes(c))).toEqual([]);
  // Each piece is asked for itself.
  const other = { ...shelf, key: "another" } as Piece;
  expect(lies([shelf, other], (p) => p === other)).toEqual([
    ...lies([shelf]),
    ...lies([other], () => true),
  ]);
});
