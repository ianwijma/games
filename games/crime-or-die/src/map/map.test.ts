/** The map: its numbers, its link, what is in a city, and how much of it differs. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { indexPatches, thingPatch } from "../draw/meshes";
import { finish } from "./bites";
import { partCodesOf } from "./code";
import { DESIGNS, LANDMARK } from "./designs";
import { makeCity } from "./generate";
import { toPath } from "./lineends";
import { fromQuery, renewed, toQuery } from "./link";
import { polyAt } from "./lots";
import { MANSIONS } from "./mansiondesigns";
import pins from "./map.json";
import { atan2, cos, sin } from "./num";
import { area, centroid, holds, type Poly, split } from "./poly";
import { PRESETS } from "./presets";
import {
  AIRPORT,
  ALL_SETTINGS,
  defaults,
  type NumberSetting,
  type Settings,
  ZONES,
} from "./settings";
import { bigOnes, joined, small, withSettings } from "./testing/testmap";
import { pinsIn, WRITES } from "./testpins";
import { measure, THINGS, thingsOnBlock, thingsOnLot } from "./things";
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

declare global {
  interface ImportMeta {
    /** Filled in by the test runner (Vite). */
    glob: (files: string[], options: object) => Record<string, string>;
  }
}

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

describe("numbers", () => {
  test("the map maker only uses maths that is the same in every browser", () => {
    // The folders in here too: a big file of the map has its parts in one.
    const files = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    expect(Object.keys(files).length).toBeGreaterThan(8);
    expect(Object.keys(files)).toContain("./testing/testmap.ts");
    for (const [file, text] of Object.entries(files)) {
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
      expect(code, file).not.toMatch(
        /Math\.(sin|cos|tan|atan2?|asin|acos|pow|exp|log\w*|hypot|cbrt|random)\b|\*\*|Date\.|performance\./,
      );
    }
  });

  test("sin, cos and atan2 match the real ones", () => {
    for (let a = -20; a < 20; a += 0.37) {
      expect(sin(a)).toBeCloseTo(Math.sin(a), 6);
      expect(cos(a)).toBeCloseTo(Math.cos(a), 6);
      expect(atan2(sin(a), cos(a))).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 2);
    }
  });
});

describe("settings and link", () => {
  test("every name is unique and written out in full", () => {
    const names = ALL_SETTINGS.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  test("defaults lie inside the slider, and the slider inside the limits", () => {
    for (const s of ALL_SETTINGS) {
      if (s.kind !== "number") continue;
      const n = s as NumberSetting;
      expect(n.min, n.name).toBeLessThanOrEqual(n.low);
      expect(n.max, n.name).toBeGreaterThanOrEqual(n.high);
      expect(n.value, n.name).toBeGreaterThanOrEqual(n.min);
      expect(n.value, n.name).toBeLessThanOrEqual(n.max);
    }
  });

  test("a link holds every setting and comes back the same", () => {
    const settings = withSettings({
      seed: "a b&c=d",
      "fire-hydrants": 1_000_000,
      "show-names": false,
    });
    const query = toQuery(settings);
    for (const s of ALL_SETTINGS) expect(query).toContain(`${s.name}=`);
    expect(fromQuery(query).settings).toEqual(settings);
    expect(fromQuery(toQuery(settings, { changedOnly: true })).settings).toEqual(settings);
    // Web servers commonly refuse an address over 8,000 characters.
    expect(query.length).toBeLessThan(7000);
  });

  test("nonsense in a link becomes a valid setting", () => {
    const { settings } = fromQuery(
      "?island-count=-5&hub-size=abc&main-road-plan=x&show-names=9&seed=",
    );
    expect(settings["island-count"]).toBe(1);
    expect(settings["hub-size"]).toBe(5.5);
    expect(settings["main-road-plan"]).toBe("mixed");
    expect(settings["show-names"]).toBe(true);
    expect(settings.seed).toBe("dusk-4821");
  });

  test("presets only use settings that exist", () => {
    const names = new Set(ALL_SETTINGS.map((s) => s.name));
    for (const p of PRESETS) for (const k of Object.keys(p.settings)) expect(names).toContain(k);
  });
});

/**
 * The cities whose code is pinned under "the city", in parts, so red says which island it is and which layer of it. Two branches that
 * change two islands change two lines of `map.json`, and git puts them together.
 *
 * Meant to change it? `PINS=write npx vitest run src/map/map.test.ts -t "island by island"`, and then the formatter: see `testpins.ts`.
 * Read the difference: only the islands that you changed may be in it.
 */
describe("island by island", () => {
  /** By name, and then by layer. */
  type Codes = Record<string, Record<string, string>>;
  const known = new WeakMap<City, Codes>();
  function codesOf(city: City): Codes {
    const old = known.get(city);
    if (old) return old;
    const codes: Codes = {};
    for (const { island, layer, code } of partCodesOf(city)) {
      const what = island?.index === 0 ? "main island" : island?.far?.parts.join(" and ");
      const name = island ? `${island.name}${what ? ` (${what})` : ""}` : "all islands together";
      // Two islands with one name would take each other's place here, and nobody would hear of it.
      expect(codes[name]?.[layer], `${name}, ${layer}, twice`).toBeUndefined();
      codes[name] = { ...codes[name], [layer]: code };
    }
    known.set(city, codes);
    return codes;
  }
  /** Only what is not the same in the default city, or one change would be in all of them. */
  function otherIn(settings: Settings): Codes {
    const usual = codesOf(cityOf(defaults()));
    const codes: Codes = {};
    for (const [name, layers] of Object.entries(codesOf(cityOf(settings)))) {
      const other = Object.entries(layers).filter(([layer, c]) => usual[name]?.[layer] !== c);
      if (other.length > 0) codes[name] = Object.fromEntries(other);
    }
    return codes;
  }
  /** "Vesper Holm (prison), ground" and its code. */
  const linesOf = (codes: Codes): [what: string, code: string][] =>
    Object.entries(codes).flatMap(([name, layers]) =>
      Object.entries(layers).map(([layer, c]): [string, string] => [`${name}, ${layer}`, c]),
    );

  const without = { "nature-island": false, "boat-islands": "none", "prison-island": false };
  const store = pinsIn(new URL("./map.json", import.meta.url));
  describe.each<[keyof typeof pins, () => Codes]>([
    ["the default city", () => codesOf(cityOf(defaults()))],
    ["without the prison island", () => otherIn(withSettings({ "prison-island": false }))],
    ["without any island that has no bridge", () => otherIn(withSettings(without))],
    ["of generator 12", () => otherIn(fromQuery("?generator=12").settings)],
  ])("%s", (name, now) => {
    if (WRITES) {
      test("store it", () => store(name, now()));
      return;
    }
    const stored = linesOf(pins[name]);
    test("has a pin for all that is in it, or is not as in the default city", () => {
      expect(linesOf(now()).map(([what]) => what)).toEqual(stored.map(([what]) => what));
    });
    test.each(stored)("%s", (what, code) => {
      expect(new Map(linesOf(now())).get(what)).toBe(code);
    });
  });
});

describe("the city", () => {
  test("the same settings give the same city, another seed another one", () => {
    expect(makeCity(small).code).toBe(makeCity(small).code);
    expect(makeCity({ ...small, seed: "other" }).code).not.toBe(makeCity(small).code);
  });

  test("the code of the default city does not change by accident", () => {
    // Also checked in Chromium, Firefox and WebKit. When this changes on purpose, raise
    // GENERATOR_VERSION in link.ts, so the page can warn about old links.
    //
    // "island by island" above says where the change is. After a merge, with all of that green and only a code here red (or in the next
    // test): both changes are in, so store this code again. Is an island red that you did not touch? Then look first.
    const without = { "nature-island": false, "boat-islands": "none", "prison-island": false };
    // All in one, so red shows each of them that is another one now.
    expect({
      usual: cityOf(defaults()).code,
      "without the prison": cityOf(withSettings({ "prison-island": false })).code,
      // The islands without a bridge come on top of it: without them it is the map of generator 15, to the last number.
      "without any island that has no bridge": cityOf(withSettings(without)).code,
    }).toEqual({
      usual: "YVH28L",
      "without the prison": "RF2334",
      "without any island that has no bridge": "BWJPJN",
    });
  });

  test("a link of before the railway still gives the map of then", () => {
    const of = (query: string) => fromQuery(query).settings;
    expect(of("?generator=12")).toMatchObject({ railway: false, "grand-casino": false });
    expect(cityOf(of("?generator=12")).code).toBe("XFTNHD");
    expect(of("?generator=12")).toMatchObject({ "nature-island": false, "boat-islands": "none" });
    expect(fromQuery("?generator=12&railway=yes").unknown).toEqual([
      "grand-casino",
      "nature-island",
      "boat-islands",
      "prison-island",
    ]);
    expect(of("?generator=13")).toMatchObject({ railway: true, "grand-casino": false });
    expect(of("")).toMatchObject({ railway: true, "grand-casino": true });
    expect(fromQuery("").unknown).toEqual([]);
  });

  test("a new city of an older link has all that is new, also when that link was written again", () => {
    const old = fromQuery("?generator=12&seed=x");
    expect(renewed(old)).toEqual({ ...defaults(), seed: "x" });
    const again = fromQuery(toQuery(old.settings, { changedOnly: true, generator: 12 }));
    expect(again).toEqual(old);
    // Who turned it off does not get it.
    const off = toQuery({ ...defaults(), railway: false }, { changedOnly: true });
    expect(renewed(fromQuery(off)).railway).toBe(false);
  });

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

describe("cars and people", () => {
  test("they are only places: without examples the drawer shows none", () => {
    const city = cityOf(small);
    const totals = measure(city.islands);
    const index = indexPatches(city);
    let shown = 0;
    let bare = 0;
    for (const key of index.keys()) {
      bare += thingPatch(city, totals, index, key, []).solids.length;
      shown += thingPatch(city, totals, index, key, ["cars", "people"]).solids.length;
    }
    expect(shown).toBeGreaterThan(bare);
    // The map code covers everything the game stands on. Another number of people changes none of it.
    expect(cityOf({ ...small, people: 5, "parked-cars": 5 }).code).toBe(city.code);
  });
});

describe("variety", () => {
  test("no design fills a zone, and never three the same in a row", () => {
    const city = cityOf(defaults());
    ZONES.forEach((zone, z) => {
      const kinds = joined(city).flatMap((i) =>
        [...i.buildingKind].filter((_, b) => i.buildingZone[b] === z),
      );
      if (kinds.length < 60) return;
      const count = new Map<number, number>();
      for (const k of kinds) count.set(k, (count.get(k) ?? 0) + 1);
      expect(Math.max(...count.values()) / kinds.length, zone).toBeLessThan(0.35);
      expect(count.size, zone).toBeGreaterThan(3);
    });
    const rows: string[] = [];
    for (const { buildingKind: k, buildingZone: zone } of joined(city)) {
      for (let b = 2; b < k.length; b++) {
        const same = k[b] === k[b - 1] && k[b] === k[b - 2] && zone[b] === zone[b - 2];
        // A row of hangars is meant to be a row, and so are the wings of one round school.
        const { name = "" } = DESIGNS[k[b] as number] ?? {};
        if (same && zone[b] !== AIRPORT && name !== "school-wing") rows.push(name);
      }
    }
    // On a rare narrow plot only one design fits.
    expect(rows.length, rows.join()).toBeLessThan(2);
  });

  test("every design is used somewhere, and every island has one landmark", () => {
    // Which ones a map has is up to the dice. This map has them all.
    const own = { "island-count": 5, farmland: "fruit", "wild-share": 0, railway: false };
    const city = cityOf(withSettings(own));
    const used = new Set(city.islands.flatMap((i) => [...i.buildingKind]));
    // There are more kinds of mansions than plots of some sort: see `richisland.test.ts`.
    const mansions = new Set(MANSIONS.map((d) => d.name));
    DESIGNS.forEach((d, k) => {
      if (!mansions.has(d.name)) expect(used.has(k), d.name).toBe(true);
    });
    for (const { buildingKind } of bigOnes(city)) {
      expect(buildingKind.filter((k) => k === LANDMARK).length).toBe(1);
    }
  });

  test("schools and hospitals have a block of their own, and you can switch them off", () => {
    const of = (city: City) =>
      city.islands.flatMap((i) => [...i.buildingKind].map((k) => DESIGNS[k]?.name ?? ""));
    const normal = cityOf(defaults());
    const names = of(normal);
    expect(names.filter((n) => n.startsWith("school-")).length).toBeGreaterThan(8);
    expect(names.filter((n) => n.startsWith("hospital-")).length).toBeGreaterThan(2);
    // Whoever looks for a hospital finds one of these, with its own look.
    const main = normal.islands[0] as City["islands"][0];
    for (const p of main.places.filter((o) => o.kind === "hospital")) {
      expect(DESIGNS[main.buildingKind[p.building] as number]?.name).toMatch(/^hospital/);
    }
    const none = of(cityOf(withSettings({ schools: 0, "hospital-plots": 0 })));
    expect(none.some((n) => /^(school|hospital)-/.test(n))).toBe(false);
  });

  test("without variety a zone has one design", () => {
    const city = cityOf({ ...small, "building-variety": 0, "district-themes": 0 });
    const kinds = new Map<number, Set<number>>();
    for (const i of joined(city)) {
      // A bank always looks like a bank.
      const jobs = new Set(i.places.map((p) => p.building));
      i.buildingKind.forEach((k, b) => {
        if (jobs.has(b)) return;
        const zone = i.buildingZone[b] as number;
        kinds.set(zone, (kinds.get(zone) ?? new Set()).add(k));
      });
    }
    // An airport has a hall, a tower and hangars, whatever you ask for.
    kinds.delete(AIRPORT);
    for (const set of kinds.values()) expect(set.size).toBe(1);
  });

  test("bridges next to each other differ, unless you ask for one design", () => {
    const city = cityOf(withSettings({ "island-count": 7, "bridges-per-link": 3 }));
    const kinds = city.bridges.map((b) => b.kind);
    expect(new Set(kinds).size).toBeGreaterThan(3);
    kinds.forEach((kind, i) => {
      if (i > 0) expect(kind).not.toBe(kinds[i - 1]);
    });
    const arches = cityOf({ ...small, "bridge-design": "arch" });
    expect(new Set(arches.bridges.map((b) => b.kind))).toEqual(new Set(["arch"]));
  });

  test("a beach has towels, a harbour has containers, and both can be bare", () => {
    const count = (city: City, spot: number) =>
      city.islands.reduce((n, i) => n + i.spotKind.filter((k) => k === spot).length, 0);
    const busy = cityOf({ ...small, "downtown-place": "centre" });
    for (const spot of [SPOT.towel, SPOT.parasol, SPOT.container, SPOT.ship, SPOT.wheel]) {
      expect(count(busy, spot)).toBeGreaterThan(0);
    }
    const none = { "beach-life": 0, "harbour-life": 0, "river-life": 0, piers: 0, marinas: 0 };
    const bare = cityOf({ ...small, ...none, "downtown-place": "centre" });
    for (const spot of [SPOT.towel, SPOT.ship]) expect(count(bare, spot)).toBe(0);
    // A rowing boat on a lake in the woods is no harbour life.
    const jetties = (city: City) =>
      city.islands.flatMap(({ spots, spotKind, shore }) =>
        [...spotKind].filter((k, s) => {
          const at = (n: number) => spots[s * SPOT_STRIDE + n] as number;
          return k === SPOT.boat && toPath(shore, at(0), at(1)).off < 20;
        }),
      ).length;
    expect(jetties(busy)).toBeGreaterThan(0);
    expect(jetties(bare)).toBe(0);
  });

  test("a funfair pier has a roller coaster and a wheel, and you can leave it out", () => {
    const count = (n: number, spot: number) =>
      cityOf(withSettings({ "funfair-piers": n, "district-themes": 0 }))
        .islands.map((i) => i.spotKind.filter((k) => k === spot).length)
        .reduce((a, b) => a + b, 0);
    for (const spot of [SPOT.coaster, SPOT.wheel, SPOT.arcade]) {
      expect(count(1, spot)).toBeGreaterThan(0);
      expect(count(0, spot)).toBe(0);
    }
  });
});

describe("street things", () => {
  test("the map holds as many as you ask for, cars on corners left out", () => {
    const city = cityOf({ ...small, "fire-hydrants": 20_000, "park-trees": 5_000 });
    const totals = measure(city.islands);
    const count = new Array(THINGS.length).fill(0);
    city.islands.forEach((island, n) => {
      const emit = (kind: number) => count[kind]++;
      for (let b = 0; b < island.blocks.kind.length; b++) thingsOnBlock(city, totals, n, b, emit);
      for (let l = 0; l < island.lots.kind.length; l++) {
        finish(thingsOnLot(city, totals, n, l, emit));
      }
    });
    const of = (name: string) => count[THINGS.findIndex((t) => t.setting === name)];
    // A few fall away in front of a stop.
    expect(of("fire-hydrants")).toBeGreaterThan(19_000);
    expect(of("fire-hydrants")).toBeLessThanOrEqual(20_000);
    // A few find no room between the paths, however often they try.
    expect(of("park-trees")).toBeGreaterThan(4_600);
    // One car in each parking place, so a small map runs out of places.
    expect(of("parked-cars")).toBeGreaterThan(4_000);
  });
});
