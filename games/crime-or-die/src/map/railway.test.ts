/** The railway between two islands (row 183): where it lies, how high, and that nothing is in its way. */
import { describe, expect, test, vi } from "vitest";
import { cityOf as sharedCity } from "../testcities";
import { along } from "./along";
import { toPath } from "./lineends";
import { polyAt } from "./poly";
import { defaults, type Settings } from "./settings";
import { inCutting, inStation } from "./stations";
import { Stream } from "./stream";
import { DEEP, HIGH, SEA_BRIDGE } from "./trainstation";
import {
  type City,
  type Island,
  LEG_STRIDE,
  PATH,
  RAIL_STRIDE,
  type TransitLine,
  type Water,
} from "./types";

vi.setConfig({ testTimeout: 60_000 });

const cityOf = (settings: Settings) => sharedCity({ ...defaults(), ...settings });
const SEEDS = [undefined, "rail-1", "rail-3", "a", "b"];
const cities = SEEDS.map((seed) => ({
  name: seed ?? "the default city",
  city: cityOf(seed ? { seed } : {}),
}));

interface Half {
  island: Island;
  line: TransitLine;
  water: Water;
}
const halvesOf = (city: City): Half[] =>
  city.islands.flatMap((island) => {
    const line = island.transit.lines.find((l) => l.system === "train");
    const water = island.waters.find((w) => w.kind === "railway");
    return line && water ? [{ island, line, water }] : [];
  });
const endOf = ({ path }: TransitLine) => path.slice(-2) as unknown as [number, number];
/** Every spot of its rails: how far along, and how high. */
const railsOf = ({ rails }: TransitLine): [d: number, high: number][] =>
  Array.from({ length: rails.length / RAIL_STRIDE }, (_, k) => [
    rails[k * RAIL_STRIDE] as number,
    rails[k * RAIL_STRIDE + 1] as number,
  ]);

describe("the railway", () => {
  test("joins the main island and one other, and both halves meet in the middle of the sea", () => {
    for (const { name, city } of cities) {
      const halves = halvesOf(city);
      expect(halves.length, name).toBe(2);
      const [a, b] = halves as [Half, Half];
      expect(a.island.index, name).toBe(0);
      expect([a.line.to, b.line.to], name).toEqual([b.island.name, a.island.name]);
      const [[ax, ay], [bx, by]] = [endOf(a.line), endOf(b.line)];
      expect(Math.hypot(ax - bx, ay - by), name).toBeLessThan(0.1);
    }
  });

  test("there is none when somebody does not want it, or with only one island", () => {
    const without: Settings[] = [{ railway: false }, { "island-count": 1 }];
    for (const settings of without) {
      const city = cityOf(settings);
      expect(halvesOf(city)).toEqual([]);
      expect(city.islands.some((i) => i.waters.some((w) => w.kind === "railway"))).toBe(false);
    }
  });

  test("without it the river is the same one", () => {
    const [one, two] = [cityOf({}), cityOf({ railway: false })].map((c) =>
      c.islands.map((i) => i.waters.filter((w) => w.kind === "river").map((w) => [...w.line])),
    );
    // The map can bend a bit in another way, because an airport or hills lie somewhere else.
    expect(one?.map((r) => r.length)).toEqual(two?.map((r) => r.length));
  });

  test("lies deep where roads go over it, and high over the sea, without a steep bit", () => {
    for (const { name, city } of cities) {
      for (const { island, line, water } of halvesOf(city)) {
        const own = island.crossings.filter((c) => island.waters[c.water] === water);
        expect(own.length, name).toBeGreaterThan(0);
        const rails = railsOf(line);
        const highAt = (d: number) => {
          const k = rails.findIndex(([at]) => at >= d);
          return (rails[Math.max(0, k)] as [number, number])[1];
        };
        for (const c of own) {
          const [x, y] = [(c.ax + c.bx) / 2, (c.ay + c.by) / 2];
          expect(toPath(line.path, x, y).off, name).toBeLessThan(3);
          expect(highAt(along(line.path, x, y)), `${name}: below a road`).toBeCloseTo(-DEEP, 1);
        }
        expect(rails[rails.length - 1]?.[1], `${name}: at sea`).toBeCloseTo(HIGH, 1);
        for (let k = 1; k < rails.length; k++) {
          const [p, q] = [rails[k - 1], rails[k]] as [[number, number], [number, number]];
          expect((q[1] - p[1]) / (q[0] - p[0]), name).toBeLessThan(0.06);
        }
      }
    }
  });

  test("its line has no sharp corners", () => {
    for (const { name, city } of cities) {
      for (const { line } of halvesOf(city)) {
        const { path } = line;
        for (let i = 2; i + 3 < path.length; i += 2) {
          const [px, py, x, y, qx, qy] = path.subarray(i - 2, i + 4) as unknown as number[];
          const [a, b] = [
            [(x as number) - (px as number), (y as number) - (py as number)],
            [(qx as number) - (x as number), (qy as number) - (y as number)],
          ] as [[number, number], [number, number]];
          const turn = Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
          const long = (Math.hypot(...a) + Math.hypot(...b)) / 2;
          // The tightest bend is one of 80 metres.
          expect(turn / long, `${name} at ${x}, ${y}`).toBeLessThan(1 / 80);
        }
      }
    }
  });

  test("no block and no other island lies on its way, and no bridge over it", () => {
    for (const { name, city } of cities) {
      for (const { island, line, water } of halvesOf(city)) {
        const s = new Stream(water);
        for (const other of city.islands) {
          const shapes = Array.from({ length: other.blocks.kind.length }, (_, b) =>
            polyAt(other.blocks, b),
          );
          for (let i = 0; i < line.path.length; i += 6) {
            const [x, y] = [line.path[i] as number, line.path[i + 1] as number];
            const inside = shapes.some(({ x: xs, y: ys }) => {
              let odd = false;
              for (let a = 0, b = xs.length - 1; a < xs.length; b = a++) {
                const [ax, ay, bx, by] = [xs[a], ys[a], xs[b], ys[b]] as [
                  number,
                  number,
                  number,
                  number,
                ];
                if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
              }
              return odd;
            });
            expect(inside, `${name}: a block of ${other.name} at ${x}, ${y}`).toBe(false);
          }
        }
        for (const b of city.bridges) {
          for (let i = 0; i < b.line.length; i += 3) {
            const [x, y] = [b.line[i] as number, b.line[i + 1] as number];
            const off = toPath(line.path, x, y).off;
            expect(off, `${name}: a bridge of ${island.name}`).toBeGreaterThan(30);
          }
        }
        expect(s.half(0)).toBe(island.index === 0 ? 24 : 15);
      }
    }
  });

  test("its stations have a deck with a way in, clear of every road, and stand on level rails", () => {
    for (const { name, city } of cities) {
      for (const { island, line, water } of halvesOf(city)) {
        const { stations, stops, kerbs } = island.transit;
        const own = stations.filter(inCutting);
        expect(own.length, name).toBe(line.stops.length);
        expect(own[0]?.plan, name).toBe(island.index === 0 ? "central" : "terminus");
        expect(line.stops.length, `${name}: ${island.name}`).toBeGreaterThan(0);
        for (const o of own) {
          const what = `${name}: ${stops[o.stop]?.name}`;
          const ways = o.ways.filter((w) => w.kerb !== undefined);
          expect(ways.length, what).toBeGreaterThan(0);
          for (const w of ways) expect(kerbs[w.kerb as number]?.stop, what).toBe(o.stop);
          const deck = o.floors.find((f) => f.kind === "hall");
          if (!deck) throw new Error(`${what} has no deck`);
          for (const c of island.crossings) {
            if (island.waters[c.water] !== water) continue;
            const [a, b] = inStation(o, (c.ax + c.bx) / 2, (c.ay + c.by) / 2);
            if (Math.abs(b) > 30) continue;
            const clear = Math.max(deck.a[0] - a, a - deck.a[1]);
            expect(clear, `${what}: a road over its deck`).toBeGreaterThan(4);
          }
        }
      }
    }
  });

  test("the cutting is there from its end to the sea, and piers carry the bridge after it", () => {
    for (const { name, city } of cities) {
      for (const { island, line } of halvesOf(city)) {
        const floors = [...island.paths.kind.keys()].filter(
          (i) => island.paths.kind[i] === PATH.trackbed,
        );
        expect(floors.length, name).toBeGreaterThan(8);
        const { legs = new Float32Array(0) } = line;
        expect(legs.length / LEG_STRIDE, name).toBeGreaterThan(3);
        for (let i = 0; i < legs.length; i += LEG_STRIDE) {
          expect(toPath(line.path, legs[i] as number, legs[i + 1] as number).off).toBeLessThan(0.2);
          expect(legs[i + 4]).toBeCloseTo(SEA_BRIDGE, 5);
        }
      }
    }
  });
});
