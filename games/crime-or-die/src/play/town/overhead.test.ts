/**
 * The police on the road, on the town alone: whose tyres are flat, and what hides somebody from above. Everything stands right before or
 * right behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { colourOf, type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];

/** Nothing hangs over anybody, unless a test says so. */
function start() {
  const all = policeTown(city, HERE);
  const { town, me } = all;
  Object.assign(me.hero, { x: HERE.x, y: HERE.y, h: 0, car: null });
  const roof = vi.spyOn(town.floors, "covered").mockReturnValue(false);
  me.near.kerbs.length = 0;
  const make = (name: string, more: Partial<Loose> = {}) => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, 0);
    return Object.assign(car, { driven: false }, more);
  };
  return { ...all, roof, make };
}

test("a tree hides who is under its leaves, at about the same height, and so does a roof", () => {
  const { town, roof } = start();
  const under = (kerb: object, h = 0) => {
    const tree = { what: "tree", x: HERE.x, y: HERE.y, h: 0, ...kerb };
    return town.covered({ near: { kerbs: [tree] } } as unknown as Guest, HERE.x, HERE.y, h);
  };
  expect([under({ x: HERE.x + 2.3 }), under({ x: HERE.x + 2.5 })]).toEqual([true, false]);
  expect([under({ y: HERE.y - 2.3 }), under({ y: HERE.y - 2.5 })]).toEqual([true, false]);
  expect([under({}, 1.9), under({}, 2.1), under({ h: 5 }, 3.1)]).toEqual([true, false, true]);
  expect(under({ what: "lamp" })).toBe(false);
  roof.mockReturnValue(true);
  expect(under({ what: "lamp" }, 4)).toBe(true);
  expect(roof).toHaveBeenLastCalledWith(HERE.x, HERE.y, 4);
});

test("a patrol car out of nowhere has the looks of the police, and was nothing before", () => {
  const { town } = start();
  const car = town.patrolCar(HERE.x + 5, HERE.y + 6, 0.7);
  const vehicle = vehicleOf("patrol");
  expect(car).toMatchObject({ vehicle, colour: colourOf(vehicle, 0.5), dice: 0.5, from: "" });
  expect([car.x, car.y, car.dir]).toEqual([HERE.x + 5, HERE.y + 6, 0.7]);
  expect(town.loose).toContain(car);
});

test("spikes: a player on foot does not end it for who comes after them", () => {
  const { town, me, make } = start();
  town.systems.desk.strips.push({ id: 1, x: HERE.x + 10, y: HERE.y, dir: 0, long: 6, out: true });
  const car = make("merrow");
  const onFoot = { hero: { ...me.hero, car: null } } as unknown as Guest;
  town.guests.unshift(onFoot);
  me.hero.car = car;
  town.systems.desk.spikes();
  car.x += 20;
  town.systems.desk.spikes();
  expect(car.flat).toBe(true);
});

test("spikes: from where the car was in the step before, on the street, and not twice", () => {
  const { town, me, make } = start();
  const show = vi.spyOn(town, "show");
  town.systems.desk.strips.push({ id: 1, x: HERE.x + 10, y: HERE.y, dir: 0, long: 6, out: true });
  /** Two steps: before the strip, and then past it. */
  const over = (car: Loose, more: Partial<Loose> = {}) => {
    me.hero.car = car;
    Object.assign(car, { x: HERE.x, y: HERE.y });
    town.systems.desk.spikes();
    Object.assign(car, { x: HERE.x + 20, y: HERE.y + 1, ...more });
    town.systems.desk.spikes();
    return car.flat;
  };
  town.systems.desk.spikes();
  const car = make("merrow");
  expect(over(car)).toBe(true);
  const shatter = { kind: "shatter", h: 0, vx: 0, vy: 0, made: "metal" };
  expect(show.mock.calls).toEqual([[{ ...shatter, x: HERE.x + 20, y: HERE.y + 1 }]]);
  over(car);
  expect(show).toHaveBeenCalledTimes(1);
  expect([over(make("merrow"), { h: 0.5 }), over(make("merrow"), { h: 0.51 })]).toEqual([
    ...[true, false],
  ]);
  expect(over(make("merrow"), { h: -0.51 })).toBe(false);
  expect(over(make("army-tank"))).toBe(false);
  const tune = vi.spyOn(town, "tuneOf").mockReturnValue({ nitro: 0, tyres: 2 });
  expect(over(make("merrow"))).toBe(true);
  tune.mockReturnValue({ nitro: 0, tyres: 3 });
  expect(over(make("merrow"))).toBe(false);
  tune.mockRestore();
  // The first step of a car that is past them already: nobody saw it come over them.
  const past = make("merrow", { x: HERE.x + 20 });
  me.hero.car = past;
  town.systems.desk.spikes();
  town.systems.desk.spikes();
  expect(past.flat).toBeFalsy();
  // And a strip that is still rolled up.
  for (const strip of town.systems.desk.strips) strip.out = false;
  expect(over(make("merrow"))).toBeFalsy();
});
