/** How much in a city differs: its designs, bridges, beaches and piers, and how much stands on its streets. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { indexPatches, thingPatch } from "../draw/meshes";
import { finish } from "./bites";
import { DESIGNS, LANDMARK } from "./designs";
import { makeCity } from "./generate";
import { toPath } from "./lineends";
import { MANSIONS } from "./mansiondesigns";
import { AIRPORT, defaults, type Settings, ZONES } from "./settings";
import { bigOnes, joined, small, withSettings } from "./testing/testmap";
import { measure, THINGS, thingsOnBlock, thingsOnLot } from "./things";
import { type City, SPOT, SPOT_STRIDE } from "./types";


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
