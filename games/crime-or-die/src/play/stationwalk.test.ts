import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { onMap } from "../map/stations";
import { heightAt } from "../map/terrain";
import type { City, Station } from "../map/types";
import { type Stand, StationWalk } from "./stationwalk";

vi.setConfig({ testTimeout: 90_000 });

const mix = { "transit-mix": "tram-and-express-and-metro" };
const cities = ["dusk-4821", "b"].map((seed) => makeCity({ ...defaults(), ...mix, seed }));

interface Case {
  city: City;
  walk: StationWalk;
  own: Station[];
  where: string;
}
const all: Case[] = cities.flatMap((city) =>
  city.islands.flatMap(({ transit }, n) => {
    const stops = new Set(
      transit.stations
        .filter((s) => ["metro", "express"].includes(transit.lines[s.line]?.system ?? ""))
        .map((s) => s.stop),
    );
    return [...stops].map((stop): Case => {
      const own = transit.stations.filter((s) => s.stop === stop);
      const walk = new StationWalk(own, (x, y) => heightAt(city.terrain, x, y));
      return { city, own, walk, where: `${n}: ${transit.stops[stop]?.name}, ${own[0]?.plan}` };
    });
  }),
);

const GRID = 0.4;
/** Everywhere you can get on foot from a spot, over a grid, with the steps the game takes. */
function flood(
  walk: StationWalk,
  x: number,
  y: number,
  at: Stand,
  /** Stops as soon as it has been out on the street and on one of these floors. */
  known: Set<string>,
  name: (s: Stand) => string,
) {
  const keyOf = (i: number, j: number, z: number) => `${i},${j},${Math.round(z / 1.5)}`;
  const seen = new Map<string, Stand>();
  const todo: [number, number, Stand][] = [[0, 0, at]];
  let [street, joins] = [false, false];
  for (let k = 0; k < todo.length && k < 60_000 && !(street && joins); k++) {
    const [i, j, from] = todo[k] as [number, number, Stand];
    joins ||= known.has(name(from));
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      // In two halves, because the game takes steps of a few centimetres.
      const half = walk.fits(x + (i + di / 2) * GRID, y + (j + dj / 2) * GRID, from);
      const to = half && walk.fits(x + (i + di) * GRID, y + (j + dj) * GRID, half);
      if (!to || !half) continue;
      if (to.on.kind === "street" || half.on.kind === "street") {
        street = true;
        continue;
      }
      if (to.on.kind === "rails") continue;
      const key = keyOf(i + di, j + dj, to.z);
      if (seen.has(key)) continue;
      seen.set(key, to);
      todo.push([i + di, j + dj, to]);
    }
  }
  return { stands: [...seen.values()], street };
}

describe("walking through stations", () => {
  test("from the street you get to every platform on foot, without the rails, and out again", () => {
    let ways = 0;
    const lost: string[] = [];
    for (const { walk, own, where } of all) {
      const reached = new Set<string>();
      for (const s of own) {
        for (const w of s.ways) {
          if (w.kerb === undefined) continue;
          const [x, y] = onMap(s, w.from[0], w.from[1]);
          const [ex, ey] = onMap(s, w.to[0], w.to[1]);
          const long = Math.hypot(ex - x, ey - y);
          const at = (d: number): [number, number] => [
            x + ((ex - x) / long) * d,
            y + ((ey - y) / long) * d,
          ];
          // A zebra ends on the refuge in the middle of the road.
          const zebra = w.kind === "crossing";
          const start = zebra ? at(long + 1) : at(0.4);
          const on = walk.enter(...start);
          if (!on) {
            lost.push(`${where}: into ${w.kind}`);
            continue;
          }
          ways++;
          const name = (p: Stand) =>
            p.on.kind === "floor" ? `${own.indexOf(p.on.station)}:${p.on.floor}` : "";
          const { stands, street } = flood(walk, ...start, on, new Set(reached), name);
          if (!street) lost.push(`${where}: out by ${w.kind}`);
          for (const p of stands) if (name(p)) reached.add(name(p));
        }
      }
      own.forEach((s, n) => {
        s.floors.forEach((f, k) => {
          if (f.kind === "platform" && !reached.has(`${n}:${k}`)) {
            lost.push(`${where}: platform ${k} of ${s.plan}`);
          }
        });
      });
    }
    expect(lost).toEqual([]);
    expect(ways).toBeGreaterThan(60);
  });

  test("you cannot walk over a stairwell in the pavement", () => {
    let count = 0;
    for (const { walk, own } of all) {
      for (const s of own) {
        for (const w of s.ways) {
          if (w.kind !== "shaft" || w.kerb === undefined) continue;
          count++;
          const long = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);
          const at = (d: number) =>
            onMap(
              s,
              w.from[0] + ((w.to[0] - w.from[0]) / long) * d,
              w.from[1] + ((w.to[1] - w.from[1]) / long) * d,
            );
          expect(walk.open(...at(-0.5))).toBe(true);
          expect(walk.open(...at(2))).toBe(false);
          expect(walk.open(...at(4))).toBe(false);
        }
      }
    }
    expect(count).toBeGreaterThan(20);
  });

  test("on a hillside at the height of a hall below it, only the stairs lead in and out", () => {
    // Stroud Farms: the street beside it drops as far as its hall lies deep.
    const own = { "downtown-place": "centre", "more-centres": "none", railway: false };
    const city = makeCity({ ...defaults(), ...own });
    const wrong = new Set<string>();
    let level = 0;
    for (const { transit } of city.islands) {
      const metros = transit.stations.filter((s) => transit.lines[s.line]?.system === "metro");
      for (const stop of new Set(metros.map((s) => s.stop))) {
        const own = metros.filter((s) => s.stop === stop);
        const high = (x: number, y: number) => heightAt(city.terrain, x, y);
        const walk = new StationWalk(own, high);
        const name = transit.stops[stop]?.name;
        const mouths = own.flatMap((s) =>
          s.ways
            .filter((w) => w.kerb !== undefined)
            .map((w) => ({ spot: onMap(s, w.from[0], w.from[1]), wide: w.wide })),
        );
        const [x0, y0, x1, y1] = walk.box;
        for (let x = x0; x < x1; x += 0.5) {
          for (let y = y0; y < y1; y += 0.5) {
            const far = mouths.every(({ spot, wide }) => {
              return Math.hypot(spot[0] - x, spot[1] - y) > wide / 2 + 3;
            });
            if (!far) continue;
            const street = high(x, y);
            if (walk.enter(x, y)) wrong.add(`${name}: in`);
            // Nor does a deep stair stop you up there.
            const deep = mouths.every(({ spot }) => Math.hypot(spot[0] - x, spot[1] - y) > 10);
            if (deep && !walk.open(x, y)) wrong.add(`${name}: a wall`);
            for (const station of own) {
              station.floors.forEach((f, floor) => {
                const z = station.ground + f.z;
                if (Math.abs(z - street) > 0.5) return;
                level++;
                const at = walk.under(x, y, { on: { kind: "floor", station, floor }, z });
                if (at?.on.kind === "street") wrong.add(`${name}: out`);
              });
            }
          }
        }
      }
    }
    expect([...wrong]).toEqual([]);
    expect(level).toBeGreaterThan(100);
  });
});
