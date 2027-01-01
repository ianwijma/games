/** Buses, trams and the metro, and a second city. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { undergroundSolids } from "../draw/underground";
import { Track } from "../traffic/track";
import { along } from "./along";
import { boardOf, titleOf } from "./board";
import { makeCity } from "./generate";
import { polyAt } from "./lots";
import { Ways } from "./network";
import { centroid, holds } from "./poly";
import { type Settings, ZONES } from "./settings";
import { bigOnes, small, withSettings } from "./testing/testmap";
import { STOP_LONG } from "./transit/drive";
import { type City, type Island, PART_STRIDE, ROAD, type TransitStop } from "./types";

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
      const [hub] = cityOf(withSettings({ seed, "more-centres": "city" })).islands;
      const downtowns = groups(hub as Island, zone("downtown"), 330);
      if (downtowns.length > 1) seen++;
      const alone = cityOf(withSettings({ seed, "more-centres": "none" })).islands[0];
      expect(groups(alone as Island, zone("downtown"), 330).length, seed).toBe(1);
    }
    expect(seen).toBeGreaterThan(1);
  });

  test("a town has a name on the map, and a highway joins it", () => {
    let towns = 0;
    for (const seed of ["a", "b", "c"]) {
      for (const island of cityOf(withSettings({ seed, "more-centres": "both" })).islands) {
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

describe("roads and transit", () => {
  const ALL = { "transit-mix": "tram-and-express-and-metro" };
  const seeds = ["a", "b", "c"];
  const blocksOf = (island: Island) =>
    Array.from({ length: island.blocks.kind.length }, (_, b) => polyAt(island.blocks, b));
  const linesOf = (city: City) => city.islands.flatMap((i) => i.transit.lines);

  test("you choose which systems there are, and the dice give a different mix per map", () => {
    const systems = (settings: Settings) =>
      // An island of two kilometres is too short for some lines, so this one is bigger. The railway is no part of the mix.
      [...new Set(linesOf(cityOf({ ...small, "hub-size": 4, ...settings })).map((l) => l.system))]
        .filter((s) => s !== "train")
        .sort()
        .join();
    expect(systems(ALL)).toBe("bus,express,metro,tram");
    expect(systems({ "transit-mix": "tram", "bus-lines": 0 })).toBe("tram");
    expect(systems({ "transit-mix": "none" })).toBe("bus");
    expect(systems({ "transit-mix": "none", "bus-lines": 0 })).toBe("");
    // On one island at a time: every island has its own mix, unless you ask for one for all.
    const perIsland = (settings: Settings) =>
      bigOnes(cityOf(withSettings({ "island-count": 4, ...settings }))).map(({ transit }) =>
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
      for (const { transit, name: island } of bigOnes(cityOf(withSettings({ ...ALL, seed })))) {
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
    const city = cityOf(withSettings({ ...ALL, seed: "a" }));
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
      for (const island of bigOnes(cityOf(withSettings({ ...ALL, seed })))) {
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
      for (const island of bigOnes(cityOf(withSettings({ ...ALL, seed })))) {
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
      const city = cityOf(withSettings({ ...ALL, seed }));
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
    const city = cityOf({ ...small, ...ALL });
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
    const without = cityOf({ ...small, "transit-mix": "tram" });
    expect(solids(without).every((m) => m.length === 0)).toBe(true);
  });

  test("without buses there is no bus station", () => {
    const stations = (settings: Settings) =>
      bigOnes(cityOf(withSettings(settings))).map((i) => i.station >= 0);
    expect(stations({})).toEqual([true, true, true]);
    expect(stations({ "bus-lines": 0 })).toEqual([false, false, false]);
  });
});
