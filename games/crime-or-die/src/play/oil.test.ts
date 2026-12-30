/** Oil on the sea: it gets wider, fire runs over it, and it burns out. */
import { describe, expect, test } from "vitest";
import { flameOf, MOST_PATCHES, Oil, RUNS, reachOf, STAYS, TRAIL } from "./oil";

const DT = 1 / 60;
const runs = (oil: Oil, seconds: number, each?: (t: number) => void) => {
  for (let t = 0; t < seconds; t += DT) {
    oil.step(DT);
    each?.(t);
  }
};
/** A trail as a ship leaves it: `many` patches, so many metres apart. */
const trailOf = (many: number, apart = 5) => {
  const oil = new Oil();
  for (let k = 0; k < many; k++) oil.spill(k * apart, 0, 4);
  return oil;
};

describe("oil on the sea", () => {
  test("a patch gets wider for a while, and is gone after some minutes", () => {
    const oil = new Oil();
    const patch = oil.spill(0, 0, 5);
    const first = reachOf(patch);
    runs(oil, 30);
    expect(reachOf(patch)).toBeGreaterThan(first * 2);
    expect(reachOf(patch)).toBeCloseTo(5);
    expect(flameOf(patch)).toBe(0);
    runs(oil, STAYS - 29);
    expect(oil.all).toHaveLength(0);
  });

  test("only what is close enough lights it, and then it burns there and nowhere else", () => {
    const oil = trailOf(1);
    runs(oil, 20);
    expect(oil.light(20, 0, 3, null)).toBe(false);
    expect(oil.fireAt(0, 0)).toBeNull();
    expect(oil.light(6, 0, 3, null)).toBe(true);
    runs(oil, 2);
    expect(oil.fireAt(0, 0)).not.toBeNull();
    expect(oil.fireAt(9, 0)).toBeNull();
    runs(oil, TRAIL);
    expect(oil.all).toHaveLength(0);
  });

  test("fire runs along a trail, as fast as it should", () => {
    const oil = trailOf(20);
    runs(oil, 5);
    oil.light(0, 0, 1, null);
    let took = 0;
    runs(oil, 20, (t) => {
      if (took === 0 && oil.all.every((p) => p.lit >= 0)) took = t;
    });
    const metres = 19 * 5;
    expect(took).toBeGreaterThan((metres / RUNS) * 0.9);
    expect(took).toBeLessThan((metres / RUNS) * 1.6);
  });

  test("it does not jump over open water", () => {
    const oil = new Oil();
    oil.spill(0, 0, 4);
    oil.spill(30, 0, 4);
    runs(oil, 20);
    oil.light(0, 0, 1, null);
    runs(oil, 20);
    expect(oil.all.map((p) => p.lit >= 0)).toEqual([true, false]);
  });

  test("on a page the fire only goes where the owner's device says", () => {
    const oil = trailOf(3);
    oil.light(0, 0, 1, null);
    for (let t = 0; t < 5; t += DT) oil.step(DT, false);
    expect(oil.all.map((p) => p.lit >= 0)).toEqual([true, false, false]);
  });

  test("there is never too much of it, and still no gap in a trail that burns", () => {
    const oil = trailOf(MOST_PATCHES + 20);
    expect(oil.all).toHaveLength(MOST_PATCHES);
    expect(new Set(oil.all.map((p) => p.id)).size).toBe(MOST_PATCHES);
    // A ship sails on while the fire comes after it.
    oil.light(oil.all[0]?.x ?? 0, 0, 1, null);
    let next = MOST_PATCHES + 20;
    let most = 0;
    for (let t = 0; t < 60; t += DT) {
      oil.step(DT);
      if (Math.floor(t + DT) > Math.floor(t)) oil.spill(next++ * 5, 0, 4);
      most = Math.max(most, oil.all.length);
    }
    expect(most).toBeLessThan(MOST_PATCHES * 1.3 + 2);
    expect(oil.all.at(-2)?.lit).toBeGreaterThanOrEqual(0);
  });
});
