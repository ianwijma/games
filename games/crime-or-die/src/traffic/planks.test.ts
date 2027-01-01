/** Piers in pieces (row 469): how they are cut, what hangs on what, and which boat breaks which pier. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import type { Poly } from "../map/poly";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { carOf } from "../play/guest";
import type { Loose } from "../play/loose";
import { testSpot } from "../play/testspot";
import { World } from "../play/world";
import { Flow } from "./flow";
import { isOn, type Plank, Planks } from "./planks";
import { Rides } from "./rides";
import { visitBoat } from "../play/world/visits";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const EMPTY = { islands: [] } as unknown as City;
const box = (x0: number, y0: number, x1: number, y1: number): Poly => ({
  x: [x0, x1, x1, x0],
  y: [y0, y0, y1, y1],
  tag: [0, 0, 0, 0],
});
/** Land up to x = 0, and the sea after that. */
const wet = (x: number) => x > 0;

describe("a pier in pieces", () => {
  const jetty = () => new Planks(EMPTY, wet, [["j", box(-2, 0, 22, 2)]]);

  test("they are about three metres, lie side by side, and only those over water break", () => {
    const own = jetty();
    const all = [...own.all];
    expect(all).toHaveLength(8);
    for (const p of all) {
      expect(p.long).toBeCloseTo(3);
      expect(p.wide).toBeCloseTo(2);
      expect(p.holds).toBe(10);
    }
    expect(all.filter((p) => own.isAshore(p))).toHaveLength(1);
    for (let x = -1.9; x < 22; x += 0.5) expect(own.at(x, 1), String(x)).not.toBeNull();
    expect(own.at(23, 1)).toBeNull();
    expect(new Planks(EMPTY, wet, [["w", box(0, 0, 30, 7)]]).at(10, 3)?.holds).toBe(40);
    expect(new Planks(EMPTY, wet, [["c", box(0, 0, 30, 14)]]).at(10, 3)?.holds).toBe(120);
    // What carries a whole funfair stands on more than a few posts.
    expect(new Planks(EMPTY, wet, [["f", box(0, 0, 90, 60)]]).size).toBe(0);
  });

  test("a hole is water, and nothing else changes", () => {
    const own = jetty();
    const p = own.at(10, 1) as Plank;
    expect(own.tell(p.key, true)).toBe(true);
    expect(own.isHole(p.x, p.y)).toBe(true);
    expect(own.at(p.x, p.y)).toBeNull();
    expect(own.isHole(p.x + 3, p.y)).toBe(false);
    own.tell(p.key, false);
    expect(own.isHole(p.x, p.y)).toBe(false);
    expect(own.tell("pier:nothing", true)).toBe(false);
  });

  test("what is fully loose from the land after that comes with it, and the rest stays", () => {
    const own = jetty();
    const p = own.at(10, 1) as Plank;
    own.tell(p.key, true);
    const [loose = [], ...more] = own.loosenedBy(p);
    expect(more).toHaveLength(0);
    expect(loose.length).toBe(4);
    for (const o of loose) expect(o.x).toBeGreaterThan(p.x);
    // The closest first.
    expect(loose.map((o) => o.x)).toEqual(loose.map((o) => o.x).sort((a, b) => a - b));
  });

  test("a wide one stays up as long as one side of it still holds", () => {
    const own = new Planks(EMPTY, wet, [["w", box(-3, 0, 30, 6)]]);
    const [left, right] = [own.at(10, 1), own.at(10, 5)] as [Plank, Plank];
    own.tell(left.key, true);
    expect(own.loosenedBy(left)).toHaveLength(0);
    own.tell(right.key, true);
    expect(own.loosenedBy(right)[0]?.length).toBeGreaterThan(8);
  });

  test("two decks that touch hang together", () => {
    // A walk along the water with two arms, as in a marina.
    const decks = [
      ["walk", box(-3, 0, 2, 40)],
      ["one", box(1, 9, 25, 11)],
      ["two", box(1, 29, 25, 31)],
    ] as const;
    const own = new Planks(EMPTY, wet, decks);
    const p = own.at(4, 10) as Plank;
    own.tell(p.key, true);
    const loose = own.loosenedBy(p).flat();
    expect(loose.length).toBeGreaterThan(4);
    for (const o of loose) expect(Math.abs(o.y - 10)).toBeLessThan(1.5);
    // Nowhere does one lie on the middle of another one.
    for (const o of own.all) {
      expect([...own.all].filter((q) => isOn(q, o.x, o.y))).toHaveLength(1);
    }
  });

  test("one that never stood on land only loses what is hit", () => {
    const own = new Planks(EMPTY, () => true, [["raft", box(50, 0, 80, 2)]]);
    const p = own.at(60, 1) as Plank;
    own.tell(p.key, true);
    expect(own.loosenedBy(p)).toHaveLength(0);
  });
});

describe("a boat and a pier", () => {
  const city: City = makeCity(defaults());
  const rides = Rides.of(city);
  const SPOT = testSpot(city);
  /** In a boat of this kind, right before the side of a pier of this strength. */
  const start = (name: string, holds: number) => {
    const flow = new Flow(city, rides.street());
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const look = (x: number, y: number) => ({ x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 });
    flow.advance(100, look(SPOT.x, SPOT.y));
    const me = new World(flow, SPOT.x, SPOT.y, parkedIn);
    const { town, hero } = me;
    const { ground } = town;
    const { planks } = ground;
    const [berth] = me.boats(1);
    visitBoat(me, berth?.key ?? "");
    let now = 100;
    const run = (seconds: number, wish: Partial<typeof HANDS_OFF> = {}, each?: () => void) => {
      for (let t = 0; t < seconds; t += STEP) {
        now += STEP;
        flow.advance(now, look(hero.x, hero.y));
        me.step({ ...HANDS_OFF, run: false, ...wish });
        each?.();
      }
    };
    run(0.1);
    me.getIn();
    const car = carOf(hero) as Loose;
    car.vehicle = vehicleOf(name);
    const { long, wide } = car.vehicle;
    Object.assign(car, { long, wide, mass: MASS[name] });
    for (const p of planks.all) {
      if (p.holds !== holds || p.joins.length < 2) continue;
      // Nothing beside it that never breaks.
      const round = planks.near(p.x, p.y, wide / 2 + 2);
      if (round.some((o) => planks.isAshore(o) || o.holds !== holds)) continue;
      // And no boat that lies there.
      const { stands } = town;
      const boats = stands.kerbsNear(p.x, p.y).filter((k) => k.what === "car");
      if (boats.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < 16)) continue;
      const across = [-wide / 2 - 1, wide / 2 + 1].map((a) => [p.x + p.dx * a, p.y + p.dy * a]);
      if (across.some(([x = 0, y = 0]) => !planks.at(x, y) && !ground.wet(x, y))) continue;
      for (const side of [1, -1]) {
        const [nx, ny] = [-p.dy * side, p.dx * side];
        const from = p.wide / 2 + long / 2 + 1;
        let free = true;
        for (let d = p.wide / 2 + 1.5; d < from + long && free; d += 1.5) {
          for (const a of [-wide / 2 - 1, 0, wide / 2 + 1]) {
            free &&= ground.wet(p.x + nx * d + p.dx * a, p.y + ny * d + p.dy * a);
          }
        }
        if (!free) continue;
        const spot = { x: p.x + nx * from, y: p.y + ny * from };
        const hit = (v: number) => {
          Object.assign(car, spot, { dir: Math.atan2(-ny, -nx), spin: 0, damage: 0 });
          Object.assign(car, { vx: -nx * v, vy: -ny * v });
          Object.assign(hero, spot, { car });
        };
        return { me, hero, town, ground, planks, car, run, p, hit };
      }
    }
    throw new Error("no pier");
  };
  const MASS: Record<string, number> = { bobber: 420, splashback: 1800, pushover: 42000 };

  test("the heavier and the faster, the more it breaks (feedback 293)", () => {
    /** How many pieces go in the first moment, at so many kilometres per hour. */
    const breaks = (name: string, holds: number, kmh: number) => {
      const { town, planks, run, hit } = start(name, holds);
      hit(kmh / 3.6);
      run(0.45);
      return planks.holes.size - town.systems.rafts.floated.size;
    };
    // A small one bumps against a jetty, until it goes fast.
    expect(breaks("bobber", 10, 15)).toBe(0);
    expect(breaks("bobber", 10, 40)).toBeGreaterThan(0);
    expect(breaks("bobber", 40, 45)).toBe(0);
    expect(breaks("splashback", 10, 20)).toBeGreaterThan(0);
    expect(breaks("splashback", 40, 15)).toBe(0);
    expect(breaks("splashback", 40, 60)).toBeGreaterThan(0);
    // Something that weighs forty tonnes goes through all of them, but not while it moors.
    expect(breaks("pushover", 120, 25)).toBeGreaterThan(breaks("splashback", 120, 60));
    expect(breaks("pushover", 10, 6)).toBe(0);
  });

  test("it costs speed and a dent, and what is loose floats away in one piece (feedback 305)", () => {
    const { town, planks, run, hit, car, p, ground } = start("splashback", 10);
    hit(20);
    run(0.3, { gas: 1 });
    expect(planks.holes.has(p.key)).toBe(true);
    expect(ground.wet(p.x, p.y)).toBe(true);
    expect(speedOf(car)).toBeLessThan(20);
    expect(speedOf(car)).toBeGreaterThan(12);
    expect(car.damage).toBeGreaterThan(1);
    expect(car.damage).toBeLessThan(40);
    town.sea.wind = [6, 3];
    car.x += 400;
    run(20);
    // Every piece of what came loose is still there, and somewhere else than it was.
    const { all, floated } = town.systems.rafts;
    expect(floated.size).toBeGreaterThan(0);
    expect(all.reduce((n, r) => n + r.planks.size, 0)).toBe(floated.size);
    for (const raft of all) {
      const [o] = raft.planks.values();
      if (!o) throw new Error("an empty one");
      const [x, y] = raft.toMap(o.x, o.y);
      expect(Math.hypot(x - o.x, y - o.y)).toBeGreaterThan(0.1);
      expect(Math.hypot(x - o.x, y - o.y)).toBeLessThan(20);
    }
    // Nothing that is left hangs in the air.
    for (const o of planks.near(p.x, p.y, 40)) {
      if (planks.holes.has(o.key)) continue;
      const seen = new Set([o]);
      for (const q of seen) for (const r of q.joins) if (!planks.holes.has(r.key)) seen.add(r);
      const holds = [...seen].some((q) => planks.isAshore(q));
      expect(holds, o.key).toBe(true);
    }
  });

  test("whoever stands on it falls in the water, and it is whole again when it comes back", () => {
    const { planks, town, run, hero, p, ground, car } = start("splashback", 10);
    Object.assign(hero, { car: null, x: p.x, y: p.y, swims: false, h: 0, z: 0 });
    car.x += 400;
    run(0.2);
    expect(hero.swims).toBe(false);
    town.systems.rafts.splinter(p, 0, 0, null);
    run(0.2);
    expect(hero.swims).toBe(true);
    town.stands.bringBack(p.key, p.x, p.y);
    expect(planks.holes.has(p.key)).toBe(false);
    expect(ground.wet(p.x, p.y)).toBe(false);
  });

  test("the hatch to a safehouse, and where somebody buys boats, stay", () => {
    const { town, planks } = start("splashback", 10);
    const feet = town.systems.dealers.all.flatMap((d) =>
      d.what === "dock" && d.foot ? [d.foot] : [],
    );
    for (const { x, y } of [...town.waterDoors, ...feet]) {
      const p = planks.at(x, y);
      if (!p) continue;
      for (const o of p.joins) town.systems.rafts.splinter(o, 0, 0, null);
      for (let k = 0; k < 60 * 9; k++) town.step();
      expect(town.ground.wet(x, y)).toBe(false);
    }
  });
});
