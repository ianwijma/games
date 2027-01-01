/** A second city with a downtown of its own, and a town out of the city. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { Ways } from "./network";
import { centroid } from "./poly";
import { type Settings, ZONES } from "./settings";
import { withSettings } from "./testing/testmap";
import { type City, type Island, ROAD } from "./types";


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

describe("towns and a second city", () => {
  const zone = (name: (typeof ZONES)[number]) => ZONES.indexOf(name);
  /** Groups of blocks of one zone that lie within `reach` metres of each other. */
  const groups = (island: Island, kind: number, reach: number): [number, number][][] => {
    const spots = [...island.blocks.kind.keys()]
      .filter((b) => island.blocks.kind[b] === kind)
      .map((b) => centroid(polyAt(island.blocks, b)));
    const out: [number, number][][] = [];
    while (spots.length > 0) {
      const own = [spots.pop() as [number, number]];
      for (const [x, y] of own) {
        for (let i = spots.length - 1; i >= 0; i--) {
          const [px, py] = spots[i] as [number, number];
          if (Math.hypot(px - x, py - y) < reach) own.push(...spots.splice(i, 1));
        }
      }
      out.push(own);
    }
    return out.filter((g) => g.length > 2);
  };

  test("a second city has a downtown of its own, far from the first one", () => {
    let seen = 0;
    for (const seed of ["a", "b", "c"]) {
      const [hub] = cityOf(withSettings({ seed, "more-centres": "city" })).islands;
      const downtowns = groups(hub as Island, zone("downtown"), 330);
      if (downtowns.length > 1) seen++;
      const alone = cityOf(withSettings({ seed, "more-centres": "none" })).islands[0];
      expect(groups(alone as Island, zone("downtown"), 330).length, seed).toBe(1);
    }
    expect(seen).toBeGreaterThan(1);
  });

  test("a town has a name on the map, and a highway joins it", () => {
    let towns = 0;
    for (const seed of ["a", "b", "c"]) {
      for (const island of cityOf(withSettings({ seed, "more-centres": "both" })).islands) {
        const own = island.labels.filter((l) => l.big).slice(1);
        const fast = new Ways(island.roads);
        for (const { x, y } of own) {
          towns++;
          let near = Infinity;
          for (let e = 0; e < island.roads.edges.length / 3; e++) {
            if (fast.road(e) !== ROAD.highway) continue;
            const k = island.roads.edges[e * 3] as number;
            near = Math.min(near, Math.hypot(fast.x(k) - x, fast.y(k) - y));
          }
          // The second one lies on a road out of the city.
          if (own[0]?.x === x) expect(near, `${seed}, ${island.name}`).toBeLessThan(1100);
        }
      }
    }
    expect(towns).toBeGreaterThan(5);
  });
});
