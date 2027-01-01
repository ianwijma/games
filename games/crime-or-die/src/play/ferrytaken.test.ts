/** Taking the ferry (row 495): it leaves its timetable with everybody on it, and goes back there when nobody is close. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { onLanding } from "../features/ferrycars/rules-lanes";
import { makeCity } from "../map/generate";
import { ferryOf, withQuays } from "../map/quays";
import type { Landing } from "../map/quays/kinds";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CRAFT, LIES, onDeckFrom, onMapFrom } from "../traffic/ferries";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import type { Loose } from "./loose";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 240_000, hookTimeout: 60_000 });
const city: City = withQuays(makeCity({ ...defaults(), seed: "b" }));
const rides = Rides.of(city);
const first = ferryOf(city)?.landings[0] as Landing;

/** On the deck of the first ferry, so many seconds after it came in at the first landing. */
function begin(after: number, cars = 0) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars, walkers: cars > 0 ? 40 : 0, hour: 14 });
  const { ferries } = flow;
  let now = (ferries.lines[0]?.cycle ?? 0) * 4 + after;
  const area = (x: number, y: number) => ({ x0: x - 60, y0: y - 40, x1: x + 60, y1: y + 40 });
  const [x, y] = onMapFrom(ferries.at(0, now), 0, 3.3);
  flow.advance(now, area(x, y));
  const world = new World(flow, x, y, parkedIn);
  const { town, hero } = world;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      now += STEP;
      const at = world.focus();
      flow.advance(now, area(at.x, at.y));
      world.time = now;
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const go = (px: number, py: number, h: number) => {
    Object.assign(hero, { x: px, y: py, h, v: 0 });
    Object.assign(world, { was: { x: px, y: py }, stood: null });
  };
  const put = (a: number, b: number) => go(...onMapFrom(ferries.at(0, now), a, b), CRAFT.deck);
  put(0, 3.3);
  run(0.1);
  /** At the wheel, and away with it. */
  const steal = (): Loose => {
    put(0, 5);
    run(0.1);
    expect(world.within()?.helm).toBe(true);
    expect(world.within()?.label).toBe("Ferry Godmother");
    expect(world.use()).toBe(true);
    const { car } = hero;
    if (!car) throw new Error("Nobody has the wheel");
    return car;
  };
  const spotOn = (car: Loose, o: { x: number; y: number }) => onDeckFrom(car, o.x, o.y);
  const own = { flow, ferries, world, town, hero };
  return { ...own, run, put, go, steal, spotOn, now: () => now };
}
const speed = (c: Loose) => Math.hypot(c.vx, c.vy);

describe("the wheel of a ferry", () => {
  test("somebody takes it at sea, and it sails where they want, with every car on it", () => {
    const { ferries, town, run, steal, spotOn, now, put } = begin(LIES + 12);
    const cars = [-20, 12].map((a) => {
      const s = ferries.at(0, now());
      const [x, y] = onMapFrom(s, a, -3.3);
      const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, y, s.dir);
      return Object.assign(car, { h: CRAFT.deck, aboard: [], driven: false });
    });
    run(0.3);
    const before = cars.map((c) => {
      const s = ferries.at(0, now());
      return onDeckFrom(s, c.x, c.y);
    });
    put(0, 5);
    const ferry = steal();
    expect(ferry.vehicle.name).toBe(CRAFT.name);
    // As fast as it was, and it is not in the timetable any more.
    expect(speed(ferry)).toBeGreaterThan(15);
    expect(ferries.lines[0]?.all(now()).map((s) => s.n)).toEqual([1]);
    const dir = ferry.dir;
    run(12, { gas: 1, turn: 0.6 });
    expect(Math.abs(ferry.dir - dir)).toBeGreaterThan(0.2);
    expect(speed(ferry)).toBeGreaterThan(8);
    for (const [k, c] of cars.entries()) {
      const [a, b] = spotOn(ferry, c);
      const [a0, b0] = before[k] as readonly [number, number];
      expect(Math.hypot(a - a0, b - b0), `car ${k}`).toBeLessThan(0.3);
      expect(c.h).toBeCloseTo(CRAFT.deck, 1);
    }
  });

  test("whoever stands on it stays on it when they let go of the wheel, and it can be taken again", () => {
    const { world, hero, run, steal, spotOn } = begin(LIES + 12);
    const ferry = steal();
    run(3, { gas: 1 });
    expect(world.use()).toBe(true);
    run(1);
    expect(hero.car).toBeNull();
    expect(hero.h).toBeCloseTo(CRAFT.deck, 1);
    const [a, b] = spotOn(ferry, hero);
    run(4);
    const [a1, b1] = spotOn(ferry, hero);
    // Measured after the ship moved, and before they did: that is one step.
    expect(Math.hypot(a1 - a, b1 - b)).toBeLessThan(0.4);
    expect(world.within()?.helm).toBe(true);
    expect(world.use()).toBe(true);
    expect(hero.car).toBe(ferry);
  });

  test("its ramp stays down as long as it lies at a landing, and goes up when it sails", () => {
    const { town, run, steal, hero } = begin(8);
    const ferry = steal();
    // Nobody has to wait for it to come down again.
    run(4);
    expect(town.systems.ships.rampsOf(ferry)).toEqual([1, 0]);
    run(8, { gas: 1 });
    expect(speed(ferry)).toBeGreaterThan(3);
    expect(town.systems.ships.rampsOf(ferry)).toEqual([0, 0]);
    expect(hero.car).toBe(ferry);
  });

  test("the sign says that one is missing, and the next one comes later", () => {
    const { ferries, world, run, steal, go, now } = begin(LIES + 12);
    steal();
    run(0.2);
    Object.assign(world.hero, { car: null });
    const [x, y] = onLanding(first, -14, 20);
    go(x, y, 0);
    run(0.3);
    const [own] = world.board()?.list ?? [];
    expect(own?.via).toEqual(["1 of 2 ferries missing"]);
    // Only the other one still comes.
    const comes = now() + (own?.in ?? 0) + 0.5;
    expect(ferries.at(1, comes).at).toBe(0);
    ferries.taken.add(1);
    expect(world.board()).toEqual({ name: world.board()?.name, list: [] });
  });

  test("when nobody is close any more it is back on its timetable", () => {
    const { ferries, world, town, run, steal, go, now } = begin(LIES + 12);
    const ferry = steal();
    run(1);
    Object.assign(world.hero, { car: null });
    // Far away on the land, where nobody sees either of them.
    const [x, y] = onLanding(first, 0, -900);
    go(x, y, 0);
    run(3);
    expect(town.loose.includes(ferry)).toBe(false);
    expect(ferries.taken.size).toBe(0);
    expect(ferries.lines[0]?.all(now())).toHaveLength(2);
  });

  test("the drivers on it stay in their cars, and jump when it goes down", () => {
    const { town, run, steal, flow, world } = begin(LIES + 6, 25);
    run(0.5);
    const cars = town.loose.filter((c) => town.systems.ferrycars.keeps(c));
    expect(cars.length).toBeGreaterThan(1);
    const ferry = steal();
    run(4, { gas: 1 });
    for (const c of cars) {
      expect(town.systems.ferrycars.keeps(c)).toBe(true);
      expect(c.aboard.length).toBeGreaterThan(0);
    }
    // It burns: everybody out, and into the water when there is no deck left.
    ferry.damage = 100;
    run(2);
    expect(cars.some((c) => c.aboard.length === 0 || !town.loose.includes(c))).toBe(true);
    run(40);
    expect(flow.people.walkers.filter((w) => w.low > 0.5)).toEqual([]);
    expect(cars.filter((c) => town.loose.includes(c) && c.h > 0.5)).toEqual([]);
    expect(world.hero.car).not.toBe(ferry);
  });
});
