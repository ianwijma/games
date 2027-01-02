/** Storm drains, bridges over them, quarries and ramps: everything that is not at street level. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { polyAt } from "../map/poly";
import { defaults } from "../map/settings";
import { type City, PATH } from "../map/types";
import { Flow } from "../traffic/flow";
import { Floors, TRUCK_RAMP } from "./height";
import type { Loose } from "./loose";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), "more-centres": "none", railway: false });

function start(x: number, y: number) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 40, y0: y - 30, x1: x + 40, y1: y + 30 });
  flow.advance(100, look(x, y));
  const world = new World(flow, x, y, parkedIn);
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish>, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(world.hero.x, world.hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const car = (name: string, x: number, y: number, dir: number, h = 0): Loose => {
    const made = world.town.free(vehicleOf(name), [200, 60, 60], 0.5, x, y, dir);
    made.h = h;
    return made;
  };
  return { world, flow, run, car };
}

/** Every piece of floor or side of a kind, with its middle. */
function pieces(kind: number) {
  return city.islands.flatMap(({ paths }) =>
    Array.from(paths.kind).flatMap((k, i) => {
      if (k !== kind) return [];
      const p = polyAt(paths, i);
      const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
      return [{ p, x: mean(p.x), y: mean(p.y) }];
    }),
  );
}
const floors = pieces(PATH.channel);

describe("above and below the street", () => {
  test("a storm drain lies deep, and its sides slope down to it", () => {
    const flow = new Flow(city);
    expect(floors.length).toBeGreaterThan(10);
    for (const f of floors.slice(0, 40)) {
      expect(flow.hollows.at(f.x, f.y)?.z ?? 0, `${f.x}, ${f.y}`).toBeLessThan(-2);
    }
    let sloped = 0;
    for (const s of pieces(PATH.slope)) {
      const at = flow.hollows.at(s.x, s.y);
      if (at && at.z < -0.5 && Math.hypot(at.gx, at.gy) > 0.2) sloped++;
    }
    expect(sloped).toBeGreaterThan(10);
  });

  test("you walk down into it bit by bit, and out again", () => {
    const flow = new Flow(city);
    let tried = 0;
    for (const s of pieces(PATH.slope)) {
      const at = flow.hollows.at(s.x, s.y);
      if (!at || Math.hypot(at.gx, at.gy) < 0.2 || flow.decks.near(s.x, s.y, 25).length > 0)
        continue;
      const len = Math.hypot(at.gx, at.gy);
      const [ux, uy] = [at.gx / len, at.gy / len];
      const { world, run } = start(s.x + ux * 7, s.y + uy * 7);
      const { hero } = world;
      Object.assign(hero, { x: s.x + ux * 5, y: s.y + uy * 5 });
      run(0.1, {});
      if (hero.h < -0.2) continue;
      tried++;
      let last = hero.h;
      let deepest = 0;
      run(5, { toward: Math.atan2(-uy, -ux), push: 0.8 }, () => {
        // Along some of them stands a railing.
        if (world.canClimb()) world.climbOver();
        expect(Math.abs(hero.h - last)).toBeLessThan(0.5);
        last = hero.h;
        deepest = Math.min(deepest, hero.h);
      });
      expect(deepest).toBeLessThan(-2);
      run(10, { toward: Math.atan2(uy, ux), push: 0.8 }, () => {
        if (world.canClimb()) world.climbOver();
      });
      expect(hero.h).toBeGreaterThan(-0.3);
      if (tried > 4) break;
    }
    expect(tried).toBeGreaterThan(2);
  });

  test("you drive under a bridge without touching it, and over it too", () => {
    const flow = new Flow(city);
    let passed = 0;
    for (const d of flow.decks.all) {
      const [mx, my] = [d.x + (d.dx * d.long) / 2, d.y + (d.dy * d.long) / 2];
      const under = flow.hollows.at(mx, my);
      if (!under || under.z > -2) continue;
      // Along the drain, square to the bridge.
      const [ux, uy] = [-d.dy, d.dx];
      const far = d.half + 14;
      const [sx, sy] = [mx - ux * far, my - uy * far];
      const floor = flow.hollows.at(sx, sy);
      if (!floor || floor.z > -2) continue;
      const { world, run, car } = start(sx, sy);
      const low = car("merrow", sx, sy, Math.atan2(uy, ux), floor.z);
      Object.assign(low, { vx: ux * 12, vy: uy * 12 });
      world.hero.car = low;
      let highest = Number.NEGATIVE_INFINITY;
      run((far * 1.6) / 12, { gas: 1 }, () => {
        highest = Math.max(highest, low.h);
      });
      expect(highest).toBeLessThan(-1.2);
      expect(low.damage).toBeLessThan(20);
      expect((low.x - mx) * ux + (low.y - my) * uy).toBeGreaterThan(-d.half);
      // And over it.
      const high = car("merrow", d.x - d.dx * 2, d.y - d.dy * 2, Math.atan2(d.dy, d.dx), 0);
      Object.assign(high, { vx: d.dx * 10, vy: d.dy * 10 });
      world.hero.car = high;
      Object.assign(world.hero, { x: high.x, y: high.y });
      run(0.5, {}, () => expect(high.h).toBeGreaterThan(-0.5));
      if (++passed >= 4) break;
    }
    expect(passed).toBeGreaterThan(1);
  });

  test("a deck keeps what is on it and what is below it apart, and nothing else does (issue 476)", () => {
    const flow = new Flow(city);
    const floors = new Floors(flow.hollows, flow.decks);
    let seen = 0;
    for (const d of flow.decks.all) {
      const [mx, my] = [d.x + (d.dx * d.long) / 2, d.y + (d.dy * d.long) / 2];
      const [ux, uy] = [-d.dy, d.dx];
      const at = (off: number, h: number) => ({ x: mx + ux * off, y: my + uy * off, h });
      const beside = d.half + 3;
      const [under, out] = [at(0, 0), at(beside, 0)].map(({ x, y }) => flow.hollows.at(x, y)?.z);
      if (under === undefined || out === undefined || under > -2 || out > -2) continue;
      seen++;
      // From the deck to the drain below it and right beside it, and back.
      for (const [off, h] of [
        [0, under],
        [beside, out],
      ] as const) {
        expect(floors.keepsApart(at(0, 0), at(off, h))).toBe(true);
        expect(floors.keepsApart(at(off, h), at(0, 0))).toBe(true);
      }
      // Both on it, and both below it, on two sides of it.
      expect(floors.keepsApart(at(-2, 0), at(2, 0))).toBe(false);
      expect(floors.keepsApart(at(-beside, out), at(beside, out))).toBe(false);
      // Without a bridge: from the drain to the edge of the street.
      const far = at(60, 0);
      if (!flow.decks.over(far.x, far.y)) {
        expect(floors.keepsApart(far, { ...far, h: out })).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  test("how far a deck is from somebody is measured, and not by squares of the map (issue 476)", () => {
    const { decks } = new Flow(city);
    let seen = 0;
    for (const d of decks.all) {
      const at = (off: number) => {
        const [x, y] = [d.x + (d.dx * d.long) / 2, d.y + (d.dy * d.long) / 2];
        return [x - d.dy * (d.half + off), y + d.dx * (d.half + off)] as const;
      };
      expect(decks.beside(...at(7.9), 8)).toBe(true);
      // Not when another one is closer.
      const isAlone = decks.all.every((o) => o === d || Math.hypot(o.x - d.x, o.y - d.y) > 400);
      if (!isAlone) continue;
      seen++;
      expect(decks.beside(...at(8.1), 8)).toBe(false);
      expect(decks.near(...at(8.1), 8)).toContain(d);
      expect(decks.beside(...at(-d.half), 8)).toBe(true);
      // Away from a corner, which can be a sharp one. It reaches three metres onto the land.
      for (const [end, way] of [
        [-3, -1],
        [d.long + 3, 1],
      ] as const) {
        for (const off of [d.half, -d.half]) {
          const along = end + off * d.skew;
          const corner = [d.x + d.dx * along - d.dy * off, d.y + d.dy * along + d.dx * off];
          // Straight on from the two edges there: along the deck, and along its end.
          const [ex, ey] = [d.skew * d.dx - d.dy, d.skew * d.dy + d.dx];
          const long = Math.hypot(ex, ey) * Math.sign(off);
          const out = [d.dx * way + ex / long, d.dy * way + ey / long];
          const size = Math.hypot(...(out as [number, number]));
          const from = (far: number) =>
            [0, 1].map((k) => (corner[k] ?? 0) + ((out[k] ?? 0) / size) * far) as [number, number];
          expect(decks.beside(...from(7.9), 8)).toBe(true);
          expect(decks.beside(...from(8.1), 8)).toBe(false);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test("further down the same ramp nothing is in between, and between two floors there is (issue 476)", () => {
    const none = { at: () => null, over: () => null } as never;
    // A deck of twelve metres wide and six high, that comes down in thirty metres. And a second one over it.
    const surfaces = (x: number, y: number) => {
      if (Math.abs(y) > 6 || x < 0 || x > 70) return [];
      const z = x < 40 ? 6 : 6 - (x - 40) / 5;
      return [{ z, gx: 0, gy: 0 }, ...(x < 30 ? [{ z: 10, gx: 0, gy: 0 }] : [])];
    };
    const floors = new Floors(none, none, null, { surfaces } as never);
    const on = (x: number, y: number, h: number) => ({ x, y, h });
    for (const [what, a, b, isApart] of [
      ["from the deck to the street below it", on(20, 0, 6), on(20, 0, 0), true],
      ["to the street beside it", on(20, 5, 6), on(20, 9, 0), true],
      ["down its ramp", on(40, 0, 6), on(55, 0, 3), false],
      ["down its ramp, from two metres over it", on(40, 0, 8), on(55, 0, 3), false],
      ["from two metres over the deck to the street", on(20, 0, 8), on(20, 9, 0), true],
      ["down to where the ramp ends", on(55, 0, 3), on(72, 0, 0), false],
      ["from the ramp to the street beside it", on(50, 5, 4), on(50, 9, 0), true],
      ["under the ramp", on(50, 0, 0), on(50, 0, 4), true],
      ["from one deck to the other", on(20, 0, 10), on(20, 0, 6), true],
      ["somebody who jumps", on(20, 0, 7.4), on(20, 3, 6), false],
      ["far away from any deck", on(200, 0, 9), on(200, 0, 0), false],
    ] as const) {
      expect(floors.keepsApart(a, b), what).toBe(isApart);
      expect(floors.keepsApart(b, a), `${what}, and back`).toBe(isApart);
    }
  });

  test("a car drives up the ramp of a truck, flies over the cab and lands", () => {
    const { x, y } = city.islands[0] as City["islands"][0];
    const { world, run, car } = start(x, y);
    // A long straight road, so nothing else is in the way.
    const road = world.flow.roads.stretches
      .filter((s) => s.road <= 2 && s.line.long > 190)
      .find((s) => {
        const [ax, ay] = s.line.way(20);
        const [bx, by] = s.line.way(s.line.long - 20);
        return ax * bx + ay * by > 0.999;
      });
    if (!road) throw new Error("No straight road");
    const [dx, dy] = road.line.way(60);
    const p = road.line.locate(70, { x: 0, y: 0 });
    const dir = Math.atan2(dy, dx);
    car("ramptruck", p.x, p.y, dir);
    const own = car("rossante", p.x - dx * 40, p.y - dy * 40, dir);
    Object.assign(own, { vx: dx * 24, vy: dy * 24 });
    world.hero.car = own;
    Object.assign(world.hero, { x: own.x, y: own.y });
    const jumped = vi.spyOn(world.town, "jumped");
    const { score } = world;
    let [highest, air] = [0, 0];
    run(5, { gas: 0.4 }, () => {
      highest = Math.max(highest, own.h);
      if (own.h > 0.5 && (own.x - p.x) * dx + (own.y - p.y) * dy > TRUCK_RAMP.a1 + 1) air += STEP;
    });
    expect(highest).toBeGreaterThan(TRUCK_RAMP.z1);
    expect(air).toBeGreaterThan(0.6);
    expect(own.h).toBeLessThan(0.1);
    expect(own.damage).toBeLessThan(60);
    expect(speedOf(own)).toBeGreaterThan(2);
    expect((own.x - p.x) * dx + (own.y - p.y) * dy).toBeGreaterThan(18);
    // A jump pays, once (row 81). It counts for as long as no wheel touches anything.
    expect(jumped).toHaveBeenCalledTimes(1);
    const seconds = jumped.mock.calls[0]?.[1] ?? 0;
    expect(seconds).toBeGreaterThan(air * 0.8);
    expect(seconds).toBeLessThan(air * 1.6);
    expect(world.score - score).toBeGreaterThanOrEqual(20);
  });

  test("ramp trucks drive around in the traffic", () => {
    const { x, y } = city.islands[0] as City["islands"][0];
    const flow = new Flow(city);
    Object.assign(flow, { cars: 40, walkers: 0, hour: 14 });
    let seen = 0;
    for (let k = -4; k <= 4; k++) {
      const [cx, cy] = [x + k * 220, y - k * 160];
      flow.advance(100 + k, { x0: cx - 300, y0: cy - 300, x1: cx + 300, y1: cy + 300 });
      seen += flow.bodies.filter((b) => b.vehicle?.name === "ramptruck").length;
    }
    expect(seen).toBeGreaterThan(0);
  });
});
