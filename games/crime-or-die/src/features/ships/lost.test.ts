/** A container ship that is lost: holes, oil, fire, the time to jump off, the explosion, and what floats after that. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { ROCKET } from "../../play/flying";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { BREAKS, bobs, FLOATS, isBroken, isDoomed, JUMPS, LEAKS } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { testSpot } from "../../play/testspot";
import { HELM, isShip, LADDER, SHIP } from "../../play/vessel";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { Rounder } from "../../traffic/rounds";
import { REMAINS } from "./rules-spills";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
const SPOT = testSpot(city);

/** A world with one real ship, and somebody on its deck. */
function start() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  flow.advance(100, look(SPOT.x, SPOT.y));
  const world = new World(flow, SPOT.x, SPOT.y, parkedIn);
  const { town, hero } = world;
  let now = 100;
  const run = (seconds: number, each?: () => void, wish: Partial<typeof HANDS_OFF> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(hero.x, hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const [r] = flow.rounds.ships(flow.time) as Rounder[];
  if (!r) throw new Error("no ship sails here");
  Object.assign(hero, { x: r.x, y: r.y, h: SHIP.deck, z: 0 });
  run(0.6);
  const [ship] = town.systems.ships.all;
  if (!ship) throw new Error("no ship");
  const car = ship.car as Loose;
  /** Puts them on a spot of the ship. */
  const stands = (a: number, b: number) => {
    const [x, y] = ship.toMap(a, b);
    Object.assign(hero, { x, y, h: SHIP.deck, z: 0, vx: 0, vy: 0, down: 0, swims: false });
  };
  /** So far away that nothing gets at them, but the ship stays. */
  const waits = () => {
    const [x, y] = ship.toMap(0, 170);
    Object.assign(hero, { x, y, h: 0, z: 0, vx: 0, vy: 0, down: 0, swims: true });
    world.vitals.health = 100;
  };
  stands(HELM.a + 2, 0);
  const rocket = (a = 30, b = 14) => {
    const [x, y] = ship.toMap(a, b);
    town.burst({ x, y, h: 0 }, ROCKET, world, null);
  };
  /** Its oil burns, right behind it. */
  const lights = () => {
    const [x, y] = ship.toMap(-SHIP.long / 2 - 2, 0);
    return town.systems.oil.light(x, y, 6, world);
  };
  return { world, town, hero, run, ship, car, stands, waits, rocket, lights };
}

describe("a container ship that is lost", () => {
  test("six rockets and it leaks, a trail while it sails, but holes alone never end it", () => {
    const { town, car, run, waits, rocket } = start();
    waits();
    for (let k = 0; k < 5; k++) rocket();
    expect(car.damage).toBeLessThan(LEAKS);
    run(2, waits);
    expect(town.systems.oil.all).toHaveLength(0);
    rocket();
    expect(car.damage).toBeGreaterThanOrEqual(LEAKS);
    run(20, waits);
    const { all } = town.systems.oil;
    expect(all.length).toBeGreaterThan(8);
    // In one line behind it, close enough for fire to run along.
    all.slice(1).forEach((p, k) => {
      const old = all[k] as (typeof all)[number];
      expect(Math.hypot(p.x - old.x, p.y - old.y)).toBeLessThan(9);
    });
    for (let k = 0; k < 30; k++) rocket(30, 20);
    // The rockets at its side do not reach the oil behind it.
    expect(car.damage).toBeLessThan(100);
    expect(car.fuse).toBe(Number.POSITIVE_INFINITY);
    run(5, waits);
    expect(isDoomed(car)).toBe(false);
  });

  test("a bump against the shore makes holes too, and a healthy one can take some fire", () => {
    const { town, car, run, waits } = start();
    waits();
    const [x, y] = [car.x, car.y];
    town.systems.oil.spill(x, y, 9, { lit: 0, by: null });
    run(3, waits);
    expect(car.damage).toBeGreaterThan(2);
    expect(isDoomed(car)).toBe(false);
  });

  test("whoever lights the trail burns the ship, and there is time to jump off", () => {
    const { town, car, run, waits, rocket } = start();
    waits();
    for (let k = 0; k < 7; k++) rocket();
    run(25, waits);
    const [oldest] = town.systems.oil.all;
    if (!oldest) throw new Error("no oil");
    expect(Math.hypot(oldest.x - car.x, oldest.y - car.y)).toBeGreaterThan(80);
    town.systems.oil.light(oldest.x, oldest.y, 1, null);
    let [caught, blew, broke] = [0, 0, 0];
    let t = 0;
    run(70, () => {
      waits();
      t += STEP;
      if (!caught && isDoomed(car)) caught = t;
      if (!blew && car.damage >= 100) blew = t;
      if (!broke && isBroken(car)) broke = t;
    });
    expect(caught).toBeGreaterThan(2);
    expect(caught).toBeLessThan(25);
    expect(blew - caught).toBeCloseTo(JUMPS, 0);
    expect(broke - blew).toBeCloseTo(BREAKS, 0);
  });

  test("on its deck the fire spreads, its railing is gone, and whoever stays has no floor any more", () => {
    const { world, town, hero, car, run, stands, rocket, lights } = start();
    for (let k = 0; k < 7; k++) rocket(30, 13);
    const lasts = () => {
      world.vitals.health = 100;
    };
    run(3, lasts);
    expect(lights()).toBe(true);
    expect(town.systems.ships.spills.danger(world)).toBeNull();
    run(4, lasts);
    expect(isDoomed(car)).toBe(true);
    // One of the rockets can have thrown them off.
    stands(HELM.a + 2, 0);
    const warned = town.systems.ships.spills.danger(world);
    expect(warned?.aboard).toBe(true);
    expect(warned?.left ?? 1).toBeLessThan(0.98);
    // Over the side, where a railing was.
    stands(-20, SHIP.wide / 2 - 0.8);
    const before = town.stands.floating.length;
    run(2.5, lasts, { push: 1, toward: car.dir + Math.PI / 2 });
    expect(hero.swims).toBe(true);
    expect(town.systems.ships.spills.danger(world)?.aboard).toBe(false);
    expect(before).toBeGreaterThan(10);
    // Back up there, until it is over.
    stands(HELM.a + 3, 3);
    run(JUMPS + BREAKS + 2, lasts);
    expect(isBroken(car)).toBe(true);
    expect(town.systems.ships.all).toHaveLength(0);
    expect(hero.h).toBeLessThan(1);
  });

  test("whoever has the wheel then does not survive it", () => {
    const { world, car, run, stands, rocket, lights } = start();
    stands(HELM.a + 1, 0);
    expect(world.getIn()).toBe(true);
    expect(carOf(world.hero)).toBe(car);
    for (let k = 0; k < 7; k++) rocket(30, 13);
    run(3);
    lights();
    let died = false;
    run(JUMPS + 6, () => {
      died ||= world.vitals.condition !== "up";
      if (died) return;
      // Until the bang nothing happens to them there.
      expect(car.damage < 100 || world.hero.car === null).toBe(true);
    });
    expect(world.hero.car).toBeNull();
    expect(died).toBe(true);
  });

  test("its halves go down, about ten containers float, and the sea burns for minutes", () => {
    const { town, car, run, waits, rocket, lights } = start();
    waits();
    for (let k = 0; k < 7; k++) rocket();
    run(3, waits);
    lights();
    run(JUMPS + BREAKS + 4, waits);
    const boxes = town.loose.filter(bobs);
    expect(boxes.length).toBeGreaterThan(FLOATS - 3);
    expect(boxes.length).toBeLessThanOrEqual(FLOATS);
    for (const b of boxes) expect(town.ground.wet(b.x, b.y)).toBe(true);
    const from = boxes.map((b) => ({ x: b.x, y: b.y }));
    run(sinksFor(car) + 5, waits);
    expect(town.loose.some(isShip)).toBe(false);
    // Nobody sees how it is on its round again.
    run(5, waits);
    expect(town.flow.rounds.taken.has(car.from.slice("field:".length))).toBe(true);
    // They went on a bit, with the wind.
    const moved = boxes.map((b, k) => Math.hypot(b.x - (from[k]?.x ?? 0), b.y - (from[k]?.y ?? 0)));
    expect(Math.max(...moved)).toBeGreaterThan(3);
    const burns = () => town.systems.oil.all.filter((p) => p.lit >= 0).length;
    expect(burns()).toBeGreaterThan(10);
    run(REMAINS - 60, waits);
    expect(town.systems.oil.all).toHaveLength(0);
  });
});

describe("what floats after that", () => {
  /** Beside one container, in a boat. */
  function beside() {
    const { world, town, hero, run, ship } = start();
    const [x, y] = ship.toMap(0, 60);
    const boat = town.free(vehicleOf("splashback"), [200, 60, 60], 0.4, x, y, 0);
    Object.assign(boat, { h: -1.1, driven: false, aboard: [] });
    const box = town.free(vehicleOf("steelbox1"), [54, 100, 148], 0.4, x, y + 4, 0);
    Object.assign(box, { h: -1.1, driven: false, aboard: [] });
    Object.assign(hero, { x, y, h: 0, z: 0, car: boat, rides: null, swims: false });
    return { world, town, hero, run, boat, box };
  }

  test("a container lies in the water, and a boat pushes it aside", () => {
    const { town, run, boat, box } = beside();
    run(1);
    expect(town.loose).toContain(box);
    expect(box.h).toBeLessThan(-0.5);
    const { y } = box;
    Object.assign(boat, { x: box.x, y: box.y - 7, vx: 0, vy: 9, dir: Math.PI / 2 });
    run(1.5, undefined, { gas: 1 });
    expect(box.y).toBeGreaterThan(y + 0.3);
  });

  test("from a boat they pull it open: cash or a weapon, and then it is gone", () => {
    let [cash, arms] = [0, 0];
    const { world, town, run, boat } = beside();
    for (let k = 0; k < 14; k++) {
      const [x, y] = [boat.x, boat.y + boat.wide / 2 + 2];
      for (const o of town.loose.filter(bobs)) town.remove(o);
      const box = town.free(vehicleOf("steelbox1"), [54, 100, 148], 0.4, x, y, 0);
      Object.assign(box, { h: -1.1, driven: false, aboard: [] });
      const [before, found] = [world.score, world.found?.times ?? 0];
      expect(world.floating()).toBe(box);
      expect(world.use()).toBe(true);
      expect(town.loose).not.toContain(box);
      expect(world.found?.times).toBe(found + 1);
      if (world.score > before) {
        cash++;
        expect(world.score - before).toBeGreaterThanOrEqual(200);
        expect(world.score - before).toBeLessThanOrEqual(500);
      } else arms++;
      run(0.3);
    }
    expect(cash).toBeGreaterThan(2);
    expect(arms).toBeGreaterThan(1);
    // Beside nothing that key gets them out of the boat again.
    expect(world.floating()).toBeNull();
  });
});

describe("in the burning oil", () => {
  test("whoever swims there burns, and beside it nothing happens", () => {
    const { world, town, hero, run, ship } = start();
    const [x, y] = ship.toMap(0, 90);
    Object.assign(hero, { x, y, h: 0, swims: true });
    town.systems.oil.spill(x, y, 8, { lit: 0, old: 30, burns: 60 });
    run(1);
    expect(world.vitals.health).toBeLessThan(95);
    Object.assign(hero, { x: x + 12, y });
    const { health } = world.vitals;
    run(1);
    expect(world.vitals.health).toBeGreaterThanOrEqual(health - 0.01);
  });

  test("a boat burns in it, and has time to get out", () => {
    const { town, run, ship } = start();
    const [x, y] = ship.toMap(0, 90);
    const boat = town.free(vehicleOf("splashback"), [200, 60, 60], 0.4, x, y, 0);
    Object.assign(boat, { h: -1.1, driven: false, aboard: [], moor: { x, y, rope: 0 } });
    town.systems.oil.spill(x, y, 8, { lit: 0, old: 30, burns: 60 });
    run(3);
    expect(boat.damage).toBeGreaterThan(20);
    expect(boat.damage).toBeLessThan(70);
    run(12);
    expect(boat.damage).toBe(100);
  });

  test("a wooden pier falls apart, one piece after the other", () => {
    const { town, run, hero } = start();
    const { planks } = town.ground;
    const p = [...planks.all].find((o) => !planks.isAshore(o) && !town.systems.rafts.isSturdy(o));
    if (!p) throw new Error("no pier");
    Object.assign(hero, { x: p.x + 60, y: p.y, h: 0 });
    town.systems.oil.spill(p.x, p.y, 8, { lit: 0, old: 30, burns: 120 });
    run(6);
    expect(planks.holes.size).toBe(0);
    run(30);
    expect(planks.holes.size).toBeGreaterThan(3);
  });
});

test("the ladder is where fire is not", () => {
  expect(LADDER.a).toBeLessThan(HELM.a);
});
