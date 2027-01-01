/** The hills: where the map stays flat, how high and how steep it gets. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { type Settings, ZONES } from "./settings";
import { Stream } from "./stream";
import { heightAt } from "./terrain";
import { withSettings } from "./testing/testmap";
import { type City, type Island, SPOT, SPOT_STRIDE } from "./types";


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

describe("hills", () => {
  /** The highest spot of the map. The grid is too long to hand to Math.max at once. */
  const topOf = (city: City) => city.terrain.up.reduce((a, b) => Math.max(a, b), 0);
  const blocksOf = (island: Island) =>
    Array.from({ length: island.blocks.kind.length }, (_, b) => polyAt(island.blocks, b));

  test("downtown, water, the coast, bridges and the airport lie flat", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const city = cityOf(withSettings({ seed, hilliness: "hilly", "hill-height": 140 }));
      const up = (x: number, y: number) => heightAt(city.terrain, x, y);
      expect(topOf(city), seed).toBeGreaterThan(50);
      for (const island of city.islands) {
        for (const water of island.waters) {
          const s = new Stream(water);
          for (let i = 0; i < s.count; i++) expect(up(...s.spot(i, 0)), seed).toBeLessThan(0.5);
        }
        for (const line of [island.shore, island.city]) {
          for (let i = 0; i < line.length; i += 2) {
            expect(up(line[i] as number, line[i + 1] as number), seed).toBeLessThan(1);
          }
        }
        blocksOf(island).forEach((p, b) => {
          const zone = ZONES[island.blocks.kind[b] as number] as string;
          if (zone !== "downtown" && zone !== "airport") return;
          p.x.forEach((x, i) => {
            // The last street of downtown may climb a little.
            const most = zone === "downtown" ? 12 : 1.5;
            expect(up(x, p.y[i] as number), `${seed}: ${zone}`).toBeLessThan(most);
          });
        });
      }
      for (const { line } of city.bridges) {
        for (const i of [0, line.length - 3]) {
          expect(up(line[i] as number, line[i + 1] as number)).toBeLessThan(1);
        }
      }
    }
  });

  test("the higher the setting, the higher the hill, and flat is flat", () => {
    const top = (settings: Settings) =>
      topOf(cityOf(withSettings({ "island-count": 1, "hill-steepness": 100, ...settings })));
    expect(top({ hilliness: "none" })).toBe(0);
    expect(top({ hilliness: "one-hill", "hill-height": 0 })).toBe(0);
    const heights = [20, 60, 120].map((h) => top({ hilliness: "one-hill", "hill-height": h }));
    expect(heights[0]).toBeGreaterThan(8);
    expect(heights[1]).toBeGreaterThan((heights[0] as number) * 2);
    expect(heights[2]).toBeGreaterThan((heights[1] as number) * 1.8);
  });

  test("an island with a hill has a lookout near its top", () => {
    let seen = 0;
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const city = cityOf(withSettings({ seed, "island-count": 1, hilliness: "one-hill" }));
      const [island] = city.islands as [Island];
      const top = topOf(city);
      for (let s = 0; s < island.spotKind.length; s++) {
        const kind = island.spotKind[s];
        if (kind !== SPOT.observatory && kind !== SPOT.radiomast) continue;
        const at = (k: number) => island.spots[s * SPOT_STRIDE + k] as number;
        expect(heightAt(city.terrain, at(0), at(1)), seed).toBeGreaterThan(top * 0.6);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(2);
  });

  test("no slope is steeper than you ask for", () => {
    for (const steep of [12, 24]) {
      const { terrain } = cityOf(
        withSettings({ hilliness: "hilly", "hill-height": 140, "hill-steepness": steep }),
      );
      const { up, wide, cell } = terrain;
      let most = 0;
      for (let k = 1; k < up.length; k++) {
        if (k % wide > 0)
          most = Math.max(most, Math.abs((up[k] as number) - (up[k - 1] as number)));
      }
      // Rubbing out the creases can make a spot a bit steeper again.
      expect((most / cell) * 100).toBeLessThan(steep + 1);
      expect((most / cell) * 100).toBeGreaterThan(steep * 0.8);
    }
  });
});
