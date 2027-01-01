/**
 * What is asked in every step or by a button, with many conditions: a car that goes down with them in it, and the lamps. How that plays
 * from begin to end: `depths.test.ts`.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { DROWNS, FULL } from "../people/health";
import { UNDER as DEEP, isUnder } from "./sinking";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";
import { when } from "./testwhen";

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
