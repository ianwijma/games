/** A seatbelt keeps you in the car, and a helmet makes a fall hurt less (feedback 245 and 246). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FULL } from "../people/health";
import { Flow } from "../traffic/flow";
import { actionsOf, wanted } from "./actions";
import type { Loose } from "./loose";
import { HELMET } from "./safety";
import { PLAIN, testSpot } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
let world: World;
let flow: Flow;
let now: number;
const look = () => ({ x0: HERE.x - 80, y0: HERE.y - 60, x1: HERE.x + 80, y1: HERE.y + 60 });
function run(seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += STEP) {
    now += STEP;
    flow.advance(now, look());
    world.step({ ...HANDS_OFF, run: false });
    each?.();
  }
}
beforeEach(() => {
  flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0.001, hour: 14 });
  now = 100;
  flow.advance(now, look());
  world = new World(flow, HERE.x, HERE.y, parkedIn);
  world.friends = [{ id: "b", name: "b", x: 0, y: 0, h: 0, shop: 0, state: "stand" }];
  Object.assign(world.hero, { x: HERE.x, y: HERE.y });
  run(0.1);
  flow.people.walkers = [];
});
function seat(name: string): Loose {
  const car = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, HERE.x, HERE.y, 0);
  car.driven = false;
  world.hero.car = car;
  return car;
}
const own = () => actionsOf(world).find((a) => a.place === "pick up");
/** Runs into something that hard. True when they flew out. */
function crash(car: Loose, hard: number): boolean {
  const w = world as unknown as {
    hardest: number;
    holdOn: (c: Loose, x: number, y: number) => void;
  };
  w.hardest = hard;
  car.vx = 0;
  w.holdOn(car, 24, 0);
  return world.hero.car === null;
}

describe("a seatbelt", () => {
  test("nobody flies out of a car with it on, however hard it hits something", () => {
    let flew = 0;
    for (let k = 0; k < 20; k++) {
      const car = seat("merrow");
      run(0.1);
      if (crash(car, 28)) flew++;
      Object.assign(world.hero, { car: null, x: HERE.x, y: HERE.y, z: 0, vz: 0, down: 0 });
      world.town.remove(car);
    }
    expect(flew).toBeGreaterThan(5);
    for (let k = 0; k < 20; k++) {
      const car = seat("merrow");
      expect(world.belted).toBe(false);
      expect(own()).toMatchObject({ label: "Put your seatbelt on", key: "wear", rare: false });
      own()?.act();
      expect(world.belted).toBe(true);
      run(0.1);
      expect(crash(car, 28)).toBe(false);
      world.hero.car = null;
      expect(world.belted).toBe(false);
      world.town.remove(car);
    }
  });

  test("the button does it for you while you drive, but never takes it off", () => {
    const car = seat("merrow");
    run(0.1);
    expect(wanted(actionsOf(world))?.label).toBe("Get out");
    car.vx = 20;
    // To jump out at that speed is nothing anybody does by accident.
    expect(wanted(actionsOf(world))?.sign).toBe("belt");
    wanted(actionsOf(world))?.act();
    expect(wanted(actionsOf(world))).toBeNull();
    expect(own()).toMatchObject({ label: "Take your seatbelt off", rare: true });
  });

  test("there is none in a boat, and none for who rides along", () => {
    const boat = seat("bobber");
    expect(world.canWear()).toBeNull();
    Object.assign(world.hero, { car: null, rides: null });
    world.town.remove(boat);
    const car = seat("merrow");
    Object.assign(world.hero, { car: null, rides: car });
    expect(world.canWear()).toBeNull();
  });
});

describe("a helmet", () => {
  const falls = (helmet: boolean) => {
    Object.assign(world.hero, { x: HERE.x, y: HERE.y, vx: 14, vy: 0, z: 1.2, vz: 2, down: 1.4 });
    world.vitals.wake();
    world.helmet = helmet;
    run(3);
    return FULL - world.vitals.health;
  };
  test("a fall hurts less with it, and now and then it is gone after that", () => {
    const bare = falls(false);
    expect(bare).toBeGreaterThan(10);
    expect(falls(true)).toBeCloseTo(bare * HELMET.hurts, 0);
    let lost = 0;
    for (let k = 0; k < 30; k++) {
      falls(true);
      if (!world.helmet) lost++;
    }
    expect(lost).toBeGreaterThan(3);
    expect(lost).toBeLessThan(20);
    expect(world.helmetsLost).toBeGreaterThanOrEqual(lost);
  });

  test("they put it on when they sit on a bike, and it stays on when they get off", () => {
    expect(world.canWear()).toBeNull();
    const bike = seat("gravelgrin");
    expect(own()).toMatchObject({ label: "Put a helmet on" });
    own()?.act();
    expect(world.helmet).toBe(true);
    Object.assign(world.hero, { car: null, x: HERE.x + 3 });
    world.town.remove(bike);
    run(0.2);
    expect(world.helmet).toBe(true);
    expect(own()).toMatchObject({ label: "Take your helmet off", rare: true });
    own()?.act();
    expect(world.helmet).toBe(false);
    expect(own()).toBeUndefined();
  });
});
