/** The map of every preset, with all of it where it belongs. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { baysOf } from "./beaches";
import { makeCity } from "./generate";
import { pavementOf, polyAt } from "./lots";
import { area, holds, inset } from "./poly";
import { PRESETS } from "./presets";
import type { Settings } from "./settings";
import { small, withSettings } from "./testing/testmap";
import { BUILDING, BUILDING_STRIDE, type City, type Island } from "./types";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

/** How many buildings stick out of the lot they stand on. */
function strays(city: City): number {
  let bad = 0;
  for (const island of city.islands) {
    const lands = Array.from({ length: island.lots.kind.length }, (_, i) => polyAt(island.lots, i));
    island.lotBuilding.forEach((b, lot) => {
      if (b < 0) return;
      const at = (k: number) => island.buildings[b * BUILDING_STRIDE + k] as number;
      const p = lands[lot] as ReturnType<typeof polyAt>;
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        const u = (sx * at(BUILDING.width)) / 2;
        const v = (sy * at(BUILDING.depth)) / 2;
        const x = at(BUILDING.x) + u * at(BUILDING.ux) - v * at(BUILDING.uy);
        const y = at(BUILDING.y) + u * at(BUILDING.uy) + v * at(BUILDING.ux);
        // Lots can have dents, so: inside the outline, or within half a metre of it.
        let inside = false;
        let near = Infinity;
        for (let i = 0, j = p.x.length - 1; i < p.x.length; j = i++) {
          const [ax, ay] = [p.x[j] as number, p.y[j] as number];
          const [bx, by] = [p.x[i] as number, p.y[i] as number];
          if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
          const len = (bx - ax) ** 2 + (by - ay) ** 2;
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len));
          near = Math.min(near, Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y));
        }
        if (!inside && near > 0.5) {
          bad++;
          return;
        }
      }
    });
  }
  return bad;
}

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
  test("no building leaves its lot, and lots stay off the pavement", () => {
    const city = cityOf(small);
    expect(strays(city)).toBe(0);
    for (const island of city.islands) {
      for (let b = 0; b < island.blocks.kind.length; b++) {
        const kerb = polyAt(island.blocks, b);
        expect(area(kerb)).toBeGreaterThan(0);
        expect(area(inset(kerb, (t) => pavementOf(t, city.pavement)))).toBeLessThanOrEqual(
          area(kerb),
        );
      }
    }
  });

  /** How many points of the blocks lie outside the city. */
  const overEdge = (city: City): number => {
    let over = 0;
    for (const island of city.islands) {
      // One without a bridge has no coast road: its land runs right up to the edge.
      if (island.far) continue;
      const slab = { x: [] as number[], y: [] as number[], tag: [] as number[] };
      for (let i = 0; i < island.city.length; i += 2) {
        slab.x.push(island.city[i] as number);
        slab.y.push(island.city[i + 1] as number);
      }
      const { xy } = island.blocks;
      for (let i = 0; i < xy.length; i += 2) {
        if (!holds(slab, xy[i] as number, xy[i + 1] as number)) over++;
      }
    }
    return over;
  };

  // One test for all of it: a preset takes long to make, so each is made once. In three parts, which
  // can run side by side.
  test.each([0, 1, 2])(
    "every preset makes a city, with all of it where it belongs: part %i",
    (part) => {
      for (const p of PRESETS.filter((_, i) => i % 3 === part)) {
        const city = cityOf(withSettings(p.settings));
        const buildings = city.islands.reduce((n, i) => n + i.buildingKind.length, 0);
        expect(buildings, p.name).toBeGreaterThan(500);
        // One corner of one building in ten thousand can stick out by a hand.
        expect(strays(city), `${p.name}: buildings outside their lot`).toBeLessThan(2);
        expect(overEdge(city), `${p.name}: blocks over the edge of the city`).toBe(0);
        // The road stays on land, and sand and rock fit between road and water.
        let narrow = Infinity;
        let tooWide = 0;
        for (const i of city.islands) {
          for (let k = 0; k < i.shoreKind.length; k++) {
            const at = (a: Float32Array, o: number) => a[k * 2 + o] as number;
            const wide = Math.hypot(at(i.shore, 0) - at(i.city, 0), at(i.shore, 1) - at(i.city, 1));
            narrow = Math.min(narrow, wide);
            tooWide = Math.max(tooWide, (i.sand[k] as number) + (i.rock[k] as number) - wide);
          }
        }
        expect(narrow, `${p.name}: metres between road and water`).toBeGreaterThan(0.4);
        expect(tooWide, `${p.name}: metres of beach on the road`).toBeLessThan(1);
      }
    },
    60_000,
  );

  test("islands do not touch, up to thirty of them", () => {
    const city = cityOf({ ...small, "island-count": 30, "road-bend": 0 });
    for (const a of city.islands) {
      for (const b of city.islands) {
        if (a.index >= b.index) continue;
        const reach = (i: Island, tx: number, ty: number) => {
          let far = 0;
          const d = Math.hypot(tx - i.x, ty - i.y);
          for (let k = 0; k < i.shore.length; k += 2) {
            const x = (i.shore[k] as number) - i.x;
            const y = (i.shore[k + 1] as number) - i.y;
            far = Math.max(far, (x * (tx - i.x) + y * (ty - i.y)) / d);
          }
          return far;
        };
        // Not exact for odd shapes, so it only checks the direct line between the centres.
        const apart = Math.hypot(a.x - b.x, a.y - b.y);
        expect(apart).toBeGreaterThan((reach(a, b.x, b.y) + reach(b, a.x, a.y)) * 0.75);
      }
    }
  });
});

// The other tests of the beaches are in `play/beaches.test.ts`. This one is here for the cities: they are made already.
describe("which beach lies where", () => {
  test("a city with five beaches has every kind, and any city with a beach has one with towels", () => {
    for (const { name, settings } of PRESETS) {
      const made = cityOf(withSettings(settings));
      // Those of an island without a bridge do not count.
      const own = baysOf(made).filter((b) => !made.islands[b.island]?.far);
      const kinds = new Set(own.map((b) => b.kind));
      if (own.length > 0) expect(kinds.has("towels"), name).toBe(true);
      if (own.length >= 5) expect(kinds.size, name).toBe(4);
    }
  }, 180_000);
});
