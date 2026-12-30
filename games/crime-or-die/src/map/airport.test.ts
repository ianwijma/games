/** The kinds of airport, the hills and the farmland. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { finish } from "./bites";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { holds } from "./poly";
import { type Settings, ZONES } from "./settings";
import { Stream } from "./stream";
import { heightAt } from "./terrain";
import { withSettings } from "./testing/testmap";
import { measure, thingsOnLot } from "./things";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  FIELD_STRIDE,
  type Island,
  PARK,
  PATH,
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

describe("farmland", () => {
  const COUNTRY = ZONES.indexOf("countryside");
  const land = {
    "countryside-share": 30,
    hilliness: "none",
    "island-count": 1,
    "district-themes": 0,
    "downtown-place": "centre",
    "more-centres": "none",
  };
  const farmsOf = (settings: Settings) => {
    const [island] = cityOf(withSettings({ ...land, ...settings })).islands as [Island];
    const lots = [...island.lots.kind.keys()].filter((l) => island.lotPark[l] === PARK.farmland);
    const houses = island.buildingZone.filter((z) => z === COUNTRY).length;
    return { island, lots, houses };
  };

  test("big open fields have next to no houses, many small farms do", () => {
    const small = farmsOf({ farmland: "small" });
    expect(small.lots.length).toBe(0);
    for (const farmland of ["open", "hedges", "strips"]) {
      const { lots, houses } = farmsOf({ farmland });
      expect(lots.length, farmland).toBeGreaterThan(6);
      expect(houses, farmland).toBeLessThan(small.houses / 2);
      expect(farmsOf({ farmland, farms: 0 }).houses, farmland).toBe(0);
    }
  });

  test("fields stay on their block, and rows of every style differ", () => {
    const seen = new Set<string>();
    for (const farmland of ["open", "hedges", "strips", "fruit"]) {
      const { island, lots } = farmsOf({ farmland });
      const kinds = new Set<number>();
      for (const l of lots) {
        const p = polyAt(island.lots, l);
        const from = island.lotPaths[l * 2] as number;
        for (let i = from; i < (island.lotPaths[l * 2 + 1] as number); i++) {
          kinds.add(island.paths.kind[i] as number);
          const q = polyAt(island.paths, i);
          expect(q.tag.every((t) => t === 0)).toBe(true);
          // The verge along the road stays free, so no corner comes near the edge of the block.
          q.x.forEach((x, k) => {
            expect(holds(p, x, q.y[k] as number), farmland).toBe(true);
          });
        }
      }
      seen.add([...kinds].sort((a, b) => a - b).join());
      if (farmland === "fruit") {
        expect(kinds).toContain(PATH.vines);
        expect(kinds).toContain(PATH.orchard);
      }
    }
    expect(seen.size).toBe(4);
  });
});

describe("loose trees", () => {
  test("none stands outside its lot, also where a block bends round the airport", () => {
    const city = cityOf(
      withSettings({ "countryside-share": 30, hilliness: "none", "island-count": 1 }),
    );
    const totals = measure(city.islands);
    let seen = 0;
    city.islands.forEach((island, n) => {
      for (let l = 0; l < island.lots.kind.length; l++) {
        if (island.lotPark[l] === PARK.none) continue;
        const p = polyAt(island.lots, l);
        const plant = thingsOnLot(city, totals, n, l, (_, x, y) => {
          seen++;
          expect(holds(p, x, y), `a tree at ${x}, ${y}`).toBe(true);
        });
        finish(plant);
      }
    });
    expect(seen).toBeGreaterThan(1000);
  });
});
