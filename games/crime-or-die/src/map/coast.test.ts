/** The coast: the strip along the water, its beach, its harbour and its quays. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { centroid, holds } from "./poly";
import { defaults, type Settings } from "./settings";
import { Stream } from "./stream";
import { joined, withSettings } from "./testing/testmap";
import { type City, type Island, PATH, SHORE } from "./types";


// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

const cities = new Map<string, City>();
/** A city with the same settings is made once for this file. A test that has to make its own uses `makeCity`. */
function cityOf(settings: Settings): City {
  const key = JSON.stringify(settings);
  const city = cities.get(key) ?? makeCity(settings);
  cities.set(key, city);
  return city;
}
// The next test file runs in the same process.
afterAll(() => cities.clear());

describe("the coast", () => {
  test("the strip along the water differs in width, and every kind of shore is there", () => {
    const [island] = cityOf(withSettings({ "island-count": 1 })).islands as [Island];
    const wide = Array.from(island.shoreKind, (_, k) =>
      Math.hypot(
        (island.shore[k * 2] as number) - (island.city[k * 2] as number),
        (island.shore[k * 2 + 1] as number) - (island.city[k * 2 + 1] as number),
      ),
    ).sort((a, b) => a - b);
    const part = (t: number) => wide[Math.floor(t * (wide.length - 1))] as number;
    expect(part(0.95)).toBeGreaterThan(part(0.05) * 5);
    const city = cityOf(withSettings({ "island-count": 4 }));
    const kinds = new Set(city.islands.flatMap((i) => [...i.shoreKind]));
    for (const kind of Object.values(SHORE)) expect(kinds).toContain(kind);
  });

  test("a share of 0 leaves out the harbour and the beach", () => {
    const city = cityOf(withSettings({ "harbour-coast": 0, "beach-coast": 0, "islet-count": 0 }));
    const kinds = new Set(city.islands.flatMap((i) => [...i.shoreKind]));
    expect(kinds).not.toContain(SHORE.quay);
    expect(kinds).not.toContain(SHORE.sand);
  });

  test("the harbour and the beach lie on the side you choose", () => {
    const city = cityOf(
      withSettings({ "harbour-side": "south", "beach-side": "east", "islet-count": 0 }),
    );
    // Those without a bridge have no harbour: a ferry comes in on the side of the city.
    for (const i of city.islands.filter((o) => !o.far)) {
      const middle = (kind: number, axis: number) => {
        const own = [...i.shoreKind.keys()].filter((k) => i.shoreKind[k] === kind);
        const sum = own.reduce((s, k) => s + (i.shore[k * 2 + axis] as number), 0);
        return sum / own.length - (axis === 0 ? i.x : i.y);
      };
      expect(middle(SHORE.quay, 1)).toBeGreaterThan(200);
      expect(middle(SHORE.sand, 0)).toBeGreaterThan(200);
    }
  });

  test("a quay is straight", () => {
    const city = cityOf(defaults());
    for (const i of city.islands) {
      const n = i.shoreKind.length;
      for (const [a, b] of i.quays) {
        const at = (k: number) => [i.shore[(k % n) * 2], i.shore[(k % n) * 2 + 1]] as number[];
        const [ax, ay] = at(a) as [number, number];
        const [bx, by] = at(b) as [number, number];
        const long = Math.hypot(bx - ax, by - ay);
        for (let k = a; k % n !== b; k++) {
          const [x, y] = at(k) as [number, number];
          const off = ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / long;
          expect(Math.abs(off)).toBeLessThan(0.1);
        }
      }
    }
  });

  test("the ground of the port stops before the road", () => {
    const grounds: number[] = [PATH.lot, PATH.dirt, PATH.soil, PATH.quay, PATH.coal, PATH.ore];
    for (const seed of ["a", "b"]) {
      const city = cityOf(withSettings({ seed, "harbour-coast": 40 }));
      for (const i of city.islands) {
        const road = {
          x: Array.from(i.shoreKind, (_, k) => i.city[k * 2] as number),
          y: Array.from(i.shoreKind, (_, k) => i.city[k * 2 + 1] as number),
          tag: [],
        };
        for (let p = 0; p < i.shorePaths; p++) {
          if (!grounds.includes(i.paths.kind[p] as number)) continue;
          const [x, y] = centroid(polyAt(i.paths, p));
          const wet = i.waters.some((w) => {
            const s = new Stream(w);
            return Array.from({ length: s.count }, (_, k) => s.spot(k, 0)).some(
              ([sx, sy]) => Math.hypot(sx - x, sy - y) < 160,
            );
          });
          if (!wet) expect(holds(road, x, y), `${seed}: ${x}, ${y}`).toBe(false);
        }
      }
    }
  });

  test("islands in a row lie in a row", () => {
    const row = { "island-layout": "row", "island-row-direction": 90, "islet-count": 0 };
    const islands = joined(cityOf(withSettings({ ...row, "island-count": 3 })));
    const xs = islands.map((i) => i.x);
    const ys = islands.map((i) => i.y);
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect(spread(ys)).toBeGreaterThan(spread(xs) * 3);
    // The main island is the one in the middle.
    expect([...ys].sort((a, b) => a - b)[1]).toBe(ys[0]);
  });
});
