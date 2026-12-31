/**
 * What is asked in every step or by a button, with many conditions: the door of a safehouse at the water, a car that goes down with them
 * in it, and the lamps. How that plays from begin to end: `waterdoor.test.ts` and `depths.test.ts`.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { DROWNS, FULL } from "../people/health";
import { upFrom } from "../shops/den";
import { onMapOf, unitsOf } from "../shops/units";
import { APART } from "./height";
import type { Loose } from "./loose";
import { UNDER as DEEP, isUnder } from "./sinking";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";
import { when } from "./testwhen";
import { FROM_BOAT, STEPS_ON, type WaterDoor } from "./waterdoor";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  return own;
};
let own: ReturnType<typeof start>;
beforeEach(() => {
  own = start();
});

describe("the door at the water", () => {
  const [unit, other] = [...own_units()];
  function own_units() {
    const { flow } = start();
    const all = [...flow.finder.everyHouse()].flatMap((h) => unitsOf(city, h));
    return all.slice(0, 2);
  }
  if (!unit || !other) throw new Error("No two shops in this city");

  /** One right before them, and one of another safehouse further on. */
  const doors = () => {
    const { me, hero, town, seat } = own;
    const at = (off: number, of = unit): WaterDoor => ({
      ...{ unit: of, x: hero.x + off, y: hero.y, dx: 0, dy: 1 },
    });
    const [near, far] = [at(1), at(30, other)];
    vi.spyOn(town, "waterDoors", "get").mockReturnValue([far, near]);
    const boat = seat("bobber");
    hero.car = null;
    const asks = () => me.waterDoor();
    return { me, hero, town, near, far, boat, asks };
  };

  test("on foot at the hatch, and further off when they swim", () => {
    const { hero, near, asks } = doors();
    const from = (off: number, so = {}) => when(hero, { x: near.x - off, ...so }, asks);
    expect(asks()).toBe(near);
    expect([from(STEPS_ON - 0.02), from(STEPS_ON + 0.02)]).toEqual([near, null]);
    const swims = { swims: true };
    expect([from(FROM_BOAT / 2 - 0.02, swims), from(FROM_BOAT / 2 + 0.02, swims)]).toEqual([
      ...[near, null],
    ]);
    // Not from above or from below.
    expect(when(hero, { h: APART - 0.02 }, asks)).toBe(near);
    expect(when(hero, { h: APART + 0.02 }, asks)).toBeNull();
    expect(when(hero, { h: -APART - 0.02 }, asks)).toBeNull();
  });

  test("not when they are busy", () => {
    const { me, hero, near, asks } = doors();
    for (const so of [{ down: 0.1 }, { z: 0.1 }]) expect(when(hero, so, asks)).toBeNull();
    expect(when(me.machines, { run: {} }, asks)).toBeNull();
    expect(when(me, { arrested: true }, asks)).toBeNull();
    expect(when(me, { seat: {} }, asks)).toBeNull();
    expect(when(me, { shut: {} }, asks)).toBeNull();
    expect(when(me, { travels: { now: { kind: "ride" } } }, asks)).toBeNull();
    expect(asks()).toBe(near);
  });

  test("out of a boat that lies beside it, and out of nothing else", () => {
    const { hero, near, boat, asks } = doors();
    const reach = FROM_BOAT + boat.wide / 2;
    // It is the boat that has to be there.
    const sits = (off: number, car: Partial<Loose> = {}, by: "car" | "rides" = "car") => {
      Object.assign(boat, { x: near.x - off, y: near.y, vx: 0, vy: 0, vehicle: BOAT }, car);
      return when(hero, { [by]: boat, x: near.x + 60 }, asks);
    };
    const BOAT = boat.vehicle;
    expect([sits(reach - 0.02), sits(reach + 0.02)]).toEqual([near, null]);
    expect(sits(1, {}, "rides")).toBe(near);
    expect([sits(1, { vx: 2.9, vy: 3.9 }), sits(1, { vx: 3.1, vy: 4.1 })]).toEqual([near, null]);
    expect(sits(1, { vehicle: vehicleOf("merrow") })).toBeNull();
    expect(sits(1, { vehicle: vehicleOf("debtor") })).toBeNull();
  });

  test("inside at the ladder, and that is the one of this safehouse", () => {
    const { me, hero, boat, near, far, asks } = doors();
    const { a, b } = upFrom(other);
    const place = { unit: other, toRoom: vi.fn(() => ({ a, b })) };
    const inside = (so = {}) => when(me, { inside: { ...place, ...so } }, asks);
    const safe = vi.spyOn(me, "safe", "get").mockReturnValue(true);
    expect(inside()).toBe(far);
    expect(place.toRoom).toHaveBeenLastCalledWith(hero.x, hero.y);
    expect(inside({ toRoom: () => ({ a: a + 3, b: b + 3 }) })).toBeNull();
    expect(when(hero, { car: boat }, inside)).toBeNull();
    safe.mockReturnValue(false);
    expect(inside()).toBeNull();
    // One without water.
    safe.mockReturnValue(true);
    vi.spyOn(me.town, "waterDoors", "get").mockReturnValue([near]);
    expect(inside()).toBeNull();
  });

  test("who rides along in a boat does not sit in it any more", () => {
    const { me, hero, boat } = doors();
    const into = vi.spyOn(me, "goesInto").mockImplementation(() => undefined as never);
    hero.rides = boat;
    expect(me.usesWaterDoor()).toBe(true);
    expect([hero.rides, into.mock.calls.length]).toEqual([null, 1]);
  });

  test("they go in, and out again on dry feet", () => {
    const { me, hero, near, far } = doors();
    const into = vi.spyOn(me, "goesInto").mockImplementation(() => undefined as never);
    const wet = { rides: null, swims: true, vz: 1, vx: 2, vy: 3, v: 4 };
    const dry = { rides: null, swims: false, z: 0, vz: 0, vx: 0, vy: 0, v: 0 };
    Object.assign(hero, wet);
    expect(me.usesWaterDoor()).toBe(true);
    expect(into.mock.calls).toEqual([[unit]]);
    // At the top of the ladder, with their back to it.
    const { a, b } = upFrom(unit);
    const [x, y] = onMapOf(unit, a, b);
    expect(hero).toMatchObject({ ...dry, x, y, dx: -unit.uy, dy: unit.ux });

    vi.spyOn(me, "waterDoor").mockReturnValue(far);
    Object.assign(me, { inside: { unit: other } });
    Object.assign(hero, wet);
    expect(me.usesWaterDoor()).toBe(true);
    expect(hero).toMatchObject({ ...dry, x: far.x, y: far.y, dx: 0, dy: 1 });
    expect([me.inside, into.mock.calls.length]).toEqual([null, 1]);
    vi.mocked(me.waterDoor).mockReturnValue(null);
    Object.assign(hero, { x: near.x });
    expect(me.usesWaterDoor()).toBe(false);
    expect([hero.x, into.mock.calls.length]).toEqual([near.x, 1]);
  });
});

describe("a car that goes down with them in it", () => {
  test("says how long they still have", () => {
    const { me, hero, seat } = own;
    const car = seat();
    const says = () => me.sinking;
    expect(says()).toBeNull();
    car.sunk = DEEP / 4;
    expect(isUnder(car)).toBe(false);
    expect(says()).toEqual({ under: false, left: 0.75 });
    car.sunk = 0;
    expect(says()).toEqual({ under: false, left: 1 });
    car.sunk = DEEP + 0.01;
    me.vitals.health = FULL / 5;
    expect(says()).toEqual({ under: true, left: 0.2 });
    expect(when(me.vitals, { condition: "down" }, says)).toBeNull();
    expect(when(hero, { car: null, rides: car }, says)?.under).toBe(true);
    expect(when(hero, { car: null }, says)).toBeNull();
  });

  test("they drown in it, but nobody stays on a bike", () => {
    const { me, run, seat } = own;
    const car = seat();
    me.vitals.health = 50;
    me.vitals.armour = 40;
    // There is air in it for as long as it floats.
    Object.assign(car, { sunk: DEEP / 2, h: -1 });
    run(STEP / 2);
    expect(me.vitals.health).toBe(50);
    Object.assign(car, { sunk: DEEP + 0.1, h: -3 });
    run(STEP / 2);
    expect(me.vitals.health).toBeCloseTo(50 - DROWNS * STEP, 6);
    expect([me.vitals.armour, me.vitals.condition]).toEqual([40, "up"]);
    me.how = "fall";
    me.vitals.health = DROWNS * STEP * 0.5;
    run(STEP / 2);
    expect([me.how, me.vitals.condition === "up"]).toEqual(["drown", false]);

    own = start();
    const bike = own.seat("gravelgrin");
    // On the street they stay on it.
    own.run(STEP / 2);
    expect(own.hero).toMatchObject({ car: bike, swims: false });
    Object.assign(bike, { sunk: 0.1, h: -1 });
    Object.assign(own.hero, { h: 1 });
    own.run(STEP / 2);
    expect(own.hero).toMatchObject({ car: null, rides: null, swims: true, h: 0, v: 1 });
    expect(Math.hypot(own.hero.x - bike.x, own.hero.y - bike.y)).toBeLessThan(0.2);
    expect(own.me.vitals.health).toBe(100);
  });
});

test("half a second in the air is a jump, but not for a wreck or a boat", () => {
  const { town, hero, run, seat } = own;
  const jumped = vi.spyOn(town, "jumped").mockImplementation(() => {});
  const flies = vi.spyOn(town.floors, "flies");
  /** So many steps in the air, and how it lands. */
  const jumps = (steps: number, damage = 0, name = "merrow") => {
    hero.car = null;
    const car = seat(name);
    jumped.mockClear();
    flies.mockReturnValue(true);
    for (let k = 0; k < steps; k++) run(STEP / 2);
    flies.mockReturnValue(false);
    car.damage = damage;
    run(STEP / 2);
    return jumped.mock.calls.length;
  };
  // 30 steps are a hair less than half a second. And two short ones are not a long one.
  const enough = 31;
  expect([enough, enough - 1, enough - 1].map((steps) => jumps(steps))).toEqual([1, 0, 0]);
  expect([jumps(enough, 99), jumps(enough, 100)]).toEqual([1, 0]);
  // It never comes to that question: see `helm`.
  expect(jumps(enough, 0, "bobber")).toBe(0);
});

test("the lamps of what they drive go off and on again", () => {
  const { me, hero, seat } = own;
  expect(me.dims()).toBe(false);
  const car = seat();
  expect([me.dims(), car.dim]).toEqual([true, true]);
  expect([me.dims(), car.dim]).toEqual([true, false]);
  car.damage = 99;
  expect([me.dims(), car.dim]).toEqual([true, true]);
  car.damage = 100;
  expect([me.dims(), car.dim]).toEqual([false, true]);
  Object.assign(hero, { car: null, rides: car });
  expect(me.dims()).toBe(false);
});
