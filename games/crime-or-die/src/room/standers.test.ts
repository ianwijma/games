/** Standing on NEXT DAY by day says that the day can end, and walking over it does not (feedback 278). */
import { expect, test } from "vitest";
import { STAYS, Standers } from "./standers";

/** Looks ten times a second for so many seconds. Gives back everything that was said. */
function looks(all: Standers, from: number, seconds: number, at: (t: number) => number | null) {
  const said: boolean[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const x = at(t);
    const news = all.look("ann", x === null ? null : { x, y: 0 }, from + t);
    if (news !== null) said.push(news);
  }
  return said;
}

test("who walks over it says nothing", () => {
  expect(looks(new Standers(), 100, 9, (t) => (t < 8 ? t * 1.5 : null))).toEqual([]);
});

test("who stands there for a moment says yes, once", () => {
  const all = new Standers();
  expect(looks(all, 100, STAYS - 0.3, () => 4)).toEqual([]);
  expect(looks(all, 100 + STAYS, 5, () => 4)).toEqual([true]);
});

test("and takes it back by walking off it, but not by turning round on it", () => {
  const all = new Standers();
  expect(looks(all, 100, 5, () => 4)).toEqual([true]);
  expect(looks(all, 105, 2, (t) => 4 + t)).toEqual([]);
  expect(looks(all, 107, 1, () => null)).toEqual([false]);
  expect(looks(all, 108, 1, () => null)).toEqual([]);
});

test("another day begins with nobody on it", () => {
  const all = new Standers();
  looks(all, 100, 5, () => 4);
  all.clear();
  expect(looks(all, 105, 1, () => null)).toEqual([]);
});
