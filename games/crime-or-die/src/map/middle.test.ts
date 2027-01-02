/** From where a list counts that is made again for every picture. Why: see `middle.ts`. */
import { describe, expect, test } from "vitest";
import { GRAIN, HOME, middleNear } from "./middle";

/** Places all over the world, on both sides of every border. */
const ALL = [-20_000_000, -302_400, -41_000, -33_600, -100, 0, 8399, 25_201, 33_601, 50_000, 1e6];

describe("the middle that is close to a place", () => {
  test("is that of the city for all of the city, and everything stays as it was", () => {
    for (const x of [-33_600, -5000, 0, 33_600]) {
      for (const y of [-33_600, 7, 33_600]) expect(middleNear(x, y)).toBe(HOME);
    }
  });

  test("lies on whole steps, and so close by that 32 bits are always within a millimetre", () => {
    for (const x of ALL) {
      for (const y of ALL) {
        const m = middleNear(x, y);
        expect([m.x % GRAIN === 0, m.y % GRAIN === 0]).toEqual([true, true]);
        if (m === HOME) continue;
        for (const [v, from] of [
          [x + 0.3, m.x],
          [y + 0.7, m.y],
        ] as const) {
          expect(Math.abs(v - from)).toBeLessThanOrEqual(8401);
          expect(Math.abs(Math.fround(v - from) + from - v)).toBeLessThan(0.001);
        }
      }
    }
  });

  test("is never minus nothing, or two of the same would not be equal", () => {
    expect(middleNear(302_400, -10)).toEqual({ x: 302_400, y: 0 });
  });
});
