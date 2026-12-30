/** Every bet is worth exactly what it costs, at every moment. And what the words claim about chances is true. */
import { describe, expect, test } from "vitest";
import {
  atLeast,
  becomes,
  chanceOn,
  dieField,
  eyesOn,
  FIELDS,
  gives,
  guessPart,
  SAME,
  SMALL,
  sumOf,
  totalField,
  totalOn,
  waysOf,
} from "./sicbo";

const EYES = [1, 2, 3, 4, 5, 6];
const all = Array.from({ length: FIELDS }, (_, k) => k);

describe("open up", () => {
  test("a dollar on any field is worth exactly a dollar before the first die", () => {
    for (const field of all) expect(chanceOn(field, []).worth).toBeCloseTo(1, 12);
  });
  test("and after every die it is worth on average what it was before it", () => {
    for (const field of all) {
      for (const open of [[], ...EYES.map((a) => [a])]) {
        const next = EYES.map((n) => chanceOn(field, [...open, n]).worth);
        expect(sumOf(next) / 6).toBeCloseTo(chanceOn(field, open).worth, 12);
      }
    }
  });
  test("three the same is nothing special for small and big", () => {
    expect(gives(SMALL, [3, 3, 3])).toBe(2);
    expect(chanceOn(SMALL, []).part).toBe(0.5);
  });
  test("a field knows what it is about", () => {
    expect([3, 10, 18].map((n) => totalOn(totalField(n)))).toEqual([3, 10, 18]);
    expect(EYES.map((n) => eyesOn(dieField(n)))).toEqual(EYES);
    expect(all.filter((f) => totalOn(f) !== null)).toHaveLength(16);
    expect(totalOn(SAME) ?? eyesOn(SAME)).toBeNull();
  });
  test("says what your money becomes, and when it cannot come any more", () => {
    expect(becomes(SMALL, [], 100)).toBe(200);
    expect(becomes(totalField(10), [], 100)).toBeCloseTo(800);
    expect(becomes(totalField(3), [], 100)).toBeCloseTo(21600);
    expect(becomes(SMALL, [6], 100)).toBeCloseTo(600);
    expect(chanceOn(totalField(4), [6]).worth).toBe(0);
    expect(becomes(totalField(4), [6], 100)).toBe(0);
    // With two open, the six totals that are left are all as likely.
    expect(becomes(totalField(12), [6, 5], 100)).toBeCloseTo(600);
  });
});

test("how likely it is that there is so much", () => {
  expect(atLeast(3, [])).toBe(1);
  expect(atLeast(13, [])).toBeCloseTo(56 / 216);
  expect(atLeast(13, [5])).toBeCloseTo(15 / 36);
  expect(waysOf(10)).toBe(27);
});
test("higher and lower, and the same counts for both", () => {
  expect(guessPart(true, 10, [])).toBeCloseTo(135 / 216);
  expect(guessPart(true, 11, []) + guessPart(false, 11, [])).toBeCloseTo(1 + 27 / 216);
  expect(guessPart(false, 18, [6, 6])).toBe(1);
});
