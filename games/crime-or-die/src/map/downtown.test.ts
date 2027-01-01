/** Where the bridges come into the city, and where downtown lies. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { area, centroid, holds } from "./poly";
import { type Settings, ZONES } from "./settings";
import { withSettings } from "./testing/testmap";
import type { City, Island } from "./types";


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

describe("the city", () => {
  test("behind every bridge the road goes straight on into the city", () => {
    for (const plan of ["loop-and-spokes", "shore-ring", "cross", "coastal-trunk", "riverside"]) {
      for (const seed of ["a", "b"]) {
        const city = cityOf(withSettings({ "main-road-plan": plan, seed }));
        const blocks = city.islands.flatMap((i) =>
          Array.from({ length: i.blocks.kind.length }, (_, b) => polyAt(i.blocks, b)),
        );
        expect(city.bridges.length).toBeGreaterThan(3);
        for (const { line } of city.bridges) {
          const n = line.length;
          for (const [a, b] of [
            [0, 3],
            [n - 3, n - 6],
          ] as const) {
            const [x, y] = [line[a] as number, line[a + 1] as number];
            const dx = x - (line[b] as number);
            const dy = y - (line[b + 1] as number);
            const len = Math.hypot(dx, dy);
            for (const deep of [5, 30, 60]) {
              const [px, py] = [x + (dx / len) * deep, y + (dy / len) * deep];
              expect(
                blocks.some((p) => holds(p, px, py)),
                `${plan} ${seed}: a block ${deep} m behind the bridge at ${x}, ${y}`,
              ).toBe(false);
            }
          }
        }
      }
    }
  });

  test("downtown lies where you ask for it, with no farmland round it", () => {
    const [LAND, CITY] = [ZONES.indexOf("countryside"), ZONES.indexOf("downtown")];
    /** Where downtown and the land lie, from the middle of the island, in halves of its size. */
    const places = (settings: Settings) => {
      const [island] = cityOf(withSettings({ "island-count": 1, "islet-count": 0, ...settings }))
        .islands as [Island];
      const span = (o: 0 | 1) => {
        const list = [...island.shore].filter((_, i) => i % 2 === o);
        return [Math.min(...list), Math.max(...list)] as const;
      };
      const [[x0, x1], [y0, y1]] = [span(0), span(1)];
      const middle = (zone: number) => {
        let [sx, sy, sum] = [0, 0, 0];
        island.blocks.kind.forEach((k, b) => {
          if (k !== zone) return;
          const p = polyAt(island.blocks, b);
          const [cx, cy] = centroid(p);
          const a = area(p);
          [sx, sy, sum] = [sx + cx * a, sy + cy * a, sum + a];
        });
        return [
          (sx / sum - (x0 + x1) / 2) / ((x1 - x0) / 2),
          (sy / sum - (y0 + y1) / 2) / ((y1 - y0) / 2),
        ] as const;
      };
      return { city: middle(CITY), land: middle(LAND) };
    };
    for (const seed of ["a", "b"]) {
      const at = (place: string) =>
        places({ seed, "downtown-place": place, "more-centres": "none" });
      expect(at("north").city[1], `${seed} top`).toBeLessThan(-0.25);
      expect(at("south").city[1], `${seed} bottom`).toBeGreaterThan(0.25);
      expect(at("west").city[0], `${seed} left`).toBeLessThan(-0.25);
      expect(at("east").city[0], `${seed} right`).toBeGreaterThan(0.25);
      const { city } = at("centre");
      expect(Math.hypot(...city), `${seed} centre`).toBeLessThan(0.35);
      // The land lies far away from it, never round it.
      for (const place of ["north", "south", "harbour"]) {
        const { city: town, land } = at(place);
        const far = Math.hypot(land[0] - town[0], land[1] - town[1]);
        expect(far, `${seed} land, ${place}`).toBeGreaterThan(0.6);
      }
    }
  });
});
