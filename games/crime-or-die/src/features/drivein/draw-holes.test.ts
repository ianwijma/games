/** What is broken in the front of a shop, for who is on the street. */
import { expect, test } from "vitest";
import { Solids } from "../../draw/solids";
import type { Piece } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { drawHoles } from "./draw-holes";

const SHOP = { key: "0:1:0", x: 0, y: 0, ux: 1, uy: 0, wide: 8, deep: 6, seed: 3 } as Unit;
const AT = { a0: 2, a1: 4, b0: 0, b1: 0.2 };
const wall = { ...AT, key: "wall", kind: { name: "brick" }, wall: true, outer: true, less: 0 };
const pane = { ...wall, pane: "front" };
const sizeOf = (unit: Unit, broken: object[]) => {
  const s = new Solids();
  drawHoles(s, unit, broken as Piece[]);
  return s.out.size + s.tips.size;
};

test("a window that is out is a dark hole, but not that of a mall: those are on no street", () => {
  const mall = { ...SHOP, mall: { level: 0 } } as unknown as Unit;
  expect(sizeOf(SHOP, [pane])).toBeGreaterThan(0);
  expect(sizeOf(mall, [pane])).toBe(0);
  // Somebody drove through its wall: that is seen.
  expect(sizeOf(mall, [wall])).toBeGreaterThan(0);
  // What stands in there is not.
  expect(sizeOf(SHOP, [{ ...wall, outer: false }])).toBe(0);
});
