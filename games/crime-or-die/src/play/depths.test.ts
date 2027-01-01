/** A car that ends up in the water: it goes down where you see it, and whoever stays in it drowns (feedback 357). */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, hang, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { DROWNS } from "../people/health";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { SWIMS } from "./effects";
import type { Loose } from "./loose";
import { Patrol } from "./patrol";
import { mateOf } from "./riders";
import { fellIn, floatsFor, goesDown, isUnder, UNDER } from "./sinking";
import { fromShore, type Shore, testShore } from "./testshore";
import { PLAIN } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
let city: City;
let rides: Rides;
beforeAll(() => {
  city = makeCity({ ...defaults(), ...PLAIN });
  rides = Rides.of(city);
});

/** Somebody at the edge of the water. */
function start() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn);
  const { town, hero } = world;
  const shore: Shore = testShore(city, town.ground);
  Object.assign(hero, fromShore(shore, 8));
  let now = 100;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      const { x, y } = hero;
      flow.advance(now, { x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
      world.step({ ...HANDS_OFF, run: false });
      each?.();
    }
  };
  const until = (most: number, is: () => boolean) => {
    let t = 0;
    for (; t < most && !is(); t += STEP) run(STEP);
    return t;
  };
  /** One that rolls to the water, with so many metres to go. */
  const rolls = (name = "merrow", v = 9, on = 3): Loose => {
    const { x, y, dir } = fromShore(shore, on);
    const car = town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
    Object.assign(car, { driven: false, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
    return car;
  };
  /** The same, with whoever plays at its wheel, until it is in the water. */
  const drives = (name?: string, v?: number, on?: number) => {
    const car = rolls(name, v, on);
    Object.assign(hero, { car, x: car.x, y: car.y });
    expect(until(4, () => fellIn(car))).toBeLessThan(4);
    return car;
  };
  return { world, town, hero, flow, shore, run, until, rolls, drives };
}

describe("a car in the water", () => {
  test("goes down slowly where it fell in, with its nose first, and then it is gone", () => {
    const { town, rolls, until, run } = start();
    const car = rolls();
    until(4, () => fellIn(car));
    const from = { x: car.x, y: car.y };
    const long = until(30, () => {
      expect(Math.hypot(car.x - from.x, car.y - from.y)).toBeLessThan(15);
      return !town.loose.includes(car);
    });
    expect(long).toBeCloseTo(floatsFor(car), 0);
    expect(long).toBeGreaterThan(10);
    run(1);
    expect(town.effects.some((e) => e.kind === "blast")).toBe(false);
    const at = (sunk: number) => goesDown({ ...car, sunk });
    expect(at(0.4).pitch).toBeLessThan(-0.2);
    // At first it floats, and in the end you see nothing of it.
    expect(at(0.15).z).toBeGreaterThan(-0.4);
    expect(at(1).z + car.vehicle.high + (car.long / 2) * 0.42).toBeLessThan(0);
  });

  test("is a wreck for everybody from the first moment, but it keeps its colour", () => {
    const { world, town, hero, rolls, until, run } = start();
    const car = rolls();
    until(4, () => fellIn(car));
    expect(car).toMatchObject({ damage: 100, whole: true, colour: [200, 60, 60] });
    Object.assign(hero, { x: car.x, y: car.y + 1.6, swims: true });
    run(0.1);
    expect(world.getIn()).toBe(false);
    expect(town.systems.fire.all).toHaveLength(0);
    // One that burns does not explode any more.
    const other = rolls();
    Object.assign(other, { damage: 90, fuse: 4 });
    until(4, () => fellIn(other));
    run(6);
    expect(town.effects.some((e) => e.kind === "blast")).toBe(false);
  });

  test("on the hook of a crane is out of the water, and goes in again when that lets go", () => {
    const { town, rolls, until, run } = start();
    const car = rolls("merrow", 14);
    until(4, () => fellIn(car));
    run(2);
    const held = vi.spyOn(town, "isHeld").mockImplementation((c) => c === car);
    run(0.1);
    expect(car.sunk).toBeUndefined();
    // It stays lost, but nobody would think that it burned.
    expect(car).toMatchObject({ damage: 100, whole: true });
    held.mockRestore();
    run(0.2);
    expect(car.sunk).toBeLessThan(0.05);
    expect(car.whole).toBe(true);
  });

  test("falls first when it comes from high up", () => {
    const { town, shore, run, until } = start();
    const { x, y } = fromShore(shore, -20);
    const car = town.free(vehicleOf("merrow"), [90, 90, 90], 0.4, x, y, shore.dir);
    Object.assign(car, { h: 6, driven: false });
    run(0.4);
    expect(town.loose).toContain(car);
    expect(fellIn(car)).toBe(false);
    expect(until(4, () => fellIn(car))).toBeLessThan(2);
  });

  test("something long slides off the edge, and hangs over the land no more", () => {
    const { town, rolls, until, run } = start();
    const bus = rolls("citybus", 8, 1);
    expect(bus.long).toBeGreaterThan(10);
    expect(until(6, () => fellIn(bus))).toBeLessThan(6);
    run(4);
    const [c, s] = [Math.cos(bus.dir), Math.sin(bus.dir)];
    for (const k of [-0.5, 0.5]) {
      expect(town.ground.wet(bus.x + c * bus.long * k, bus.y + s * bus.long * k)).toBe(true);
    }
  });

  test("whoever sits in one of the game climbs out, one after the other", () => {
    const { town, rolls, until, run } = start();
    const car = rolls("merrow", 14);
    Object.assign(car, { aboard: [mateOf(0.2, 0), mateOf(0.6, 0)], driven: true, dice: 0.1 });
    until(4, () => fellIn(car));
    expect(car.aboard).toHaveLength(2);
    run(5);
    expect(car.aboard).toHaveLength(0);
    const swim = town.effects.filter((e) => e.kind === "plunge" && e.size >= SWIMS);
    expect(swim).toHaveLength(2);
    expect(swim[0]?.size).not.toBe(swim[1]?.size);
    for (const w of town.flow.people.walkers) expect(town.ground.wet(w.x, w.y)).toBe(false);
  });

  test("a lorry leaves its trailer on the shore, and one in the water goes down too", () => {
    const { town, rolls, until, run, shore } = start();
    const lorry = rolls("goliard", 5);
    hang(lorry, "box", lorry.dir);
    until(5, () => fellIn(lorry));
    until(5, () => town.trailers.length > 0);
    const [trailer] = town.trailers;
    if (!trailer) throw new Error("it still hangs on the lorry");
    expect(lorry.trailer).toBeNull();
    expect(trailer.sunk).toBeUndefined();
    Object.assign(trailer, fromShore(shore, -25));
    run(1);
    expect(trailer.sunk).toBeGreaterThan(0);
    run(floatsFor(trailer));
    expect(town.trailers).toHaveLength(0);
  });
});

describe("whoever plays", () => {
  test("stays in it, and nothing happens to them as long as it floats", () => {
    const { world, hero, run, drives } = start();
    const car = drives();
    expect(world.sinking).toMatchObject({ under: false });
    run(4);
    expect(hero.car).toBe(car);
    expect(hero.swims).toBe(false);
    expect(world.vitals.health).toBe(100);
    expect(Math.hypot(hero.x - car.x, hero.y - car.y)).toBeLessThan(0.1);
  });

  test("swims when they get out, and the car goes down without them", () => {
    const { world, town, hero, run, drives } = start();
    const car = drives("merrow", 16);
    run(3);
    expect(world.leave()).toBe(true);
    run(0.2);
    expect(hero.car).toBeNull();
    expect(hero.swims).toBe(true);
    expect(world.sinking).toBeNull();
    run(floatsFor(car));
    expect(town.loose).not.toContain(car);
    expect(world.vitals.health).toBe(100);
  });

  test("steps on the shore when that is right beside them", () => {
    const { world, town, hero, drives } = start();
    drives("merrow", 7, 1);
    expect(world.leave()).toBe(true);
    expect(town.ground.at(hero.x, hero.y).water).toBe(false);
    expect(hero.swims).toBe(false);
  });

  test("drowns when they stay in it, and no vest helps", () => {
    const { world, town, hero, until, run, drives } = start();
    world.vitals.armour = 100;
    const car = drives();
    const dry = until(30, () => world.vitals.health < 100);
    expect(dry).toBeGreaterThan(6);
    expect(isUnder(car)).toBe(true);
    expect(world.sinking?.under).toBe(true);
    // Even then they can still get out.
    run(5);
    expect(world.vitals.health).toBeCloseTo(100 - DROWNS * 5, -1);
    expect(hero.car).toBe(car);
    const ended = vi.spyOn(town, "ends");
    expect(until(8, () => world.vitals.condition !== "up")).toBeLessThan(8);
    expect(ended).toHaveBeenCalledWith("drown");
    ended.mockRestore();
    // About fifteen seconds from the splash (row 566).
    expect(dry + 100 / DROWNS).toBeGreaterThan(14);
    expect(dry + 100 / DROWNS).toBeLessThan(16.5);
    expect(world.vitals.condition).toBe("gone");
    expect(world.vitals.armour).toBe(100);
    expect(hero.car).toBeNull();
    // It waited for them.
    until(8, () => !town.loose.includes(car));
    expect(town.loose).not.toContain(car);
  });

  test("can get out at the last moment, and does not drown while they swim", () => {
    const { world, hero, until, run, drives } = start();
    drives("merrow", 16);
    until(30, () => world.vitals.health < 30);
    expect(world.leave()).toBe(true);
    const { health } = world.vitals;
    run(5);
    expect(hero.swims).toBe(true);
    expect(world.vitals.health).toBeGreaterThanOrEqual(health);
  });

  test("on a bike swims at once", () => {
    const { world, hero, run, drives } = start();
    const bike = drives("gravelgrin", 14);
    run(0.1);
    expect(hero.car).toBeNull();
    expect(hero.swims).toBe(true);
    expect(world.vitals.condition).toBe("up");
    expect(fellIn(bike)).toBe(true);
  });
});

test("the police lose their car, and whoever sits in the back is free", () => {
  const { world, town, hero, rolls, until, run } = start();
  const { police } = town;
  const car = rolls("patrol", 14);
  car.aboard = [mateOf(0.2, 0), mateOf(0.6, 0)];
  const unit = new Patrol(police);
  unit.adopt(car);
  unit.prisoners.push(world);
  police.units.push(unit);
  world.cuffed(car);
  expect(world.leave()).toBe(false);
  until(5, () => fellIn(car));
  run(0.5);
  expect(world.law.cuffs).toBe(false);
  expect(hero.rides).toBeNull();
  run(1);
  expect(hero.swims || !town.ground.at(hero.x, hero.y).water).toBe(true);
  expect(police.units).not.toContain(unit);
  // Nobody stands on the water.
  for (const w of town.flow.people.walkers) expect(town.ground.wet(w.x, w.y)).toBe(false);
});

test("there is no air left when it is under, and not before", () => {
  expect(isUnder({ sunk: UNDER - 0.01 })).toBe(false);
  expect(isUnder({ sunk: UNDER + 0.01 })).toBe(true);
});
