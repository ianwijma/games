import { describe, expect, test, vi } from "vitest";
import { indexPatches, thingPatch } from "../draw/meshes";
import { Track } from "../draw/track";
import { undergroundSolids } from "../draw/underground";
import { along } from "./along";
import { finish } from "./bites";
import { boardOf, titleOf } from "./board";
import { DESIGNS, LANDMARK } from "./designs";
import { makeCity } from "./generate";
import { LANDMARK_SPOT } from "./landmarks";
import { toPath } from "./lineends";
import { fromQuery, renewed, toQuery } from "./link";
import { pavementOf, polyAt } from "./lots";
import { MANSIONS } from "./mansiondesigns";
import { Ways } from "./network";
import { atan2, cos, sin } from "./num";
import { area, centroid, holds, inset, type Poly, split } from "./poly";
import { PRESETS } from "./presets";
import {
  AIRPORT,
  ALL_SETTINGS,
  defaults,
  MAP_SETTINGS,
  type NumberSetting,
  type Settings,
  ZONES,
} from "./settings";
import { Stream } from "./stream";
import { heightAt } from "./terrain";
import { THEMES } from "./themes";
import { measure, THINGS, thingsOnBlock, thingsOnLot } from "./things";
import { STOP_LONG } from "./transit";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  FIELD_STRIDE,
  type Island,
  PARK,
  PART_STRIDE,
  PATH,
  type PlaceKind,
  ROAD,
  SHORE,
  SPORT,
  SPOT,
  SPOT_STRIDE,
  type TransitStop,
} from "./types";

declare global {
  interface ImportMeta {
    /** Filled in by the test runner (Vite). */
    glob: (files: string[], options: object) => Record<string, string>;
  }
}

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

const withSettings = (s: Settings): Settings => ({ ...defaults(), ...s });
const small = withSettings({
  "island-count": 2,
  "hub-size": 2,
  "island-size-max": 1.5,
  "island-size-min": 1,
});

/** The islands with a whole city on them, so not the islets. */
const bigOnes = (city: City): Island[] => joined(city).filter((i) => i.theme < 0);
/** Those with a bridge. The others are of one kind each, and have tests of their own. */
const joined = (city: City): Island[] => city.islands.filter((i) => !i.far);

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

describe("numbers", () => {
  test("the map maker only uses maths that is the same in every browser", () => {
    const files = import.meta.glob(["./*.ts", "!./*.test.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    expect(Object.keys(files).length).toBeGreaterThan(8);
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

describe("the city", () => {
  test("the same settings give the same city, another seed another one", () => {
    expect(makeCity(small).code).toBe(makeCity(small).code);
    expect(makeCity({ ...small, seed: "other" }).code).not.toBe(makeCity(small).code);
  });

  test("the code of the default city does not change by accident", () => {
    // Also checked in Chromium, Firefox and WebKit. When this changes on purpose, raise
    // GENERATOR_VERSION in link.ts, so the page can warn about old links.
    expect(makeCity(defaults()).code).toMatchInlineSnapshot(`"LBBAT5"`);
    expect(makeCity(withSettings({ "prison-island": false })).code).toBe("RF2334");
    // The islands without a bridge come on top of it: without them it is the map of generator 15, to the last number.
    const without = { "nature-island": false, "boat-islands": "none", "prison-island": false };
    expect(makeCity(withSettings(without)).code).toBe("BWJPJN");
  });

  test("a link of before the railway still gives the map of then", () => {
    const of = (query: string) => fromQuery(query).settings;
    expect(of("?generator=12")).toMatchObject({ railway: false, "grand-casino": false });
    expect(makeCity(of("?generator=12")).code).toBe("XFTNHD");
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
    const city = makeCity(defaults());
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
      makeCity({ ...small, "zone-mixing": mixing, "pocket-parks": 0 }).islands.flatMap((i) => [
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
      const city = makeCity({ ...defaults(), "coast-roughness": roughness });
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
    const city = makeCity(withSettings({ "island-count": 1, "district-themes": 0 }));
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

  test("behind every bridge the road goes straight on into the city", () => {
    for (const plan of ["loop-and-spokes", "shore-ring", "cross", "coastal-trunk", "riverside"]) {
      for (const seed of ["a", "b"]) {
        const city = makeCity(withSettings({ "main-road-plan": plan, seed }));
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

  test("alleys run both ways, and no building stands in an alley or a court", () => {
    const city = makeCity(withSettings({ "island-count": 1, "downtown-courts": 60 }));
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
    const city = makeCity(withSettings({ "parks-share": 14 }));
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
    const city = makeCity(withSettings({ ...only, ...settings }));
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

  test("no building leaves its lot, and lots stay off the pavement", () => {
    const city = makeCity(small);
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
        const city = makeCity(withSettings(p.settings));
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

  test("downtown lies where you ask for it, with no farmland round it", () => {
    const [LAND, CITY] = [ZONES.indexOf("countryside"), ZONES.indexOf("downtown")];
    /** Where downtown and the land lie, from the middle of the island, in halves of its size. */
    const places = (settings: Settings) => {
      const [island] = makeCity(withSettings({ "island-count": 1, "islet-count": 0, ...settings }))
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

  test("the lowest and the highest slider values work", () => {
    const sliders = MAP_SETTINGS.filter((s): s is NumberSetting => s.kind === "number" && !s.curve);
    // Five at a time, taken from all over the list, or this takes very long.
    const rounds = Math.ceil(sliders.length / 5);
    const size = { "hub-size": 1.5, "island-size-min": 0.8, "island-size-max": 1 };
    for (let r = 0; r < rounds; r++) {
      const some = sliders.filter((_, i) => i % rounds === r);
      for (const end of ["low", "high"] as const) {
        const values = Object.fromEntries(some.map((s) => [s.name, s[end]]));
        const city = makeCity({ ...small, ...size, ...values });
        const sound = city.islands.every((i) => i.buildings.every(Number.isFinite));
        expect(sound, JSON.stringify(values)).toBe(true);
      }
    }
  }, 120_000);

  test("islands do not touch, up to thirty of them", () => {
    const city = makeCity({ ...small, "island-count": 30, "road-bend": 0 });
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

describe("the coast", () => {
  test("the strip along the water differs in width, and every kind of shore is there", () => {
    const [island] = makeCity(withSettings({ "island-count": 1 })).islands as [Island];
    const wide = Array.from(island.shoreKind, (_, k) =>
      Math.hypot(
        (island.shore[k * 2] as number) - (island.city[k * 2] as number),
        (island.shore[k * 2 + 1] as number) - (island.city[k * 2 + 1] as number),
      ),
    ).sort((a, b) => a - b);
    const part = (t: number) => wide[Math.floor(t * (wide.length - 1))] as number;
    expect(part(0.95)).toBeGreaterThan(part(0.05) * 5);
    const city = makeCity(withSettings({ "island-count": 4 }));
    const kinds = new Set(city.islands.flatMap((i) => [...i.shoreKind]));
    for (const kind of Object.values(SHORE)) expect(kinds).toContain(kind);
  });

  test("a share of 0 leaves out the harbour and the beach", () => {
    const city = makeCity(withSettings({ "harbour-coast": 0, "beach-coast": 0, "islet-count": 0 }));
    const kinds = new Set(city.islands.flatMap((i) => [...i.shoreKind]));
    expect(kinds).not.toContain(SHORE.quay);
    expect(kinds).not.toContain(SHORE.sand);
  });

  test("the harbour and the beach lie on the side you choose", () => {
    const city = makeCity(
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
    const city = makeCity(defaults());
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
      const city = makeCity(withSettings({ seed, "harbour-coast": 40 }));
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
    const islands = joined(makeCity(withSettings({ ...row, "island-count": 3 })));
    const xs = islands.map((i) => i.x);
    const ys = islands.map((i) => i.y);
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect(spread(ys)).toBeGreaterThan(spread(xs) * 3);
    // The main island is the one in the middle.
    expect([...ys].sort((a, b) => a - b)[1]).toBe(ys[0]);
  });
});

describe("rivers and storm channels", () => {
  /** The outline of the city of an island as one shape. */
  const slabOf = (island: Island) => ({
    x: Array.from({ length: island.city.length / 2 }, (_, i) => island.city[i * 2] as number),
    y: Array.from({ length: island.city.length / 2 }, (_, i) => island.city[i * 2 + 1] as number),
    tag: [],
  });
  const seeds = ["a", "b", "c", "d"];

  test("every island has one river and one channel, and both reach the sea", () => {
    for (const seed of seeds) {
      for (const island of bigOnes(makeCity(withSettings({ seed })))) {
        const wet = island.waters.filter((w) => w.kind !== "railway");
        expect(wet.map((w) => w.kind).sort(), seed).toEqual(["channel", "river"]);
        for (const water of wet) {
          const s = new Stream(water);
          const slab = slabOf(island);
          expect(holds(slab, ...s.spot(s.count - 1, 0))).toBe(false);
          expect(holds(slab, ...s.spot(water.town[1] - 1, 0))).toBe(true);
          // A river that rises starts inland. The others come from the other coast.
          expect(holds(slab, ...s.spot(0, 0))).toBe(water.rises);
        }
      }
    }
  });

  test("a storm channel runs on until the land ends, also on a narrow beach", () => {
    // The first one is the map where it was seen to stop halfway the beach.
    const maps: Settings[] = [{ "island-count": 1, "hub-size": 10 }, { seed: "a" }, { seed: "b" }];
    for (const settings of maps) {
      for (const island of bigOnes(makeCity(withSettings(settings)))) {
        const shore = {
          x: Array.from(island.shoreKind, (_, i) => island.shore[i * 2] as number),
          y: Array.from(island.shoreKind, (_, i) => island.shore[i * 2 + 1] as number),
          tag: [],
        };
        const floors = [...island.paths.kind.keys()]
          .filter((i) => island.paths.kind[i] === PATH.channel)
          .map((i) => polyAt(island.paths, i));
        for (const water of island.waters.filter((w) => w.kind === "channel")) {
          const s = new Stream(water);
          for (let at = water.town[1] - 1; at < s.count - 1; at += 0.05) {
            const spot = s.spot(at, 3);
            if (!holds(shore, ...spot)) break;
            expect(
              floors.some((p) => holds(p, ...spot)),
              `${JSON.stringify(settings)}: land at ${spot.map(Math.round)}`,
            ).toBe(true);
          }
        }
      }
    }
  });

  test("river and channel never come close to each other", () => {
    for (const seed of seeds) {
      for (const island of bigOnes(makeCity(withSettings({ seed })))) {
        const [one, two] = island.waters.map((w) => new Stream(w)) as [Stream, Stream];
        let near = Infinity;
        for (let i = 0; i < one.count; i++) {
          for (let k = 0; k < two.count; k++) {
            const [a, b] = [one.spot(i, 0), two.spot(k, 0)];
            near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1]));
          }
        }
        expect(near, `${seed}, ${island.name}`).toBeGreaterThan(240);
      }
    }
  });

  test("it is never far to the next bridge", () => {
    for (const gap of [300, 700]) {
      const city = makeCity(withSettings({ "river-bridge-gap": gap }));
      for (const island of bigOnes(city)) {
        island.waters.forEach((water, w) => {
          const s = new Stream(water);
          const at = island.crossings
            .filter((c) => c.water === w)
            .map((c) => {
              let best = 0;
              let far = Infinity;
              for (let i = 0; i < s.count; i++) {
                const [x, y] = s.spot(i, 0);
                const d = Math.hypot(x - (c.ax + c.bx) / 2, y - (c.ay + c.by) / 2);
                if (d < far) [best, far] = [i, d];
              }
              return best;
            })
            .sort((a, b) => a - b);
          expect(at.length).toBeGreaterThan(1);
          for (let i = 1; i < at.length; i++) {
            expect(((at[i] as number) - (at[i - 1] as number)) * 40).toBeLessThan(gap * 1.4 + 80);
          }
        });
      }
    }
  });

  test("you can leave them out, and choose how the river runs", () => {
    const dry = { "channel-route": "none", railway: false };
    const none = { ...dry, "river-route": "none", "main-road-plan": "cross" };
    for (const i of makeCity(withSettings(none)).islands) expect(i.waters).toEqual([]);
    const across = makeCity(withSettings({ ...dry, "river-route": "across" }));
    for (const i of bigOnes(across)) for (const w of i.waters) expect(w.rises).toBe(false);
  });
});

describe("the airport", () => {
  const fieldsOf = (city: City, sport: number) =>
    city.islands.flatMap((i) =>
      Array.from({ length: i.fields.length / FIELD_STRIDE }, (_, f) => [
        ...i.fields.slice(f * FIELD_STRIDE, (f + 1) * FIELD_STRIDE),
      ]).filter((f) => f[6] === sport),
    );
  const airportOf = (island: Island) =>
    [...island.lots.kind.keys()]
      .filter((l) => island.lots.kind[l] === AIRPORT)
      .map((l) => polyAt(island.lots, l));

  test("the main island has one, with runways that stay on its ground or lie in the sea", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const city = makeCity(withSettings({ seed }));
      const grounds = city.islands.map(airportOf);
      expect(grounds.map((g) => g.length)).toEqual(grounds.map((_, i) => (i === 0 ? 1 : 0)));
      const [ground] = grounds[0] as [Poly];
      const runways = fieldsOf(city, SPORT.runway);
      expect(runways.length, seed).toBeGreaterThan(0);
      for (const [x, y, ux, uy, w, d] of runways as [
        number,
        number,
        number,
        number,
        number,
        number,
      ][]) {
        expect(w).toBeGreaterThan(400);
        const inTheSea = !holds(ground, x, y);
        for (const [s, t] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          const [u, v] = [(s * w) / 2, (t * d) / 2];
          const [px, py] = [x + u * ux - v * uy, y + u * uy + v * ux];
          expect(holds(ground, px, py), seed).toBe(!inTheSea);
        }
      }
    }
  });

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
      const city = makeCity(withSettings({ ...alone, "airport-layout": layout, "hub-size": km }));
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
      longest(makeCity(withSettings({ ...alone, "hub-size": km }))),
    );
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i], sizes.join()).toBeGreaterThan(sizes[i - 1] as number);
    }
    const strip = { ...alone, "airport-layout": "strip" };
    const [small, normal] = [70, 100].map((size) =>
      longest(makeCity(withSettings({ ...strip, "airport-size": size }))),
    ) as [number, number];
    expect(small).toBeLessThan(normal * 0.85);
  });

  test("parked planes never touch, and none stands in a building", () => {
    for (const layout of ["strip", "crossed", "sea", "hub"]) {
      const city = makeCity(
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

  test("no bridge road and no river runs through it, and you can leave it out", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const city = makeCity(withSettings({ seed }));
      const hub = city.islands[0] as Island;
      const [ground] = airportOf(hub) as [Poly];
      for (const water of hub.waters) {
        const s = new Stream(water);
        for (let i = 0; i < s.count; i++) expect(holds(ground, ...s.spot(i, 0))).toBe(false);
      }
      for (const { line } of city.bridges) {
        for (let k = 0; k < line.length; k += 3) {
          expect(holds(ground, line[k] as number, line[k + 1] as number)).toBe(false);
        }
      }
    }
    const none = makeCity(withSettings({ airports: 0 }));
    expect(fieldsOf(none, SPORT.runway)).toEqual([]);
    const more = makeCity(withSettings({ airports: 3 }));
    expect(more.islands.flatMap(airportOf).length).toBeGreaterThan(1);
  });
});

describe("hills", () => {
  /** The highest spot of the map. The grid is too long to hand to Math.max at once. */
  const topOf = (city: City) => city.terrain.up.reduce((a, b) => Math.max(a, b), 0);
  const blocksOf = (island: Island) =>
    Array.from({ length: island.blocks.kind.length }, (_, b) => polyAt(island.blocks, b));

  test("downtown, water, the coast, bridges and the airport lie flat", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const city = makeCity(withSettings({ seed, hilliness: "hilly", "hill-height": 140 }));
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
      topOf(makeCity(withSettings({ "island-count": 1, "hill-steepness": 100, ...settings })));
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
      const city = makeCity(withSettings({ seed, "island-count": 1, hilliness: "one-hill" }));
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
      const { terrain } = makeCity(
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
    const [island] = makeCity(withSettings({ ...land, ...settings })).islands as [Island];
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

describe("districts", () => {
  test("every themed district has its landmark, in a zone where the theme belongs", () => {
    // On a rare odd plot there is no room for it.
    const missing: string[] = [];
    for (const seed of ["a", "b", "c"]) {
      for (const island of bigOnes(makeCity(withSettings({ seed })))) {
        const used = new Map<number, number>();
        expect(island.districts.length).toBeGreaterThan(5);
        for (const d of island.districts) {
          const theme = THEMES[d.theme];
          if (!theme) continue;
          used.set(d.theme, (used.get(d.theme) ?? 0) + 1);
          const zone = ZONES[d.zone] as (typeof ZONES)[number];
          expect(theme.zones[zone], `${theme.name} in ${zone}`).toBeGreaterThan(0);
          if (d.landmark < 0) continue;
          expect(island.blocks.kind[d.landmark]).toBe(d.zone);
          expect(island.districts[island.blockDistrict[d.landmark] as number]).toBe(d);
          // The thing itself stands on that block.
          const spot = LANDMARK_SPOT[theme.landmark];
          if (!spot || theme.zones.countryside) continue;
          const plot = polyAt(island.blocks, d.landmark);
          const there = island.spotKind.some(
            (k, s) =>
              k === SPOT[spot] &&
              holds(
                plot,
                island.spots[s * SPOT_STRIDE] as number,
                island.spots[s * SPOT_STRIDE + 1] as number,
              ),
          );
          if (!there) missing.push(`${seed}: ${theme.landmark} of ${d.name}`);
        }
        for (const [theme, times] of used) expect(times, THEMES[theme]?.name).toBeLessThan(3);
      }
    }
    expect(missing.length, missing.join()).toBeLessThan(3);
  });

  test("no name comes back on a map, and without themes there are none", () => {
    const city = makeCity(withSettings({ "island-count": 5 }));
    const names = city.islands.flatMap((i) => i.districts.map((d) => d.name));
    expect(names.length).toBeGreaterThan(30);
    expect(new Set(names).size).toBe(names.length);
    const plain = makeCity({ ...small, "district-themes": 0 });
    expect(plain.islands.flatMap((i) => i.districts).every((d) => d.theme === -1)).toBe(true);
  });

  test("a theme shows in the buildings of its district", () => {
    // Over a few maps, or a theme can be missing.
    let [slabs, homes] = [0, 0];
    const slab = DESIGNS.findIndex((d) => d.name === "slab-flats");
    const estate = THEMES.findIndex((t) => t.name === "Slab Estate");
    for (const seed of ["a", "b", "c", "d"]) {
      for (const island of makeCity(withSettings({ seed })).islands) {
        island.districts.forEach((d, n) => {
          if (d.theme !== estate) return;
          const own = [...island.blockDistrict.keys()]
            .filter((b) => island.blockDistrict[b] === n && island.blocks.kind[b] === d.zone)
            .map((b) => polyAt(island.blocks, b));
          island.buildingKind.forEach((kind, b) => {
            const at = (k: number) => island.buildings[b * BUILDING_STRIDE + k] as number;
            if (!own.some((p) => holds(p, at(BUILDING.x), at(BUILDING.y)))) return;
            homes++;
            if (kind === slab) slabs++;
          });
        });
      }
    }
    expect(homes).toBeGreaterThan(40);
    // Many lots are too narrow for one. Elsewhere it is one in thirty at most.
    expect(slabs / homes).toBeGreaterThan(0.15);
  });
});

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
      const [hub] = makeCity(withSettings({ seed, "more-centres": "city" })).islands;
      const downtowns = groups(hub as Island, zone("downtown"), 330);
      if (downtowns.length > 1) seen++;
      const alone = makeCity(withSettings({ seed, "more-centres": "none" })).islands[0];
      expect(groups(alone as Island, zone("downtown"), 330).length, seed).toBe(1);
    }
    expect(seen).toBeGreaterThan(1);
  });

  test("a town has a name on the map, and a highway joins it", () => {
    let towns = 0;
    for (const seed of ["a", "b", "c"]) {
      for (const island of makeCity(withSettings({ seed, "more-centres": "both" })).islands) {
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

describe("places", () => {
  const of = (island: Island, kind: PlaceKind) => island.places.filter((p) => p.kind === kind);
  const apart = (list: { x: number; y: number }[]) =>
    Math.min(
      Infinity,
      ...list.flatMap((a, i) => list.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y))),
    );

  test("every island has what a day needs, and the main island more of it", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const city = makeCity(withSettings({ seed }));
      for (const island of bigOnes(city)) {
        const hub = island.index === 0;
        const count = (kind: PlaceKind) => of(island, kind).length;
        const where = `${seed}, ${island.name}`;
        expect(count("bank"), where).toBeGreaterThan(hub ? 6 : 2);
        expect(count("bank"), where).toBeLessThan(hub ? 13 : 8);
        expect(count("safehouse"), where).toBe(hub ? 2 : 1);
        expect(count("jetty"), where).toBe(count("safehouse"));
        expect(count("hospital"), where).toBeGreaterThan(0);
        expect(count("police"), where).toBeGreaterThan(0);
        expect(count("chop-shop"), where).toBe(1);
        expect(count("respray"), where).toBe(2);
        expect(count("store"), where).toBeGreaterThan(8);
        expect(count("jump") + count("ramp"), where).toBeGreaterThan(hub ? 36 : 12);
        // A bank next door to a bank helps nobody.
        expect(apart(of(island, "bank")), where).toBeGreaterThan(240);
        expect(apart([...of(island, "jump"), ...of(island, "ramp")]), where).toBeGreaterThan(150);
        // One building never has two jobs.
        const jobs = island.places.filter((p) => p.building >= 0 && p.kind !== "jetty");
        expect(new Set(jobs.map((p) => p.building)).size).toBe(jobs.length);
      }
    }
  });

  test("a jump has a straight road in front of it and a clear landing", () => {
    for (const seed of ["a", "b"]) {
      for (const island of makeCity(withSettings({ seed })).islands) {
        const blocks = Array.from({ length: island.blocks.kind.length }, (_, b) =>
          polyAt(island.blocks, b),
        );
        const built = (x: number, y: number) => blocks.some((p) => holds(p, x, y));
        for (const { x, y, dx, dy } of of(island, "jump")) {
          for (let d = -100; d <= 80; d += 15) {
            expect(built(x + dx * d, y + dy * d), `${seed}: ${x}, ${y}`).toBe(false);
          }
        }
      }
    }
  });

  test("a storm channel has ramps on its floor, never right before a bridge", () => {
    let seen = 0;
    for (const seed of ["a", "b", "c"]) {
      for (const island of makeCity(withSettings({ seed })).islands) {
        for (const p of of(island, "ramp")) {
          if (!p.deep) continue;
          seen++;
          const near = island.waters.some((w) => {
            const s = new Stream(w);
            return (
              w.kind === "channel" &&
              Array.from({ length: s.count * 4 }, (_, i) => s.spot(i / 4, 0)).some(
                ([x, y]) => Math.hypot(x - p.x, y - p.y) < s.half(1),
              )
            );
          });
          expect(near, `${seed}: ${p.x}, ${p.y}`).toBe(true);
          for (const c of island.crossings) {
            const [ex, ey] = [(c.ax + c.bx) / 2 - p.x, (c.ay + c.by) / 2 - p.y];
            const ahead = ex * p.dx + ey * p.dy;
            const beside = Math.abs(ey * p.dx - ex * p.dy);
            expect(ahead > 0 && ahead < 60 && beside < 20, `${seed}: a bridge`).toBe(false);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  test("the settings make more or fewer of them, and none at zero", () => {
    const none = makeCity({
      ...small,
      "bank-density": 0,
      safehouses: 0,
      "emergency-services": 0,
      "car-services": 0,
      stores: 0,
      jumps: 0,
    });
    expect(none.islands.flatMap((i) => i.places)).toEqual([]);
    const banks = (density: number) =>
      makeCity({ ...small, "bank-density": density }).islands.flatMap((i) => of(i, "bank")).length;
    expect(banks(200)).toBeGreaterThan(banks(100) * 1.4);
  });
});

describe("roads and transit", () => {
  const ALL = { "transit-mix": "tram-and-express-and-metro" };
  const seeds = ["a", "b", "c"];
  const blocksOf = (island: Island) =>
    Array.from({ length: island.blocks.kind.length }, (_, b) => polyAt(island.blocks, b));
  const linesOf = (city: City) => city.islands.flatMap((i) => i.transit.lines);

  test("the main roads of an island all hang together, also over the water", () => {
    for (const seed of seeds) {
      for (const island of makeCity(withSettings({ seed })).islands) {
        // The nature island has none.
        if (island.walks) continue;
        const ways = new Ways(island.roads);
        const { far } = ways.from(0, () => 1);
        expect(far.length).toBeGreaterThan(20);
        expect(far.every(Number.isFinite), `${seed}, ${island.name}`).toBe(true);
      }
    }
  });

  test("you choose which systems there are, and the dice give a different mix per map", () => {
    const systems = (settings: Settings) =>
      // An island of two kilometres is too short for some lines, so this one is bigger. The railway is no part of the mix.
      [...new Set(linesOf(makeCity({ ...small, "hub-size": 4, ...settings })).map((l) => l.system))]
        .filter((s) => s !== "train")
        .sort()
        .join();
    expect(systems(ALL)).toBe("bus,express,metro,tram");
    expect(systems({ "transit-mix": "tram", "bus-lines": 0 })).toBe("tram");
    expect(systems({ "transit-mix": "none" })).toBe("bus");
    expect(systems({ "transit-mix": "none", "bus-lines": 0 })).toBe("");
    // On one island at a time: every island has its own mix, unless you ask for one for all.
    const perIsland = (settings: Settings) =>
      bigOnes(makeCity(withSettings({ "island-count": 4, ...settings }))).map(({ transit }) =>
        [...new Set(transit.lines.map((l) => l.system).filter((s) => s !== "train"))].sort().join(),
      );
    const own = ["a", "b", "c"].map((seed) => perIsland({ seed }));
    expect(new Set(own.flat()).size).toBeGreaterThan(3);
    expect(own.some((mixes) => new Set(mixes).size > 2)).toBe(true);
    for (const mixes of own) {
      for (const mix of mixes) expect(mix).toContain("bus");
      // The main island always has something on rails.
      expect(mixes[0]).not.toBe("bus");
    }
    for (const seed of ["a", "b"]) {
      expect(new Set(perIsland({ seed, "transit-mix": "one-mix" })).size, seed).toBe(1);
    }
  });

  test("every stop has a name, and you change where two stops have the same one", () => {
    for (const seed of seeds) {
      for (const { transit, name: island } of bigOnes(makeCity(withSettings({ ...ALL, seed })))) {
        const { stops, kerbs } = transit;
        for (const system of ["metro", "express", "tram", "bus"]) {
          const names = stops.filter((s) => s.system === system).map((s) => s.name);
          expect(names.every((n) => n.length > 2)).toBe(true);
          // Now and then two trams stop at two sides of one station.
          expect(new Set(names).size / names.length, `${seed}: ${system}`).toBeGreaterThan(0.8);
        }
        for (const a of stops) {
          for (const b of stops) {
            if (a.name !== b.name) continue;
            expect(Math.hypot(a.x - b.x, a.y - b.y), `${seed}: ${a.name}`).toBeLessThan(270);
          }
        }
        expect(stops.some((s) => s.name === `${island} Central`)).toBe(true);
        // The exits of a station are A, B, C, and no two lead to the same place.
        stops.forEach((s, n) => {
          if (s.system !== "metro" && s.system !== "express") return;
          const own = kerbs.filter((k) => k.stop === n);
          const letters = own.map((k) => k.exit).sort();
          expect(letters.join("")).toBe("ABCDEFGH".slice(0, own.length));
          expect(new Set(own.map((k) => k.leads)).size, `${seed}: ${s.name}`).toBe(own.length);
        });
      }
    }
  });

  test("the board of a stop shows all its lines from end to end, and where you are on them", () => {
    const city = makeCity(withSettings({ ...ALL, seed: "a" }));
    for (const { transit, name } of bigOnes(city)) {
      const central = transit.stops.findIndex((s) => s.name === `${name} Central`);
      const board = boardOf(transit, central);
      expect(board.lines.length).toBeGreaterThan(0);
      expect(board.exits.length).toBeGreaterThan(1);
      // Somewhere on the island you can change.
      expect(transit.stops.some((_, n) => boardOf(transit, n).lines.length > 3)).toBe(true);
      for (const l of board.lines) {
        expect(l.stops.length).toBeGreaterThan(1);
        expect(l.stops[l.here]?.name).toBe(board.name);
        for (const s of l.stops) expect(s.change).not.toContain(l.line);
      }
    }
    // A line over the water says where it goes.
    const titles = city.islands.flatMap((i) => i.transit.lines.map(titleOf));
    for (const { name } of bigOnes(city)) expect(titles).toContain(`Bus to ${name}`);
  });

  test("what runs on the street stays on the road, with stops that never lie on a crossing", () => {
    for (const seed of seeds) {
      for (const island of bigOnes(makeCity(withSettings({ ...ALL, seed })))) {
        const { lines, stops } = island.transit;
        const blocks = blocksOf(island);
        const where = `${seed}, ${island.name}`;
        for (const { system, name, path, stops: own, parts, to } of lines) {
          // A line over the water has its other stops on the next island.
          const least = to === undefined ? 1 : 0;
          expect(own.length, `${where}: stops of ${name}`).toBeGreaterThan(least);
          if (system === "metro") continue;
          for (let i = 0; i < path.length; i += 2) {
            const [x, y] = [path[i] as number, path[i + 1] as number];
            expect(
              blocks.some((p) => holds(p, x, y)),
              `${where}: ${name} at ${x}, ${y}`,
            ).toBe(false);
          }
          for (const n of own) {
            const s = stops[n] as TransitStop;
            const at = along(path, s.x, s.y);
            for (let i = 0; i < parts.length; i += PART_STRIDE) {
              if (parts[i + 2] !== 0) continue;
              const inside = at > (parts[i] as number) && at < (parts[i + 1] as number);
              expect(inside, `${where}: a stop of ${name} on a crossing`).toBe(false);
            }
          }
        }
      }
    }
  });

  test("stairs and shelters stand on the pavement, next to the road", () => {
    for (const seed of seeds) {
      for (const island of bigOnes(makeCity(withSettings({ ...ALL, seed })))) {
        const { kerbs, stops } = island.transit;
        for (const system of ["express", "metro", "bus"]) {
          const own = kerbs.filter((k) => k.system === system).length;
          const count = stops.filter((s) => s.system === system).length;
          // Two per stop, less along the water, where there is only one pavement.
          expect(own / count, system).toBeGreaterThan(system === "metro" ? 2.5 : 1.25);
        }
        for (const { x, y, dx, dy, block, system } of kerbs) {
          // The way into the railway lies on the verge beside its cutting: see `railway.test.ts`.
          if (system === "train") continue;
          const p = polyAt(island.blocks, block);
          expect(holds(p, x - dy * 1.5, y + dx * 1.5)).toBe(true);
          expect(holds(p, x + dy * 1.5, y - dx * 1.5)).toBe(false);
        }
      }
    }
  });

  test("nearly everyone lives near a stop, and the metro goes on to the next island", () => {
    for (const seed of seeds) {
      const city = makeCity(withSettings({ ...ALL, seed }));
      for (const island of bigOnes(city)) {
        let [homes, served] = [0, 0];
        blocksOf(island).forEach((p, b) => {
          const zone = ZONES[island.blocks.kind[b] as number] as string;
          if (["countryside", "airport", "parks"].includes(zone)) return;
          const [x, y] = centroid(p);
          homes++;
          if (island.transit.stops.some((s) => Math.hypot(s.x - x, s.y - y) < 500)) served++;
        });
        expect(served / homes, `${seed}, ${island.name}`).toBeGreaterThan(0.88);
      }
      // Each island digs its own half, up to the same spot.
      const ends = linesOf(city)
        .filter((l) => l.system === "metro" && l.name === "X")
        .map((l) => [...l.path.slice(-2)].map(Math.round).join());
      expect(ends.length).toBeGreaterThan(3);
      for (const end of ends) expect(ends.filter((e) => e === end).length, end).toBe(2);
    }
  });

  test("under the ground every metro station has room for its platforms, and a map without has none", () => {
    const solids = (city: City) =>
      city.islands.flatMap((i) => undergroundSolids(i.transit).map((f) => f.data));
    const city = makeCity({ ...small, ...ALL });
    for (const { transit } of bigOnes(city)) {
      for (const line of transit.lines.filter((l) => l.system === "metro")) {
        const track = new Track(line);
        for (const n of line.stops) {
          const s = transit.stops[n] as TransitStop;
          const at = along(line.path, s.x, s.y);
          expect(Math.min(at, track.long - at), line.name).toBeGreaterThan(STOP_LONG.metro / 2);
        }
      }
    }
    const numbers = solids(city).flatMap((m) => [
      ...new Float32Array(m.buffer, m.byteOffset, m.byteLength / 4).filter((_, i) => i % 11 < 10),
    ]);
    expect(numbers.length).toBeGreaterThan(10_000);
    expect(numbers.every(Number.isFinite)).toBe(true);
    const without = makeCity({ ...small, "transit-mix": "tram" });
    expect(solids(without).every((m) => m.length === 0)).toBe(true);
  });

  test("without buses there is no bus station", () => {
    const stations = (settings: Settings) =>
      bigOnes(makeCity(withSettings(settings))).map((i) => i.station >= 0);
    expect(stations({})).toEqual([true, true, true]);
    expect(stations({ "bus-lines": 0 })).toEqual([false, false, false]);
  });
});

describe("loose trees", () => {
  test("none stands outside its lot, also where a block bends round the airport", () => {
    const city = makeCity(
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
    const city = makeCity(small);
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
    expect(makeCity({ ...small, people: 5, "parked-cars": 5 }).code).toBe(city.code);
  });
});

describe("variety", () => {
  test("no design fills a zone, and never three the same in a row", () => {
    const city = makeCity(defaults());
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
    const city = makeCity(withSettings(own));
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
    const normal = makeCity(defaults());
    const names = of(normal);
    expect(names.filter((n) => n.startsWith("school-")).length).toBeGreaterThan(8);
    expect(names.filter((n) => n.startsWith("hospital-")).length).toBeGreaterThan(2);
    // Whoever looks for a hospital finds one of these, with its own look.
    const main = normal.islands[0] as City["islands"][0];
    for (const p of main.places.filter((o) => o.kind === "hospital")) {
      expect(DESIGNS[main.buildingKind[p.building] as number]?.name).toMatch(/^hospital/);
    }
    const none = of(makeCity(withSettings({ schools: 0, "hospital-plots": 0 })));
    expect(none.some((n) => /^(school|hospital)-/.test(n))).toBe(false);
  });

  test("without variety a zone has one design", () => {
    const city = makeCity({ ...small, "building-variety": 0, "district-themes": 0 });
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
    const city = makeCity(withSettings({ "island-count": 7, "bridges-per-link": 3 }));
    const kinds = city.bridges.map((b) => b.kind);
    expect(new Set(kinds).size).toBeGreaterThan(3);
    kinds.forEach((kind, i) => {
      if (i > 0) expect(kind).not.toBe(kinds[i - 1]);
    });
    const arches = makeCity({ ...small, "bridge-design": "arch" });
    expect(new Set(arches.bridges.map((b) => b.kind))).toEqual(new Set(["arch"]));
  });

  test("a beach has towels, a harbour has containers, and both can be bare", () => {
    const count = (city: City, spot: number) =>
      city.islands.reduce((n, i) => n + i.spotKind.filter((k) => k === spot).length, 0);
    const busy = makeCity({ ...small, "downtown-place": "centre" });
    for (const spot of [SPOT.towel, SPOT.parasol, SPOT.container, SPOT.ship, SPOT.wheel]) {
      expect(count(busy, spot)).toBeGreaterThan(0);
    }
    const none = { "beach-life": 0, "harbour-life": 0, "river-life": 0, piers: 0, marinas: 0 };
    const bare = makeCity({ ...small, ...none, "downtown-place": "centre" });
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
      makeCity(withSettings({ "funfair-piers": n, "district-themes": 0 }))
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
    const city = makeCity({ ...small, "fire-hydrants": 20_000, "park-trees": 5_000 });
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
