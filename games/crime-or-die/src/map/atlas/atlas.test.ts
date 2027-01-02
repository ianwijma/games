/** Where the lands of a world lie, and how big they are. */
import { describe, expect, test } from "vitest";
import { GRAIN } from "../middle";
import { atlasOf, type Box, MOST, type Placed, SMALLEST } from "./atlas";

const box = (x0: number, y0: number, x1: number, y1: number): Box => ({ x0, y0, x1, y1 });
/** From one small island to more than the map maker can make, and some that lie oddly. And where the jungle lies beside each. */
const CITIES = [
  ...[1250, 5200, 21_000].map((half) => box(-half, -half * 0.8, half, half * 0.8)),
  // Tall, all in the north, all in the south-east, and with its sides right on the grid.
  box(-2000, -30_000, 3000, 26_000),
  box(-4000, -52_000, 4000, -38_000),
  box(9000, 12_000, 21_000, 40_000),
  box(-GRAIN * 5, -GRAIN * 40, GRAIN * 5, GRAIN * 40),
].map((city) => {
  const x = Math.ceil((city.x1 + 2500 + 8170) / GRAIN) * GRAIN;
  return { city, jungle: box(x - 8380, -8380, x + 8380, 8380) };
});
const SEEDS = Array.from({ length: 200 }, (_, k) => k * 7919 + 1);
const worlds = CITIES.flatMap(({ city, jungle }) =>
  SEEDS.map((seed) => ({ seed, city, jungle, all: atlasOf(seed, city, [jungle]) })),
);
const apart = (a: Placed, b: Placed) =>
  Math.hypot(a.middle.x - b.middle.x, a.middle.y - b.middle.y) - a.reach - b.reach;
/** Metres from a land to a box. */
const toBox = ({ middle: { x, y }, reach }: Placed, b: Box) =>
  Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)) - reach;

describe("the atlas", () => {
  test("has no two lands over each other, and none over the city or its jungle", () => {
    for (const { seed, city, jungle, all } of worlds) {
      all.forEach((a, k) => {
        for (const b of all.slice(k + 1)) {
          // Squares can touch, so their circles can too.
          expect(apart(a, b), `seed ${seed}: ${a.name} and ${b.name}`).toBeGreaterThanOrEqual(0);
        }
        expect(
          Math.min(toBox(a, city), toBox(a, jungle)),
          `seed ${seed}: ${a.name}`,
        ).toBeGreaterThan(500);
      });
    }
  });

  test("is the same for the same seed, and another one for another", () => {
    const [{ city, jungle } = { city: box(0, 0, 0, 0), jungle: box(0, 0, 0, 0) }] = CITIES;
    expect(atlasOf(4821, city, [jungle])).toEqual(atlasOf(4821, city, [jungle]));
    expect(atlasOf(4821, city, [jungle])).not.toEqual(atlasOf(4822, city, [jungle]));
  });

  test("has every middle on the grid of middles, within the distance that a place in a save may have", () => {
    for (const { all } of worlds) {
      for (const { middle, reach } of all) {
        expect([Math.abs(middle.x % GRAIN), Math.abs(middle.y % GRAIN)]).toEqual([0, 0]);
        expect(Math.hypot(middle.x, middle.y) + reach).toBeLessThan(19_000_000);
      }
    }
  });

  test("gives every world one of about 50 km close to the city, and a continent of about 400", () => {
    for (const { seed, city, all } of worlds) {
      const wide = all.map(({ reach }) => reach * 2);
      expect(wide.filter((w) => w > 400_000 && w < 540_000).length, `seed ${seed}`).toBe(1);
      const some = all.filter(({ reach }) => reach > 25_000 && reach < 33_600);
      expect(Math.min(...some.map((p) => toBox(p, city)))).toBeLessThan(7000);
    }
  });

  test("has lands of every size, tens of them, and never more than it may have", () => {
    const many = worlds.map(({ all }) => all.length);
    expect(Math.max(...many)).toBe(MOST);
    expect(Math.min(...many)).toBeGreaterThan(12);
    const middle = [...many].sort((a, b) => a - b)[many.length / 2] as number;
    expect(middle).toBeGreaterThan(24);
    for (let side = SMALLEST; side <= SMALLEST * 32; side *= 2) {
      const own = worlds.flatMap(({ all }) =>
        all.filter(({ reach }) => reach * 2 <= side && reach * 2 > side * 0.7),
      );
      expect(own.length, `${side}`).toBeGreaterThan(100);
    }
    const kinds = new Set(worlds.flatMap(({ all }) => all.map(({ kind }) => kind)));
    expect([...kinds].sort()).toEqual(["jungle", "wild"]);
  });

  test("gives each of them a name of its own, and the closest one comes first", () => {
    for (const { all } of worlds) {
      expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
      const away = all.map(({ middle, reach }) => Math.hypot(middle.x, middle.y) - reach);
      expect(away.map((a, k) => k === 0 || a >= (away[k - 1] as number) - 1e-6)).not.toContain(
        false,
      );
    }
  });
});
