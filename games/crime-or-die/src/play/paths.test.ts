/** What is cut and gone on a land, by piece. How that goes to the others: `room/pathnews.test.ts`. */
import { expect, test } from "vitest";
import { SQUARE } from "../map/land";
import { Lands } from "../map/lands";
import { DOT, Paths } from "./paths";
import { WILD, way, wildMaker } from "./testwild";

const { middle } = WILD;
function wild() {
  const lands = new Lands();
  lands.join(WILD, wildMaker);
  return new Paths(lands);
}

test("what is cut is as wide as somebody says, and only there", () => {
  const paths = wild();
  const [x, y] = [middle.x + 301, middle.y - 77];
  expect(paths.isCut(x, y)).toBe(false);
  expect(paths.cut(x, y, 6)).toBe(true);
  let cut = 0;
  for (let dy = -9; dy <= 9; dy += DOT) {
    for (let dx = -9; dx <= 9; dx += DOT) {
      const far = Math.hypot(dx, dy);
      const isCut = paths.isCut(x + dx, y + dy);
      if (isCut) cut++;
      // A dot is 2 m wide, so at the edge it is one or the other.
      if (far < 3 - DOT) expect(isCut).toBe(true);
      if (far > 3 + DOT) expect(isCut).toBe(false);
    }
  }
  expect(cut).toBeGreaterThan(4);
});

test("a path has no gaps, also one that is narrower than a dot", () => {
  const paths = wild();
  const all = way(2000);
  for (const [x, y] of all) paths.cut(x, y, 0.5);
  for (const [x, y] of all) expect(paths.isCut(x, y)).toBe(true);
});

test("around the middle of a land it lies in four pieces, and each has its own part", () => {
  const paths = wild();
  paths.cut(middle.x, middle.y, 6);
  const all = [...paths.patches()].map(({ i, j }) => `${i},${j}`).sort();
  expect(all).toEqual(["-1,-1", "-1,0", "0,-1", "0,0"]);
  for (const [dx, dy] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    expect(paths.isCut(middle.x + dx, middle.y + dy)).toBe(true);
  }
});

test("only a cut that takes something away is told, and in the city there is nothing to cut", () => {
  const paths = wild();
  const told: number[][] = [];
  paths.onCut = (...cut) => told.push(cut);
  const [x, y] = [middle.x + 10, middle.y];
  expect(paths.cut(x, y, 3)).toBe(true);
  expect([paths.cut(x, y, 3), paths.cut(0, 0, 3)]).toEqual([false, false]);
  expect(told).toEqual([[x, y, 3]]);
  paths.clear();
  expect(paths.isCut(x, y)).toBe(false);
});

test("what is near comes with the closest piece first, and nothing further away than that", () => {
  const paths = wild();
  for (let d = -2000; d <= 2000; d += 50) paths.cut(middle.x + d, middle.y + 64, 3);
  const near = paths.near(middle.x + 64, middle.y + 64, 512);
  // Its own piece, and on each side all that begin within that distance: 64, 192, 320 and 448 m.
  expect(near.map(({ i }) => i)).toEqual([0, -1, 1, -2, 2, -3, 3, -4, 4]);
  expect(near.every(({ j }) => j === 0)).toBe(true);
  expect(paths.near(0, 0, 512)).toEqual([]);
});

test("what is gone on a land is kept by its piece. A ship that somebody takes there is for everybody", () => {
  const paths = wild();
  const [x, y] = [middle.x + SQUARE + 3, middle.y + 4];
  expect(paths.lose("thing:1", x, y)).toBe(true);
  for (const name of ["ferry:2", "field:ship:3", "back:field:ship:3", "yard:4"]) {
    expect(paths.lose(name, x, y), name).toBe(false);
  }
  expect(paths.lose("thing:5", 0, 0)).toBe(false);
  const all = [...paths.patches()].map(({ i, j, lost }) => ({ i, j, lost }));
  expect(all).toEqual([{ i: 1, j: 0, lost: [["thing:1", x, y]] }]);
});
