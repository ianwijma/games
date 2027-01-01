/** Walking on the Tax Haven, the ferry and the barge (feedback 330): the plan of each, getting on and off, and the wheel. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { actionsOf } from "./actions";
import { boards, type Plan, planOf } from "./decks";
import type { Loose } from "./loose";
import { testSpot } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const BIG = ["tax-haven", "ferrywell", "dead-weight"] as const;
const city: City = withQuays(makeCity(defaults()));
const rides = Rides.of(city);
const SPOT = testSpot(city);
const BODY = 0.35;

/** Every spot somebody can get to on a deck, from the helm on, half a metre at a time. */
function reached(plan: Plan): Set<string> {
  const { helm, solid, half, from, to } = plan;
  const free = (a: number, b: number) =>
    a > from + BODY &&
    a < to - BODY &&
    Math.abs(b) < half(a) - 0.18 - BODY &&
    !solid.some((s) => inBox({ ...s, x: s.a, y: s.b, dir: s.turn } as never, a, b, BODY));
  const name = (i: number, j: number) => `${i},${j}`;
  const [i0, j0] = [Math.round(helm.a * 5), Math.round(helm.b * 5)];
  expect(free(i0 / 5, j0 / 5)).toBe(true);
  const seen = new Set([name(i0, j0)]);
  const edge: [number, number][] = [[i0, j0]];
  while (edge.length > 0) {
    const [i, j] = edge.pop() as [number, number];
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const key = name(i + di, j + dj);
      if (seen.has(key) || !free((i + di) / 5, (j + dj) / 5)) continue;
      seen.add(key);
      edge.push([i + di, j + dj]);
    }
  }
  return seen;
}

describe.each(BIG)("the deck of the %s", (name) => {
  const plan = planOf(vehicleOf(name)) as Plan;

  test("you can walk all round it, from the wheel to the bow and the stern, on both sides", () => {
    const all = [...reached(plan)].map((k) => k.split(",").map((n) => Number(n) / 5));
    const a = all.map(([p]) => p as number);
    expect(Math.min(...a)).toBeLessThan(plan.from + 1);
    expect(Math.max(...a)).toBeGreaterThan(plan.to - 3);
    for (const side of [-1, 1]) {
      // In the middle too, past its cabin or its cargo.
      expect(all.some(([p = 9, q = 0]) => Math.abs(p) < 1 && q * side > 1.5)).toBe(true);
    }
  });

  test("its railing goes all the way round, and lies on its edge", () => {
    for (const r of plan.rails) {
      expect(Math.abs(r.b)).toBeLessThanOrEqual(plan.wide / 2);
      expect(r.a).toBeGreaterThanOrEqual(plan.from);
      expect(r.a).toBeLessThanOrEqual(plan.to);
    }
    // Nobody fits between two pieces.
    const spots = plan.rails.filter((r) => r.b > 0.5).sort((p, q) => p.a - q.a);
    for (let k = 1; k < spots.length; k++) {
      const [p, q] = [spots[k - 1], spots[k]];
      if (!p || !q) continue;
      expect(q.a - q.long / 2 - (p.a + p.long / 2)).toBeLessThan(0.3);
    }
  });

  test("you get on anywhere along its side, and never inside something that stands there", () => {
    for (let a = plan.from + 1; a < plan.to - 2; a += 1) {
      for (const side of [-1, 1]) {
        const at = boards(plan, a, side * (plan.half(a) + 1));
        expect(at).not.toBeNull();
        const [p, q] = [at?.a ?? 0, at?.b ?? 0];
        expect(Math.sign(q)).toBe(side);
        for (const s of plan.solid) {
          expect(inBox({ ...s, x: s.a, y: s.b, dir: s.turn } as never, p, q, 0.1)).toBe(false);
        }
        expect(boards(plan, a, side * (plan.half(a) + 4))).toBeNull();
        // Who is on it already does not get on.
        expect(boards(plan, a, side * (plan.half(a) - 1))).toBeNull();
      }
    }
  });
});

/** Out at sea on one of them, or beside it. */
function atSea(name: string) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  flow.advance(100, look(SPOT.x, SPOT.y));
  const world = new World(flow, SPOT.x, SPOT.y, parkedIn);
  const { town, hero } = world;
  let now = 100;
  const run = (seconds: number, wish: Partial<typeof HANDS_OFF> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  const [r] = flow.rounds.ships(flow.time);
  if (!r) throw new Error("no open sea");
  // Where the big ships sail there is nothing else.
  const [x, y] = [r.x - r.dy * 220, r.y + r.dx * 220];
  const boat = town.free(vehicleOf(name), [230, 230, 236], 0.4, x, y, 0);
  Object.assign(boat, { h: -1.1, driven: false, aboard: [], moor: { x, y, rope: 0 } });
  const plan = planOf(boat.vehicle) as Plan;
  const beside = (a = 0) => {
    Object.assign(hero, { x: x + a, y: y + plan.half(a) + 1, h: 0, z: 0, swims: true, car: null });
    run(0.1);
  };
  beside();
  return { world, town, hero, run, boat, plan, beside };
}
const labels = (w: World) => actionsOf(w).map((a) => a.label);

describe.each(BIG)("on board of the %s", (name) => {
  test("out of the water onto its deck, along with it, and off again", () => {
    const { world, town, hero, run, boat, plan } = atSea(name);
    expect(labels(world)).toContain(`Walk onto the ${boat.vehicle.label}`);
    expect(world.overTheSide()).toBe(true);
    run(0.2);
    expect(hero.h).toBeCloseTo(plan.deck, 1);
    expect(hero.swims).toBe(false);
    expect(town.systems.ships.under(hero.x, hero.y, hero.h)?.car).toBe(boat);
    // It sails on with them.
    boat.moor = null;
    Object.assign(boat, { vx: 6, vy: 0 });
    const [dx, dy] = [hero.x - boat.x, hero.y - boat.y];
    run(1.5);
    const [ex, ey] = [hero.x - boat.x, hero.y - boat.y];
    expect(Math.hypot(ex, ey)).toBeCloseTo(Math.hypot(dx, dy), 0);
    // The railing holds them.
    run(3, { push: 1, toward: boat.dir + Math.PI / 2 });
    expect(hero.h).toBeCloseTo(plan.deck, 1);
    expect(labels(world)).toContain("Jump in the water");
    expect(world.overTheSide()).toBe(true);
    run(0.3);
    expect(hero.swims).toBe(true);
    expect(hero.h).toBeLessThan(1);
  });

  test("only at its wheel you take it over, and at sea you step back on its deck", () => {
    const { world, town, hero, run, boat, plan } = atSea(name);
    world.overTheSide();
    run(0.1);
    // In the middle of it nobody steers.
    expect(world.within()).toBeNull();
    const [x, y] = town.systems.ships.of(boat)?.toMap(plan.helm.a, plan.helm.b) ?? [0, 0];
    // As if they had walked there.
    const inner = world as unknown as { was: { x: number; y: number }; stood: unknown };
    Object.assign(hero, { x, y });
    [inner.was, inner.stood] = [{ x, y }, null];
    run(0.1);
    expect(labels(world)).toContain("Take the wheel");
    expect(world.use()).toBe(true);
    expect(hero.car).toBe(boat);
    run(2, { gas: 1 });
    expect(world.use()).toBe(true);
    run(0.1);
    expect(hero.car).toBeNull();
    expect(hero.h).toBeCloseTo(plan.deck, 1);
    expect(town.systems.ships.under(hero.x, hero.y, hero.h)?.atHelm(hero.x, hero.y)).toBe(true);
  });
});

describe("one that lies at its pier", () => {
  /** On the pier beside a real one of the city. */
  function atPier() {
    const t = atSea("tax-haven");
    const { stands, ground } = t.town;
    for (const k of stands.moored) {
      const plan = planOf(stands.vehicleAt(k));
      if (!plan) continue;
      const [dx, dy] = [k.dx, k.dy];
      for (let a = plan.from; a < plan.to; a += 1) {
        for (const side of [-1, 1]) {
          const off = side * (plan.half(a) + 1.3);
          const [x, y] = [k.x + dx * a - dy * off, k.y + dy * a + dx * off];
          if (ground.wet(x, y)) continue;
          return { ...t, k, x, y };
        }
      }
    }
    return null;
  }

  test("you step on it from the pier, it stays tied up, and you step off again", () => {
    const own = atPier();
    if (!own) throw new Error("none lies at a pier");
    const { world, town, hero, run, k, x, y } = own;
    Object.assign(hero, { x, y, h: 0, z: 0, swims: false });
    run(0.3);
    const way = world.ladder();
    expect(way?.low).toBe(true);
    expect(town.stands.taken.has(k.key)).toBe(false);
    expect(world.overTheSide()).toBe(true);
    run(0.3);
    const boat = town.known.get(k.key) as Loose;
    expect(boat.moor?.rope).toBe(0);
    expect(town.systems.ships.under(hero.x, hero.y, hero.h)?.car).toBe(boat);
    // The wind does not take it along.
    const at = { x: boat.x, y: boat.y };
    run(10);
    expect(Math.hypot(boat.x - at.x, boat.y - at.y)).toBeLessThan(0.05);
    expect(labels(world)).toContain("Step off the boat");
    expect(world.overTheSide()).toBe(true);
    run(0.2);
    expect(hero.swims).toBe(false);
    expect(hero.h).toBeLessThan(0.2);
  });
});

test("one that sinks carries nobody any more", () => {
  const { world, town, hero, run, boat } = atSea("ferrywell");
  world.overTheSide();
  run(0.2);
  expect(hero.h).toBeGreaterThan(2);
  Object.assign(boat, { damage: 100, fuse: -2, sunk: 0.05 });
  world.vitals.health = 100;
  run(1.2);
  expect(town.systems.ships.of(boat)).toBeNull();
  expect(hero.h).toBeLessThan(1);
});
