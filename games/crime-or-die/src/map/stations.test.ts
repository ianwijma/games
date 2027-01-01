import { describe, expect, test, vi } from "vitest";
import { along } from "./along";
import { makeCity } from "./generate";
import { holds, polyAt } from "./poly";
import { defaults, type Settings } from "./settings";
import { inStation, onMap, PLATFORM, stationAt, TRAIN } from "./stations";
import { OFF_CROSSING, STOP_LONG } from "./transit/drive";
import {
  RAIL_STRIDE,
  STATION_PLANS,
  type Station,
  type StationFloor,
  type StationSpot,
  type StationWay,
  type Transit,
  type TransitStop,
} from "./types";

vi.setConfig({ testTimeout: 60_000 });

const city = (settings: Settings) =>
  makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro", ...settings });
const cities = ["dusk-4821", "a", "b", "c", "d"].map((seed) => ({ seed, map: city({ seed }) }));

interface Case {
  t: Transit;
  s: Station;
  stop: TransitStop;
  where: string;
}
const all: Case[] = cities.flatMap(({ seed, map }) =>
  map.islands.flatMap(({ transit: t }) =>
    t.stations.map((s) => {
      const stop = t.stops[s.stop] as TransitStop;
      return { t, s, stop, where: `${seed}: ${stop.system} ${stop.name}, ${s.plan}` };
    }),
  ),
);
const rail = all.filter(({ stop }) => stop.system !== "tram");
/** All stations at the same stop: metro lines that meet share their stairs. */
const group = ({ t, s }: Case) => t.stations.filter((o) => o.stop === s.stop);

type World = [x: number, y: number, z: number];
const world = (o: Station, [a, b, z]: StationSpot): World => [...onMap(o, a, b), o.ground + z];

/** A floor or a way of a station, as something to stand on. */
type Node =
  | { o: Station; f: StationFloor; w?: undefined }
  | { o: Station; f?: undefined; w: StationWay };

/** Whether you can step from the end of a way at `p` onto this one. */
function touches({ o, f, w }: Node, [x, y, z]: World): boolean {
  if (f) {
    const [a, b] = inStation(o, x, y);
    const level = Math.abs(z - o.ground - f.z) < 0.4;
    return level && a > f.a[0] - 0.7 && a < f.a[1] + 0.7 && b > f.b[0] - 0.7 && b < f.b[1] + 0.7;
  }
  const [[ax, ay, az], [bx, by, bz]] = [world(o, w.from), world(o, w.to)];
  const len = Math.hypot(bx - ax, by - ay);
  const d = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len;
  const off = Math.abs((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / len;
  if (d < -0.8 || d > len + 0.8 || off > w.wide / 2 + 0.7) return false;
  return Math.abs(az + ((bz - az) * Math.min(len, Math.max(0, d))) / len - z) < 0.6;
}

describe("stations", () => {
  test("you can walk from the street to every platform, and to every hall on the way", () => {
    for (const c of rail) {
      const nodes = group(c).flatMap((o): Node[] => [
        ...o.floors.map((f) => ({ o, f })),
        ...o.ways.map((w) => ({ o, w })),
      ]);
      const joined = (p: Node, q: Node): boolean => {
        const { w } = p;
        if (w) return touches(q, world(p.o, w.from)) || touches(q, world(p.o, w.to));
        if (!q.f || p.o !== q.o || Math.abs(p.f.z - q.f.z) > 0.3) return false;
        const meet = (s: readonly [number, number], r: readonly [number, number]) =>
          s[0] < r[1] + 0.1 && s[1] > r[0] - 0.1;
        return meet(p.f.a, q.f.a) && meet(p.f.b, q.f.b);
      };
      const todo = nodes.filter((n) => n.w?.kerb !== undefined);
      expect(todo.length, `${c.where}: ways in`).toBeGreaterThan(0);
      const seen = new Set(todo);
      for (const n of todo) {
        for (const o of nodes) {
          if (seen.has(o) || !(joined(n, o) || joined(o, n))) continue;
          seen.add(o);
          todo.push(o);
        }
      }
      const lost = nodes.filter((n) => !seen.has(n)).map((n) => n.f?.kind ?? n.w?.kind);
      expect(lost, c.where).toEqual([]);
    }
  });

  test("no stairs are too steep, and none cut through a train", () => {
    for (const c of rail) {
      for (const w of c.s.ways) {
        const len = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]);
        const steep = Math.abs(w.to[2] - w.from[2]) / len;
        expect(steep, `${c.where}: ${w.kind}`).toBeLessThan(w.kind === "crossing" ? 0.25 : 0.6);
        for (let k = 0; k <= len; k += 0.5) {
          const t = k / len;
          const mix = (i: 0 | 1 | 2) => w.from[i] + (w.to[i] - w.from[i]) * t;
          const [x, y, z] = world(c.s, [mix(0), mix(1), mix(2)]);
          for (const o of group(c)) {
            const [a, b] = inStation(o, x, y);
            const up = z - o.ground - o.rails;
            const inside =
              Math.abs(a) < 58 &&
              up > -2.2 &&
              up < TRAIN.high &&
              Math.abs(Math.abs(b) - o.apart) < TRAIN.half + w.wide / 2 - 0.2;
            expect(inside, `${c.where}: ${w.kind} from ${w.from} to ${w.to}`).toBe(false);
          }
        }
      }
    }
  });

  test("every train stops along a platform, on the side of its doors", () => {
    for (const { t, stop, where } of all) {
      t.lines.forEach((line, l) => {
        if (line.system === "bus" || !line.stops.includes(t.stops.indexOf(stop))) return;
        const s = stationAt(t, t.stops.indexOf(stop), l) as Station;
        // Where nothing is built for a tram, you get on from the road.
        if (s.plan === "road") return;
        const edges = s.floors.filter((f) => f.kind === "platform").flatMap((f) => [...f.b]);
        for (const side of [-1, 1]) {
          const gap = Math.min(...edges.map((b) => Math.abs(b - side * s.apart)));
          expect(gap, `${where}: from the train to the platform`).toBeLessThan(1.9);
          expect(gap, `${where}: from the train to the platform`).toBeGreaterThan(1.4);
        }
        // All along it the rails are level, and as far apart as the platforms need.
        if (line.system === "tram") return;
        const at = along(line.path, s.x, s.y);
        const { half } = PLATFORM[line.system];
        for (let i = 0; i < line.rails.length; i += RAIL_STRIDE) {
          const [d, high, apart] = line.rails.subarray(i, i + 3) as unknown as World;
          if (Math.abs(d - at) > half) continue;
          expect(high, `${where}: height of the rails`).toBeCloseTo(s.ground + s.rails, 2);
          expect(apart, `${where}: gap of the rails`).toBeCloseTo(s.apart, 3);
        }
      });
    }
  });

  test("the rails run from end to end without a jump", () => {
    for (const { seed, map } of cities) {
      for (const line of map.islands.flatMap((i) => i.transit.lines)) {
        const where = `${seed}: ${line.name}`;
        if (line.system === "bus") {
          expect(line.rails.length, where).toBe(0);
          continue;
        }
        expect(line.rails[0], where).toBe(0);
        for (let i = RAIL_STRIDE; i < line.rails.length; i += RAIL_STRIDE) {
          const [d0, , apart0] = line.rails.subarray(i - RAIL_STRIDE, i) as unknown as World;
          const [d1, , apart1] = line.rails.subarray(i, i + RAIL_STRIDE) as unknown as World;
          expect(d1, where).toBeGreaterThan(d0);
          expect(Math.abs(apart1 - apart0) / (d1 - d0), where).toBeLessThan(0.35);
        }
      }
    }
  });

  test("two stations after each other never look the same", () => {
    for (const { seed, map } of cities) {
      for (const { transit: t } of map.islands) {
        t.lines.forEach((line, l) => {
          if (line.system !== "metro" && line.system !== "express") return;
          const own = line.stops.map((n) => stationAt(t, n, l) as Station);
          for (let k = 1; k < own.length; k++) {
            const [p, q] = [own[k - 1] as Station, own[k] as Station];
            expect(p.plan === q.plan && p.look === q.look, `${seed}: ${line.name}, ${k}`).toBe(
              false,
            );
          }
        });
      }
    }
  });

  test("every plan comes up somewhere", () => {
    const seen = new Set(all.map(({ s }) => s.plan));
    for (const plan of Object.values(STATION_PLANS).flat()) expect(seen, plan).toContain(plan);
  });

  test("nothing stands in the stairs or in the way of a car", () => {
    for (const { s, stop, where } of all) {
      const solid = s.things.filter(
        (t) => !["roof", "gates", "shelter", "column"].includes(t.kind),
      );
      for (const w of s.ways.filter((v) => v.kind === "stairs" || v.kind === "shaft")) {
        for (const end of [w.from, w.to]) {
          for (const t of solid) {
            const hit =
              Math.abs(t.z - end[2]) < 1 &&
              end[0] > t.a[0] &&
              end[0] < t.a[1] &&
              end[1] > t.b[0] &&
              end[1] < t.b[1];
            expect(hit, `${where}: ${t.kind} in the stairs`).toBe(false);
          }
        }
      }
      if (stop.system !== "tram" || !["boulevard", "thin", "staggered", "end"].includes(s.plan))
        continue;
      const back = Math.max(...s.floors.flatMap((f) => f.b.map(Math.abs)));
      expect(stop.half - back, `${where}: room for a car`).toBeGreaterThan(2.9);
    }
  });

  test("a stop on the street lies on a straight road, well away from every crossing", () => {
    let count = 0;
    const wrong: string[] = [];
    for (const { map } of cities) {
      for (const { blocks, transit: t } of map.islands) {
        const shapes = Array.from({ length: blocks.kind.length }, (_, b) => polyAt(blocks, b));
        for (const stop of t.stops) {
          // These two do not lie on a street.
          if (stop.system === "metro" || stop.system === "train") continue;
          count++;
          const reach = STOP_LONG[stop.system] / 2 + OFF_CROSSING[stop.system][1] - 4;
          for (const side of [1, -1]) {
            // Along the pavement it is one and the same block, or there is no block at all.
            const seen = new Set<number>();
            for (let d = -reach; d <= reach; d += reach / 8) {
              const off = side * (stop.half + 2.4);
              const [x, y] = [
                stop.x + stop.dx * d - stop.dy * off,
                stop.y + stop.dy * d + stop.dx * off,
              ];
              seen.add(shapes.findIndex((p) => holds(p, x, y)));
            }
            if (seen.size > 1) wrong.push(`${stop.system} ${stop.name} at ${stop.x}, ${stop.y}`);
          }
        }
      }
    }
    expect(count).toBeGreaterThan(500);
    // Along open land a block can lie a bit back from the road.
    expect(wrong.length, wrong.join()).toBeLessThan(count * 0.004);
  });

  test("an exit with trains for one direction leads to that platform only", () => {
    let split = 0;
    for (const c of rail) {
      for (const w of c.s.ways) {
        const kerb = w.kerb === undefined ? undefined : c.t.kerbs[w.kerb];
        if (!kerb) continue;
        expect(kerb.stop, c.where).toBe(c.s.stop);
        if (kerb.serves === 0) continue;
        split++;
        expect(Math.sign(w.from[1]), c.where).toBe(kerb.serves);
      }
    }
    expect(split).toBeGreaterThan(5);
  });
});
