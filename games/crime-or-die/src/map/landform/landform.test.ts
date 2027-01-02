/** The coast and the rivers of a land of any size. What the jungle makes of them: `jungle/jungle.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { type Coast, coastOf, inlandAt, SHALLOW } from "./coast";
import { CELLS, cellAt, netOf } from "./net";
import { offRiver, type Rivers, riversOf } from "./rivers";

vi.setConfig({ testTimeout: 60_000 });

/** From the smallest land of the atlas to its continent: metres from side to side, with the sea round it. */
const WIDE = [12_000, 16_800, 57_000, 130_000, 460_000];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
interface Made {
  name: string;
  wide: number;
  coast: Coast;
  shores: Float64Array[];
  rivers: Rivers;
}
const all = WIDE.flatMap((wide) =>
  SEEDS.map((seed): Made => {
    const { coast, shores } = coastOf(seed, netOf(wide));
    return {
      name: `${wide / 1000} km, seed ${seed}`,
      ...{ wide, coast, shores, rivers: riversOf(seed, coast) },
    };
  }),
);
/** Metres between two points of a list with so many numbers for each. */
const long = (list: Float64Array, a: number, b: number) =>
  Math.hypot(
    (list[b] as number) - (list[a] as number),
    (list[b + 1] as number) - (list[a + 1] as number),
  );

describe("a land of any size", () => {
  test("has its coast well inside of the net, with room for shallow water and open sea behind it", () => {
    for (const { name, wide, coast } of all) {
      const { points } = coast;
      let most = 0;
      for (let k = 0; k < points.length; k += 2) {
        most = Math.max(most, Math.hypot(points[k] as number, points[k + 1] as number));
      }
      expect(most + SHALLOW + 60, name).toBeLessThan(wide / 2);
      // And it fills that net: nobody gets a rock in place of a continent.
      expect(most, name).toBeGreaterThan(wide * 0.33);
    }
  });

  test("has a coast in pieces that are short from close by, and not more of them than it needs", () => {
    for (const { name, coast } of all) {
      const { points, next } = coast;
      let sum = 0;
      for (let k = 0; k < next.length; k++) sum += long(points, k * 2, (next[k] as number) * 2);
      expect(sum / next.length, name).toBeLessThan(45);
      expect(next.length, name).toBeLessThan(160_000);
    }
  });

  test("knows at every spot on which side of the water line it is", () => {
    for (const { name, wide, coast, shores } of all.filter((_, k) => k % 4 === 0)) {
      for (let k = 0; k < 150; k++) {
        const [x, y] = [
          (((k * 7919) % 9973) / 9973 - 0.5) * wide * 0.98,
          (((k * 104_729) % 9967) / 9967 - 0.5) * wide * 0.98,
        ];
        let isLand = false;
        for (const shore of shores) {
          for (let i = 0, j = shore.length - 2; i < shore.length; j = i, i += 2) {
            const [ax, ay] = [shore[i] as number, shore[i + 1] as number];
            const [bx, by] = [shore[j] as number, shore[j + 1] as number];
            if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isLand = !isLand;
          }
        }
        expect(inlandAt(coast, x, y) > 0, `${name}, ${x} ${y}`).toBe(isLand);
      }
    }
  });
});

describe("its rivers", () => {
  test("all end in the sea or in another one, also on a continent", () => {
    for (const { name, coast, rivers } of all) {
      const { points, starts } = rivers;
      expect(starts.length, name).toBeGreaterThan(5);
      const known = new Set<string>();
      for (let r = 0; r + 1 < starts.length; r++) {
        const [k, end] = [starts[r] as number, starts[r + 1] as number];
        const [x, y] = [points[k * 3] as number, points[k * 3 + 1] as number];
        expect(inlandAt(coast, x, y) < 0 || known.has(`${x} ${y}`), `${name}, river ${r}`).toBe(
          true,
        );
        for (let n = k; n < end; n++) known.add(`${points[n * 3]} ${points[n * 3 + 1]}`);
      }
    }
  });

  test("are wider on a larger land, and never a sea", () => {
    const widest = WIDE.map((wide) =>
      Math.max(
        ...all
          .filter((m) => m.wide === wide)
          .map(({ rivers: { starts, points } }) => points[(starts[0] as number) * 3 + 5] as number),
      ),
    );
    expect(widest).toEqual([...widest].sort((a, b) => a - b));
    expect(widest[0]).toBeGreaterThan(35);
    expect(widest.at(-1)).toBeLessThan(400);
  });

  test("have no corners: a piece is short, and a spot in the middle of it is in the water", () => {
    for (const { name, rivers } of all) {
      const { points, starts } = rivers;
      // Between two rivers there is no piece. And the first one of a river can go straight out to sea, to the middle of a cell.
      const isEnd = new Set([...starts].flatMap((s) => [s - 1, s]));
      for (let k = 0; k + 1 < points.length / 3; k += 7) {
        if (isEnd.has(k)) continue;
        expect(long(points, k * 3, k * 3 + 3), name).toBeLessThan(420);
        const at = (n: number) =>
          ((points[k * 3 + n] as number) + (points[k * 3 + 3 + n] as number)) / 2;
        expect(offRiver(rivers, at(0), at(1)), name).toBeLessThan(0);
      }
    }
  });
});

test("the net has the same number of cells for every size, and no spot of a land is next to it", () => {
  for (const wide of WIDE) {
    const net = netOf(wide);
    expect(net.cell * CELLS).toBeCloseTo(wide, 6);
    expect(cellAt(net, -wide / 2 + 0.01, -wide / 2 + 0.01)).toBe(0);
    expect(cellAt(net, wide / 2 - 0.01, wide / 2 - 0.01)).toBe(CELLS * CELLS - 1);
    expect(cellAt(net, wide / 2 + 0.01, 0)).toBe(-1);
  }
});
