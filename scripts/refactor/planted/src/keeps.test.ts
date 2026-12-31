/** Only for `plant/town.test.mjs`, that runs this with many mistakes in `keeps.ts`. */
import { expect, test } from "vitest";
import { breaks, counts, ends, keeps } from "./keeps";

test("it forgets what was there before", () => {
  expect(keeps(5)).toBe(1);
});
test("it counts, and then it stops", () => {
  expect([0, 3].map(counts)).toEqual([0, 3]);
});
test("it leaves the process alone", () => {
  expect(breaks(1)).toBe(1);
});
test("it knows the last one", () => {
  expect([1, 2, 3].map(ends)).toEqual([false, true, false]);
});
