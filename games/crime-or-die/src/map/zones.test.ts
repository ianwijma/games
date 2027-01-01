/** The land of a city: its zones, lots, alleys, parks, farmland and trees, and how a shape is cut along a line. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { finish } from "./bites";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { area, centroid, holds, type Poly, split } from "./poly";
import { defaults, type Settings, ZONES } from "./settings";
import { bigOnes, small, withSettings } from "./testing/testmap";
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

describe("the city", () => {
  test("every zone is there, close to its share", () => {
    const city = cityOf(defaults());
    for (const island of bigOnes(city)) {
      const land = new Array(ZONES.length).fill(0);
      let total = 0;
      for (let b = 0; b < island.blocks.kind.length; b++) {
        const a = area(polyAt(island.blocks, b));
        land[island.blocks.kind[b] as number] += a;
        total += a;
      }
      ZONES.forEach((zone, z) => {
        // Only the main island has an airport, and only an island without a bridge is ultra rich.
        const isElsewhere = zone === "ultra-rich" || (zone === "airport" && island.index > 0);
        if (isElsewhere) expect(land[z]).toBe(0);
        else expect(land[z], `${zone} on ${island.name}`).toBeGreaterThan(0);
      });
      const industry = (land[ZONES.indexOf("industry")] / total) * 100;
      expect(industry).toBeGreaterThan(6);
      expect(industry).toBeLessThan(22);
    }
  });

  test("zones run into each other along their borders, as much as you ask for", () => {
    const kinds = (mixing: number) =>
      cityOf({ ...small, "zone-mixing": mixing, "pocket-parks": 0 }).islands.flatMap((i) => [
        ...i.blocks.kind,
      ]);
    const [none, some, all] = [kinds(0), kinds(35), kinds(100)] as [number[], number[], number[]];
    const moved = (list: number[]) => list.filter((k, i) => k !== none[i]).length;
    expect(some.length).toBe(none.length);
    expect(moved(some)).toBeGreaterThan(5);
    expect(moved(all)).toBeGreaterThan(moved(some) * 1.5);
    expect(moved(all)).toBeLessThan(none.length / 2);
  });

  test("no land gets lost: the city is blocks and roads, with no big empty patches", () => {
    for (const roughness of [0, 4, 20]) {
      const city = cityOf({ ...defaults(), "coast-roughness": roughness });
      for (const island of bigOnes(city)) {
        let slab = 0;
        for (let i = 0, j = island.city.length - 2; i < island.city.length; j = i, i += 2) {
          const [ax, ay] = [island.city[j] as number, island.city[j + 1] as number];
          const [bx, by] = [island.city[i] as number, island.city[i + 1] as number];
          slab += (ax * by - bx * ay) / 2;
        }
        let blocks = 0;
        for (let b = 0; b < island.blocks.kind.length; b++)
          blocks += area(polyAt(island.blocks, b));
        expect(blocks / slab, `${island.name}, roughness ${roughness}`).toBeGreaterThan(0.74);
        expect(blocks / slab, `${island.name}, roughness ${roughness}`).toBeLessThan(0.95);
      }
    }
  });

  test("nearly every lot that should have a building has one", () => {
    // Some themes ask for more open lots than their zone.
    const city = cityOf(withSettings({ "island-count": 1, "district-themes": 0 }));
    const island = city.islands[0] as Island;
    ZONES.forEach((zone, z) => {
      if (zone === "parks") return;
      let lots = 0;
      let built = 0;
      island.lots.kind.forEach((kind, i) => {
        if (kind !== z) return;
        lots++;
        if ((island.lotBuilding[i] as number) >= 0) built++;
      });
      const empty = defaults()[`${zone}-empty-lots`] as number;
      // A handful of lots says nothing about the odds.
      if (lots < 60) return;
      expect(built / lots, zone).toBeGreaterThan(0.88 * (1 - empty / 100) - 0.05);
    });
  });

  test("alleys run both ways, and no building stands in an alley or a court", () => {
    const city = cityOf(withSettings({ "island-count": 1, "downtown-courts": 60 }));
    const island = city.islands[0] as Island;
    let alleys = 0;
    let blocked = 0;
    for (let i = 0; i < island.paths.kind.length; i++) {
      if (island.paths.kind[i] !== PATH.alley) continue;
      alleys++;
      const [x, y] = centroid(polyAt(island.paths, i));
      for (let b = 0; b < island.buildingKind.length; b++) {
        const at = (k: number) => island.buildings[b * BUILDING_STRIDE + k] as number;
        const dx = x - at(BUILDING.x);
        const dy = y - at(BUILDING.y);
        const u = Math.abs(dx * at(BUILDING.ux) + dy * at(BUILDING.uy));
        const v = Math.abs(dy * at(BUILDING.ux) - dx * at(BUILDING.uy));
        if (u < at(BUILDING.width) / 2 - 0.3 && v < at(BUILDING.depth) / 2 - 0.3) blocked++;
      }
    }
    expect(alleys).toBeGreaterThan(100);
    expect(blocked).toBe(0);
    const kinds = new Set(island.spotKind);
    for (const kind of [SPOT.tent, SPOT.fire, SPOT.hatch]) expect(kinds).toContain(kind);
  });

  test("all three kinds of park are there, with fields that stay inside", () => {
    const city = cityOf(withSettings({ "parks-share": 14 }));
    const parks = new Set(city.islands.flatMap((i) => [...i.lotPark]));
    for (const kind of [PARK.sports, PARK.walking, PARK.forest]) expect(parks).toContain(kind);
    const sports = new Set<number>();
    for (const island of city.islands) {
      const lands = [...island.lotPark.keys()]
        .filter((l) => island.lotPark[l] === PARK.sports)
        .map((l) => polyAt(island.lots, l));
      for (let f = 0; f < island.fields.length; f += FIELD_STRIDE) {
        const [x, y, ux, uy, w, d, sport] = island.fields.slice(f, f + FIELD_STRIDE) as unknown as [
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ];
        // Car parks, tennis and volleyball lie elsewhere.
        if (sport > SPORT.basketball) continue;
        sports.add(sport);
        // A street court lies on an open lot, not in a park.
        const park = lands.some((p) => holds(p, x, y));
        if (!park) continue;
        for (const [s, t] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          const px = x + (s * w * ux) / 2 - (t * d * uy) / 2;
          const py = y + (s * w * uy) / 2 + (t * d * ux) / 2;
          expect(lands.some((p) => holds(p, px, py))).toBe(true);
        }
      }
    }
    expect(sports.size).toBe(3);
  });

  /** The fields of every sports park, as numbers: x, y, ux, uy, width, depth, sport. */
  const sportsParks = (settings: Settings): { size: number; fields: number[][] }[] => {
    const only = { "walking-parks": 0, "forest-parks": 0, "parks-share": 16 };
    const city = cityOf(withSettings({ ...only, ...settings }));
    return bigOnes(city).flatMap((island) => {
      const fields = Array.from({ length: island.fields.length / FIELD_STRIDE }, (_, f) => [
        ...island.fields.slice(f * FIELD_STRIDE, (f + 1) * FIELD_STRIDE),
      ]);
      return [...island.lotPark.keys()]
        .filter((l) => island.lotPark[l] === PARK.sports)
        .map((l) => {
          const p = polyAt(island.lots, l);
          return {
            size: area(p),
            // The car park lies by the street, away from the fields.
            fields: fields.filter(
              (f) => f[6] !== SPORT.parking && holds(p, f[0] as number, f[1] as number),
            ),
          };
        });
    });
  };
  const count = (fields: number[][], sport: number) => fields.filter((f) => f[6] === sport).length;

  test("a sports park has as many fields of a sport as the settings say", () => {
    const parks = sportsParks({
      "football-fields": 100,
      "football-fields-min": 1,
      "football-fields-max": 1,
      "baseball-fields": 100,
      "baseball-fields-min": 0,
      "baseball-fields-max": 2,
      "basketball-courts-max": 0,
      "tennis-courts": 0,
    });
    expect(parks.length).toBeGreaterThan(10);
    for (const { size, fields } of parks) {
      expect(count(fields, SPORT.football)).toBeLessThanOrEqual(1);
      expect(count(fields, SPORT.baseball)).toBeLessThanOrEqual(2);
      expect(count(fields, SPORT.basketball) + count(fields, SPORT.tennis)).toBe(0);
      if (size > 50_000) expect(count(fields, SPORT.football)).toBe(1);
    }
    const four = { "football-fields": 100, "football-fields-min": 4, "football-fields-max": 4 };
    const big = sportsParks({ ...four, "sports-park-grass": 0 }).filter((p) => p.size > 90_000);
    expect(big.length).toBeGreaterThan(0);
    // A long narrow park or one with a slanted side can have less room than its size says.
    const counts = big.map((p) => count(p.fields, SPORT.football));
    expect(Math.max(...counts)).toBe(4);
    expect(counts.filter((n) => n === 4).length / counts.length).toBeGreaterThan(0.7);
  });

  test("the fields of one park lie square to each other, close together, and never overlap", () => {
    for (const { fields } of sportsParks({ "sports-park-grass": 10, "football-fields-max": 6 })) {
      const [first] = fields;
      if (!first) continue;
      const [, , ux, uy] = first as [number, number, number, number];
      const boxes = fields
        // A football field lies inside its running track: the two are one thing.
        .filter((f) => !fields.some((g) => g[6] === SPORT.track && g !== f && g[0] === f[0]))
        .map(([x, y, dx, dy, w, d]) => {
          const along = Math.abs((dx as number) * ux + (dy as number) * uy);
          expect(Math.min(along, Math.abs(along - 1))).toBeLessThan(0.01);
          const [a, b] = along > 0.5 ? [w, d] : [d, w];
          const u = (x as number) * ux + (y as number) * uy;
          const v = (y as number) * ux - (x as number) * uy;
          return [u, v, (a as number) / 2, (b as number) / 2] as const;
        });
      boxes.forEach(([u, v, a, b], i) => {
        const gaps = boxes
          .filter((_, k) => k !== i)
          .map(([u2, v2, a2, b2]) =>
            Math.max(Math.abs(u - u2) - a - a2, Math.abs(v - v2) - b - b2),
          );
        for (const gap of gaps) expect(gap).toBeGreaterThan(0.9);
        if (gaps.length > 0) expect(Math.min(...gaps)).toBeLessThan(60);
      });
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

describe("cutting shapes along a line", () => {
  const box: Poly = { x: [0, 100, 100, 0], y: [0, 0, 100, 100], tag: [1, 2, 3, 4] };
  const along = (x: number[], y: number[]) => ({
    x,
    y,
    left: x.map(() => 7),
    right: x.map(() => 8),
  });

  test("the pieces fill the shape, and remember which side they lie on", () => {
    const pieces = split(box, along([-10, 40, 60, 110], [50, 50, 70, 70]));
    expect(pieces.length).toBe(2);
    expect(pieces.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(10_000, 3);
    for (const p of pieces) expect(area(p)).toBeGreaterThan(0);
    // y runs down, so what lies below the line is on its (-dy, dx) side.
    const below = pieces.find((p) => holds(p, 50, 95)) as Poly;
    const above = pieces.find((p) => holds(p, 50, 5)) as Poly;
    expect(below.tag).toContain(7);
    expect(above.tag).toContain(8);
    expect(below.tag).not.toContain(8);
  });

  test("a line that ends inside cuts nothing, one that leaves and comes back cuts twice", () => {
    expect(split(box, along([-10, 50], [50, 50]))).toEqual([box]);
    const twice = split(
      box,
      along([-10, 50, 50, 150, 150, 50, 50, -10], [20, 20, 30, 30, 70, 70, 80, 80]),
    );
    expect(twice.length).toBe(3);
    expect(twice.reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(10_000, 3);
  });

  test("it does not matter when the line goes through a corner", () => {
    const pieces = split(box, along([-10, 110], [-10, 110]));
    expect(pieces.length).toBe(2);
    for (const p of pieces) expect(area(p)).toBeCloseTo(5000, 3);
  });
});
