import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Viaduct } from "../map/types";
import { DECK_HIGH, Highline, RAISED } from "../map/viaducts";
import type { Body } from "./body";
import { Flow } from "./flow";
import { feetOf } from "./highways";

vi.setConfig({ testTimeout: 60_000 });

// Without the islands that have no bridge. They have no highways, but with their roads other cars drive on the decks here.
const city = makeCity({
  ...{ ...defaults(), ...RAISED },
  ...{ seed: "a", "more-centres": "none", railway: false },
  ...{ "nature-island": false, "boat-islands": "none" },
});
const all = city.islands.flatMap((i) => i.viaducts);
/** One with a full interchange: on and off, both ways. */
const own = all.find((v) => v.ramps.length >= 4) as Viaduct;
const line = new Highline(own.line);
const middle = line.spot(
  ((own.ramps[0]?.from ?? 0) + Math.max(...own.ramps.slice(0, 4).map((r) => r.to))) / 2,
);

describe("highways on legs", () => {
  test("they are off: a normal map has none", () => {
    expect(makeCity(defaults()).islands.flatMap((i) => i.viaducts)).toEqual([]);
  });

  test("they climb no steeper than a real ramp, and lie high enough for a lorry", () => {
    expect(all.length).toBeGreaterThan(3);
    for (const v of all) {
      const l = new Highline(v.line);
      for (let s = 5; s < l.long; s += 5) {
        expect(Math.abs(l.spot(s).z - l.spot(s - 5).z)).toBeLessThan(0.46);
      }
      if (!v.ring) {
        expect(l.spot(0).z).toBe(0);
        expect(l.spot(l.long).z).toBe(0);
      }
      for (let i = 0; i < v.legs.length; i += 5) {
        expect(v.legs[i + 4] as number).toBeGreaterThan(5.6);
      }
      // As many ways on as off, or you could not get back.
      const off = v.ramps.filter((r) => r.off).length;
      expect(v.ramps.length - off).toBe(off);
    }
  });

  test("where two of them cross, one lies a whole level higher", () => {
    let crossed = 0;
    for (const { viaducts } of city.islands) {
      for (const a of viaducts) {
        const l = new Highline(a.line);
        for (const b of viaducts) {
          if (a === b) continue;
          for (let i = 0; i < b.line.length; i += 3) {
            const [x, y, z] = b.line.subarray(i, i + 3) as unknown as [number, number, number];
            const at = l.nearest(x, y, 4);
            if (!at) continue;
            const other = l.spot(at.s).z;
            if (z < 0.5 || other < 0.5) continue;
            crossed++;
            expect(Math.abs(z - other)).toBeGreaterThan(5.5);
          }
        }
      }
    }
    expect(crossed).toBeGreaterThan(0);
  });

  test("one goes all round an island, and you never have to get off it", () => {
    const plan = { seed: "a", "main-road-plan": "shore-ring" };
    const round = makeCity({ ...defaults(), ...RAISED, ...plan });
    const rings = round.islands.flatMap((i) => i.viaducts.filter((v) => v.ring));
    expect(rings.length).toBeGreaterThan(0);
    const longest = Math.max(...rings.map((v) => new Highline(v.line).long));
    expect(longest).toBeGreaterThan(5000);
    const { roads } = new Flow(round);
    for (const s of roads.stretches.filter((o) => o.deck)) {
      for (const lane of roads.lanesOf(s, 1)) {
        const turns = roads.turns(lane);
        expect(turns.length, "a way on").toBeGreaterThan(0);
        for (const { line: bend } of turns) {
          const n = lane.line.x.length - 1;
          const [dx, dy] = [
            (lane.line.x[n] as number) - (bend.x[0] as number),
            (lane.line.y[n] as number) - (bend.y[0] as number),
          ];
          expect(Math.hypot(dx, dy)).toBeLessThan(0.1);
        }
      }
    }
  });

  test("cars drive over them and take the ramps, and nobody touches anybody", () => {
    const flow = new Flow(city);
    Object.assign(flow, { cars: 30, walkers: 0, hour: 17 });
    const r = 260;
    const view = { x0: middle.x - r, y0: middle.y - r, x1: middle.x + r, y1: middle.y + r };
    const feet = [...feetOf(own)];
    const last = new Map<Body, number>();
    const [ups, downs, high] = [new Set<Body>(), new Set<Body>(), new Set<Body>()];
    let [speed, looked, touching, below, jumps, inside] = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 1800; k++) {
      flow.advance(100 + k * 0.1, view);
      if (k < 20 || k % 3 !== 0) continue;
      for (const b of flow.bodies) {
        const before = last.get(b);
        if (before !== undefined && Math.abs(before - b.h) > 1.2) jumps++;
        if (before !== undefined && before < 0.5 && b.h >= 0.5) ups.add(b);
        if (before !== undefined && before > 0.5 && b.h <= 0.5) downs.add(b);
        last.set(b, b.h);
        if (b.h > DECK_HIGH - 1) {
          high.add(b);
          speed += b.v;
          looked++;
        }
        if (b.h < 0.3) {
          for (const f of feet) {
            if (Math.abs(f.x - b.x) + Math.abs(f.y - b.y) > 14) continue;
            const [ex, ey] = [b.x - f.x, b.y - f.y];
            const [a, c] = [ex * f.dx + ey * f.dy, ey * f.dx - ex * f.dy];
            if ("z" in f && (f.z as number) < 0.6) continue;
            if (Math.abs(a) < f.long && Math.abs(c) < f.wide + 0.5) inside++;
          }
        }
      }
      for (const [i, a] of flow.bodies.entries()) {
        for (const b of flow.bodies.slice(i + 1)) {
          if (Math.abs(a.h - b.h) > 2.5 || Math.hypot(a.x - b.x, a.y - b.y) > 2) continue;
          if (Math.max(a.h, b.h) > 0.3) touching++;
          else below++;
        }
      }
    }
    expect(high.size).toBeGreaterThan(20);
    expect(speed / looked).toBeGreaterThan(9);
    expect(jumps).toBe(0);
    expect(ups.size).toBeGreaterThan(3);
    expect(downs.size).toBeGreaterThan(3);
    expect(touching / looked, "on the highway and its ramps").toBeLessThan(0.0005);
    // In the streets below it is the same known gap as in `flow.test.ts`: two that squeeze past each other at a fork.
    expect(below / looked, "in the streets below").toBeLessThan(0.01);
    expect(inside / looked).toBeLessThan(0.002);
  });
});
