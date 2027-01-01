/** Oil on the sea: it gets wider, fire runs over it, and it burns out. */
import { describe, expect, test } from "vitest";
import type { Guest } from "../../play/guest";
import { flameOf, reachOf } from "../../play/slick";
import { MOST_PATCHES, type Oil, RUNS, STAYS, TRAIL } from "./rules";
import { paperSea } from "./testoil";

const DT = 1 / 60;
const [ANN, BOB] = [{ id: "ann" }, { id: "bob" }] as unknown as [Guest, Guest];
const none = () => paperSea().oil;
const runs = (oil: Oil, seconds: number, each?: (t: number) => void) => {
  for (let t = 0; t < seconds; t += DT) {
    oil.step(DT);
    each?.(t);
  }
};
/** A trail as a ship leaves it: `many` patches, so many metres apart. */
const trailOf = (many: number, apart = 5) => {
  const oil = none();
  for (let k = 0; k < many; k++) oil.spill(k * apart, 0, 4);
  return oil;
};
const idsOf = (oil: Oil) => oil.all.map((p) => p.id);
const litOf = (oil: Oil) => oil.all.map((p) => p.lit >= 0);

describe("oil on the sea", () => {
  test("a patch gets wider for a while, and is gone after some minutes", () => {
    const oil = none();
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
    const oil = none();
    oil.spill(0, 0, 4);
    oil.spill(30, 0, 4);
    runs(oil, 20);
    oil.light(0, 0, 1, null);
    runs(oil, 20);
    expect(litOf(oil)).toEqual([true, false]);
  });

  test("on a page the fire only goes where the owner's device says", () => {
    const oil = trailOf(3);
    oil.light(0, 0, 1, null);
    for (let t = 0; t < 5; t += DT) oil.step(DT, false);
    expect(litOf(oil)).toEqual([true, false, false]);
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

describe("one patch, to the centimetre", () => {
  test("comes out as somebody says, cold, new and of nobody", () => {
    const oil = none();
    const patch = oil.spill(3, -4, 5);
    expect(patch).toEqual({
      ...{ id: 1, stamp: 1, x: 3, y: -4, wide: 5, old: 0, lit: -1, burns: 50, by: null },
    });
    expect(oil.all).toEqual([patch]);
    expect(oil.spill(0, 0, 2, { lit: 0, burns: 9, by: ANN })).toMatchObject({
      ...{ id: 2, stamp: 2, lit: 0, burns: 9, by: ANN },
    });
  });

  test("is four tenths as wide at first, and as wide as it gets after 18 seconds", () => {
    const at = (old: number) => reachOf({ wide: 10, old });
    expect([at(0), at(9), at(18), at(100)]).toEqual([4, 7, 10, 10]);
  });

  test("its flames come up, stay, and go out in the last twelve seconds", () => {
    const at = (lit: number) => flameOf({ lit, burns: 50 });
    expect([at(-1), at(-0.01), at(0), at(0.8), at(1.5), at(38)]).toEqual([0, 0, 0.15, 0.65, 1, 1]);
    expect([at(44), at(50), at(60)]).toEqual([0.5, 0, 0]);
  });

  test("without fire it stays for four minutes, and with fire as long as it burns", () => {
    const oil = none();
    const [cold, burns] = [oil.spill(0, 0, 5), oil.spill(90, 0, 5, { lit: 0, burns: 300 })];
    // By eighths: those add up to whole seconds.
    const later = (n: number) => {
      for (let k = 0; k < n; k++) oil.step(1 / 8);
      return idsOf(oil);
    };
    expect(later(240 * 8 - 1)).toEqual([cold.id, burns.id]);
    expect([cold.old, cold.lit, burns.lit]).toEqual([239.875, -1, 239.875]);
    expect(later(1)).toEqual([burns.id]);
    expect(later(60 * 8 - 1)).toEqual([burns.id]);
    expect(later(1)).toEqual([]);
  });

  test("burns from the very first moment as fire, not as cold oil", () => {
    const oil = none();
    oil.spill(0, 0, 5, { lit: 0, old: 400, burns: 1 });
    oil.step(0.5);
    expect(oil.all).toHaveLength(1);
    oil.step(0.5);
    expect(oil.all).toHaveLength(0);
  });
});

describe("who asks what burns there", () => {
  const wide = (oil: Oil, x: number, y: number, lit = 0) => oil.spill(x, y, 10, { old: 18, lit });

  test("light: from the edge of the oil on, each patch once, and it says whether that did something", () => {
    const oil = none();
    const [a, b] = [wide(oil, 10, -20, -1), wide(oil, 10, -60, -1)];
    expect([oil.light(23.01, -20, 3, ANN), oil.light(10, -32.99 + 26, 3, ANN)]).toEqual([
      ...[false, false],
    ]);
    expect([a.lit, a.by, a.stamp]).toEqual([-1, null, 1]);
    expect(oil.light(22.99, -20, 3, ANN)).toBe(true);
    expect([a.lit, a.by, a.stamp, b.lit]).toEqual([0, ANN, 3, -1]);
    // It burns already: nobody takes that over, and it is no news.
    for (const lit of [0, 7]) {
      a.lit = lit;
      expect(oil.light(10, -20, 3, BOB)).toBe(false);
      expect([a.lit, a.by, a.stamp]).toEqual([lit, ANN, 3]);
    }
    // Something big lights more than one of them.
    a.lit = -1;
    expect(oil.light(10, -40, 10.01, BOB)).toBe(true);
    expect([a.lit, b.lit, a.by, b.by]).toEqual([0, 0, BOB, BOB]);
    expect([a.stamp, b.stamp]).toEqual([4, 5]);
  });

  test("fireAt: in nine tenths of a patch that burns, and the first one of two", () => {
    const oil = none();
    expect(oil.fireAt(0, 0)).toBeNull();
    const [cold, a, b] = [wide(oil, 30, 40, -1), wide(oil, 30, 40), wide(oil, 30, 42)];
    expect([oil.fireAt(38.99, 40), oil.fireAt(30, 31.01), oil.fireAt(30, 30.99)]).toEqual([
      ...[a, a, null],
    ]);
    expect([oil.fireAt(30, 50.99), oil.fireAt(39.01, 42), oil.fireAt(30, 51.01)]).toEqual([
      ...[b, null, null],
    ]);
    expect([oil.fireAt(40.99, 40, 2), oil.fireAt(41.01, 40, 2)]).toEqual([a, null]);
    a.lit = -1;
    b.lit = -1;
    expect(oil.fireAt(30, 40)).toBeNull();
    cold.lit = 0;
    expect(oil.fireAt(30, 40)).toBe(cold);
  });

  test("closest: the one whose edge is closest, whether it burns or not", () => {
    const oil = none();
    expect(oil.closest(0, 0)).toBeNull();
    const small = oil.spill(20, -10, 2, { old: 18 });
    const big = wide(oil, 40, -10);
    expect(oil.closest(20, -5)).toEqual({ patch: small, off: 3 });
    expect(oil.closest(27, -10)).toEqual({ patch: big, off: 3 });
    expect(oil.closest(40, -10)).toEqual({ patch: big, off: -10 });
    expect(oil.closest(20, 20)).toEqual({ patch: big, off: Math.hypot(20, 30) - 10 });
    // Of two that are as far the first one.
    const same = oil.spill(20, -10, 2, { old: 18 });
    expect(oil.closest(20, -5)?.patch).toBe(small);
    expect(same.id).toBe(3);
  });
});

describe("how the fire runs", () => {
  const pair = (apart: number, more = {}) => {
    const oil = none();
    oil.spill(0, 50, 4, { old: 18, lit: 0, by: ANN });
    oil.spill(0, 50 + apart, 4, { old: 18, ...more });
    return oil;
  };

  test("over two and a half metres of water, and no further", () => {
    for (const [apart, goes] of [
      [10.49, true],
      [10.51, false],
    ] as const) {
      const oil = pair(apart);
      runs(oil, 5);
      expect(litOf(oil)).toEqual([true, goes]);
    }
  });

  test("eleven metres a second, from the middle of the one to that of the other", () => {
    const oil = pair(8.25);
    // That takes 0.75 seconds.
    for (let k = 0; k < 5; k++) oil.step(1 / 8);
    expect(litOf(oil)).toEqual([true, false]);
    oil.step(1 / 8);
    expect(litOf(oil)).toEqual([true, true]);
    // It is of who lit the first one, and everybody has to hear of it.
    expect(oil.all[1]).toMatchObject({ lit: 0, by: ANN, stamp: 3 });
    oil.step(1 / 8);
    expect(oil.all.map((p) => p.stamp)).toEqual([1, 3]);
    expect(oil.all[1]?.lit).toBe(1 / 8);
  });

  test("cold oil lights nothing", () => {
    const oil = pair(5);
    Object.assign(oil.all[0] as object, { lit: -1 });
    runs(oil, 5);
    expect(litOf(oil)).toEqual([false, false]);
  });
});

describe("the numbers of a patch, and too many of them", () => {
  test("they go on from 65535 to 1, and never to one that is there", () => {
    const oil = none();
    Object.assign(oil, { made: 65533, stamps: 65533 });
    const [a, b] = [oil.spill(0, 0, 1), oil.spill(0, 0, 1)];
    expect([a, b].map((p) => [p.id, p.stamp])).toEqual([
      [65534, 65534],
      [65535, 65535],
    ]);
    const c = oil.spill(0, 0, 1);
    expect([c.id, c.stamp]).toEqual([1, 1]);
    Object.assign(oil, { made: 65533 });
    expect(oil.spill(0, 0, 1).id).toBe(2);
  });

  const full = (lit: (k: number) => number) => {
    const oil = none();
    for (let k = 0; k < MOST_PATCHES; k++) oil.spill(k * 100, 0, 4, { lit: lit(k) });
    return oil;
  };

  test("when nothing burns the oldest one goes", () => {
    const oil = full(() => -1);
    oil.spill(0, 9, 4);
    expect(idsOf(oil)).toEqual(Array.from({ length: MOST_PATCHES }, (_, k) => k + 2));
  });

  test("when it burns, the one that burnt longest, if its fire went on for sure", () => {
    const oil = full((k) => [5.5, 7, 9, 8][k] ?? -1);
    oil.spill(0, 9, 4);
    expect(idsOf(oil).slice(0, 4)).toEqual([1, 2, 4, 5]);
    oil.spill(0, 9, 4);
    expect(idsOf(oil).slice(0, 4)).toEqual([1, 2, 5, 6]);
    expect(oil.all).toHaveLength(MOST_PATCHES);
  });

  test("a fire that only just began waits, until there are three tenths too many", () => {
    const oil = full((k) => (k === 3 ? 0 : k === 4 ? 5 : -1));
    for (let k = MOST_PATCHES; k < 72; k++) oil.spill(0, 9, 4);
    expect(oil.all).toHaveLength(72);
    // 72 is less than 72.8, and 73 is not.
    oil.spill(0, 9, 4);
    expect([oil.all.length, oil.all[0]?.id]).toEqual([72, 2]);
    // Also one that burns since this very moment.
    const other = full((k) => (k === 3 ? 0 : -1));
    other.spill(0, 9, 4);
    expect(other.all).toHaveLength(MOST_PATCHES + 1);
  });
});
