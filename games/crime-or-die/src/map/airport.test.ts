/** The kinds of airport, how big one is, and where its planes stand. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { holds } from "./poly";
import type { Settings } from "./settings";
import { withSettings } from "./testing/testmap";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  FIELD_STRIDE,
  type Island,
  SPORT,
  SPOT,
  SPOT_STRIDE,
} from "./types";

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

describe("the airport", () => {
  const fieldsOf = (city: City, sport: number) =>
    city.islands.flatMap((i) =>
      Array.from({ length: i.fields.length / FIELD_STRIDE }, (_, f) => [
        ...i.fields.slice(f * FIELD_STRIDE, (f + 1) * FIELD_STRIDE),
      ]).filter((f) => f[6] === sport),
    );

  const longest = (city: City): number =>
    Math.max(0, ...fieldsOf(city, SPORT.runway).map((f) => f[4] as number));
  const alone = { "island-count": 1, "islet-count": 0 };

  test("you can choose the kind: each has its own number of runways", () => {
    const kinds: [layout: string, km: number, runways: number][] = [
      ["airfield", 3, 1],
      ["strip", 5.5, 1],
      ["crossed", 5.5, 2],
      ["sea", 5.5, 1],
      ["hub", 8, 2],
      ["hub", 13, 4],
    ];
    for (const [layout, km, runways] of kinds) {
      const city = cityOf(withSettings({ ...alone, "airport-layout": layout, "hub-size": km }));
      expect(fieldsOf(city, SPORT.runway).length, `${layout}, ${km} km`).toBe(runways);
      // The one in the sea lies outside the city.
      const [island] = city.islands as [Island];
      const [x, y] = fieldsOf(city, SPORT.runway)[0] as [number, number];
      const slab = {
        x: Array.from(island.shoreKind, (_, i) => island.shore[i * 2] as number),
        y: Array.from(island.shoreKind, (_, i) => island.shore[i * 2 + 1] as number),
        tag: [],
      };
      expect(holds(slab, x, y), layout).toBe(layout !== "sea");
    }
  });

  test("the bigger the city, the bigger its airport, and you can make it bigger or smaller", () => {
    const sizes = [2, 4, 5.5, 9, 14].map((km) =>
      longest(cityOf(withSettings({ ...alone, "hub-size": km }))),
    );
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i], sizes.join()).toBeGreaterThan(sizes[i - 1] as number);
    }
    const strip = { ...alone, "airport-layout": "strip" };
    const [small, normal] = [70, 100].map((size) =>
      longest(cityOf(withSettings({ ...strip, "airport-size": size }))),
    ) as [number, number];
    expect(small).toBeLessThan(normal * 0.85);
  });

  test("parked planes never touch, and none stands in a building", () => {
    for (const layout of ["strip", "crossed", "sea", "hub"]) {
      const city = cityOf(
        withSettings({ ...alone, "airport-layout": layout, "hub-size": 8, "airport-life": 140 }),
      );
      const [island] = city.islands as [Island];
      const jets: [number, number][] = [];
      island.spotKind.forEach((kind, s) => {
        if (kind !== SPOT.jet) return;
        jets.push([
          island.spots[s * SPOT_STRIDE] as number,
          island.spots[s * SPOT_STRIDE + 1] as number,
        ]);
      });
      expect(jets.length, layout).toBeGreaterThan(5);
      jets.forEach(([x, y], i) => {
        for (const [px, py] of jets.slice(0, i)) {
          expect(Math.hypot(x - px, y - py), layout).toBeGreaterThan(36);
        }
        for (let b = 0; b < island.buildingKind.length; b++) {
          const at = (k: number) => island.buildings[b * BUILDING_STRIDE + k] as number;
          const [dx, dy] = [x - at(BUILDING.x), y - at(BUILDING.y)];
          const u = Math.abs(dx * at(BUILDING.ux) + dy * at(BUILDING.uy));
          const v = Math.abs(dy * at(BUILDING.ux) - dx * at(BUILDING.uy));
          const inside = u < at(BUILDING.width) / 2 + 8 && v < at(BUILDING.depth) / 2 + 8;
          expect(inside, `${layout}: a plane at ${x}, ${y}`).toBe(false);
        }
      });
    }
  });
});
