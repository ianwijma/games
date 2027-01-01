/**
 * The desk of the police, on the town alone: whose tyres are flat after the spikes, and what it says and hands on. Everything stands right before
 * or right behind the point where it begins to count. The one on a page is in `room/police.test.ts` and `room/reports.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];

/** Spikes ten metres further on, and whoever plays at the spot. In the list stands a strip far away before them: every one of them counts. */
function start() {
  const all = policeTown(city, HERE);
  const { town, me } = all;
  Object.assign(me.hero, { x: HERE.x, y: HERE.y, h: 0, car: null });
  const make = (name: string, more: Partial<Loose> = {}) => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, 0);
    return Object.assign(car, { driven: false }, more);
  };
  const { desk } = town.systems;
  const strip = { y: HERE.y, dir: 0, long: 6, out: true };
  desk.strips.push({ id: 1, x: HERE.x - 400, ...strip }, { id: 2, x: HERE.x + 10, ...strip });
  return { ...all, desk, make };
}

test("spikes: a player on foot does not end it for who comes after them", () => {
  const { town, me, desk, make } = start();
  const car = make("merrow");
  const onFoot = { hero: { ...me.hero, car: null } } as unknown as Guest;
  town.guests.unshift(onFoot);
  me.hero.car = car;
  desk.spikes();
  car.x += 20;
  desk.spikes();
  expect(car.flat).toBe(true);
});

test("spikes: from where the car was in the step before, on the street, and not twice", () => {
  const { town, me, desk, make } = start();
  const show = vi.spyOn(town, "show");
  /** Two steps: before the strip, and then past it. */
  const over = (car: Loose, more: Partial<Loose> = {}) => {
    me.hero.car = car;
    Object.assign(car, { x: HERE.x, y: HERE.y });
    desk.spikes();
    Object.assign(car, { x: HERE.x + 20, y: HERE.y + 1, ...more });
    desk.spikes();
    return car.flat;
  };
  desk.spikes();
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
  desk.spikes();
  desk.spikes();
  expect(past.flat).toBeFalsy();
  // And a strip that is still rolled up.
  for (const strip of desk.strips) strip.out = false;
  expect(over(make("merrow"))).toBeFalsy();
});

/** Players in these cars, who all drive in the same step, the first one first. Which of them have flat tyres after it. */
function drives(names: readonly string[], seat: "car" | "rides" = "car") {
  const { town, desk, make } = start();
  const cars = names.map((name) => make(name));
  const all = cars.map((car) => ({ hero: { car: null, rides: null, [seat]: car } }));
  town.guests.splice(0, town.guests.length, ...(all as unknown as Guest[]));
  const step = (by: number) => {
    for (const car of cars) car.x += by;
    desk.spikes();
    return cars.map((car) => car.flat === true);
  };
  return { cars, step };
}

test("spikes: every car that comes over them, whatever became of the one before it", () => {
  for (const [names, flat] of [
    [
      ["merrow", "merrow"],
      [true, true],
    ],
    [
      ["army-tank", "merrow"],
      [false, true],
    ],
  ] as const) {
    const { step } = drives(names);
    step(0);
    expect(step(20)).toEqual(flat);
  }
  // Also behind one that had flat tyres already.
  const { cars, step } = drives(["merrow", "merrow"]);
  Object.assign(cars[0] as Loose, { flat: true });
  expect(step(0)).toEqual([true, false]);
  expect(step(20)).toEqual([true, true]);
});

test("spikes: a car that is mended behind them stays whole, also when it came over them with flat tyres", () => {
  const { cars, step } = drives(["merrow"]);
  const [car] = cars as [Loose];
  step(0);
  car.flat = true;
  step(20);
  car.flat = false;
  expect(step(5)).toEqual([false]);
});

test("spikes: only for who drives, and not for who rides along", () => {
  const { step } = drives(["merrow"], "rides");
  step(0);
  expect(step(20)).toEqual([false]);
});

test("every bridge that they closed is on the desk, in their order", () => {
  const { desk, police } = start();
  const mouths = [1, 2].map((x) => ({ x, y: 0 }));
  for (const mouth of mouths) {
    police.blocks.closed.push({ mouth, units: null, strip: null } as never);
  }
  police.blocks["tells"]();
  expect(desk.closed).toEqual(mouths);
});

test("how strong they are is what the police say at that moment, and what somebody tells goes to them", () => {
  const { me, police, desk } = start();
  for (const strength of ["low", "off", "high"] as const) {
    police.strength = strength;
    expect([desk.forces(), desk.policed()]).toEqual([strength, strength !== "off"]);
  }
  const [raided, forgives] = [vi.spyOn(police, "raided"), vi.spyOn(police, "forgives")];
  desk.suspects(me, 2);
  desk.caught(me);
  desk.yields();
  expect(raided.mock.calls.map(([who, heat]) => [who === me, heat])).toEqual([[true, 2]]);
  expect(forgives.mock.calls.map(([who]) => who === me)).toEqual([true]);
});
