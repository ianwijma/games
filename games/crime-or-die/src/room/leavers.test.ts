/** Who really went out of the safehouse, and who only seems to for a moment. */
import { expect, test } from "vitest";
import { Leavers } from "./leavers";

/** Looks so many times, and gives back whether they were out at the last one. */
function looks(l: Leavers, inside: boolean | null, times: number, id = "ann"): boolean {
  let out = false;
  for (let k = 0; k < times; k++) out = l.look(id, inside);
  return out;
}

test("whoever was inside and goes out is out within a moment", () => {
  const l = new Leavers();
  expect(looks(l, true, 60)).toBe(false);
  expect(looks(l, false, 1)).toBe(false);
  expect(looks(l, false, 10)).toBe(true);
});

test("on their way in nobody went out, however often their page says something else first", () => {
  const l = new Leavers();
  // Where they stood yesterday, nothing for a while, before the door, and then inside.
  expect(looks(l, true, 6)).toBe(false);
  expect(looks(l, null, 200)).toBe(false);
  expect(looks(l, false, 40)).toBe(false);
  expect(looks(l, true, 300)).toBe(false);
  expect(looks(l, false, 10)).toBe(true);
});

test("who never was inside counts after ten seconds, or the day would never begin", () => {
  const l = new Leavers();
  expect(looks(l, false, 290)).toBe(false);
  expect(looks(l, false, 20)).toBe(true);
});

test("the next morning everybody is inside again, and one does not count for the other", () => {
  const l = new Leavers();
  looks(l, true, 60);
  looks(l, true, 60, "bo");
  expect(looks(l, false, 10)).toBe(true);
  expect(looks(l, true, 1, "bo")).toBe(false);
  l.clear();
  expect(looks(l, false, 10)).toBe(false);
});
