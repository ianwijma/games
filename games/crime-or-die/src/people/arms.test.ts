/**
 * The list of weapons: that it holds together where the compiler cannot say so. What each weapon is and does is pinned in `weapons.test.ts`
 * of `play`, `shops`, `draw`, `sound` and `designer`.
 */
import { expect, test } from "vitest";
import { ARMS } from "./arms";

test("every weapon is there once", () => {
  expect(new Set(ARMS.map(({ id }) => id)).size).toBe(ARMS.length);
});

test("what flies has a word for that which no other weapon has, and it is not that of a bullet or a flame", () => {
  const words = ARMS.flatMap(({ gun }) => (gun?.flies ? [gun.shot] : []));
  expect(words.filter((word, k) => words.indexOf(word) !== k)).toEqual([]);
  expect(words.filter((word) => word === "bullets" || word === "flame")).toEqual([]);
});
