/** What has to be right on the map of every seed. These tests share the maps of a few seeds. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { DESIGNS } from "./designs";
import { makeCity } from "./generate";
import { LANDMARK_SPOT } from "./landmarks";
import { polyAt } from "./lots";
import { Ways } from "./network";
import { holds, type Poly } from "./poly";
import { AIRPORT, type Settings, ZONES } from "./settings";
import { Stream } from "./stream";
import { bigOnes, small, withSettings } from "./testing/testmap";
import { THEMES } from "./themes";
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  FIELD_STRIDE,
  type Island,
  PATH,
  type PlaceKind,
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
      for (const island of bigOnes(cityOf(withSettings({ seed })))) {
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
      for (const island of bigOnes(cityOf(withSettings(settings)))) {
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
      for (const island of bigOnes(cityOf(withSettings({ seed })))) {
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
      const city = cityOf(withSettings({ "river-bridge-gap": gap }));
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
    for (const i of cityOf(withSettings(none)).islands) expect(i.waters).toEqual([]);
    const across = cityOf(withSettings({ ...dry, "river-route": "across" }));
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
      const city = cityOf(withSettings({ seed }));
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

  test("no bridge road and no river runs through it, and you can leave it out", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const city = cityOf(withSettings({ seed }));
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
    const none = cityOf(withSettings({ airports: 0 }));
    expect(fieldsOf(none, SPORT.runway)).toEqual([]);
    const more = cityOf(withSettings({ airports: 3 }));
    expect(more.islands.flatMap(airportOf).length).toBeGreaterThan(1);
  });
});

describe("districts", () => {
  test("every themed district has its landmark, in a zone where the theme belongs", () => {
    // On a rare odd plot there is no room for it.
    const missing: string[] = [];
    for (const seed of ["a", "b", "c"]) {
      for (const island of bigOnes(cityOf(withSettings({ seed })))) {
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
    const city = cityOf(withSettings({ "island-count": 5 }));
    const names = city.islands.flatMap((i) => i.districts.map((d) => d.name));
    expect(names.length).toBeGreaterThan(30);
    expect(new Set(names).size).toBe(names.length);
    const plain = cityOf({ ...small, "district-themes": 0 });
    expect(plain.islands.flatMap((i) => i.districts).every((d) => d.theme === -1)).toBe(true);
  });

  test("a theme shows in the buildings of its district", () => {
    // Over a few maps, or a theme can be missing.
    let [slabs, homes] = [0, 0];
    const slab = DESIGNS.findIndex((d) => d.name === "slab-flats");
    const estate = THEMES.findIndex((t) => t.name === "Slab Estate");
    for (const seed of ["a", "b", "c", "d"]) {
      for (const island of cityOf(withSettings({ seed })).islands) {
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

describe("places", () => {
  const of = (island: Island, kind: PlaceKind) => island.places.filter((p) => p.kind === kind);
  const apart = (list: { x: number; y: number }[]) =>
    Math.min(
      Infinity,
      ...list.flatMap((a, i) => list.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y))),
    );

  test("every island has what a day needs, and the main island more of it", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const city = cityOf(withSettings({ seed }));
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
      for (const island of cityOf(withSettings({ seed })).islands) {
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
      for (const island of cityOf(withSettings({ seed })).islands) {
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
    const none = cityOf({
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
      cityOf({ ...small, "bank-density": density }).islands.flatMap((i) => of(i, "bank")).length;
    expect(banks(200)).toBeGreaterThan(banks(100) * 1.4);
  });
});

describe("roads and transit", () => {
  const seeds = ["a", "b", "c"];

  test("the main roads of an island all hang together, also over the water", () => {
    for (const seed of seeds) {
      for (const island of cityOf(withSettings({ seed })).islands) {
        // The nature island has none.
        if (island.walks) continue;
        const ways = new Ways(island.roads);
        const { far } = ways.from(0, () => 1);
        expect(far.length).toBeGreaterThan(20);
        expect(far.every(Number.isFinite), `${seed}, ${island.name}`).toBe(true);
      }
    }
  });
});
