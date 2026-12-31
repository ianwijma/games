/**
 * The police in the air and on the road, on the town alone: what hides somebody from above, what a bullet out of the helicopter hits, and
 * whose tyres are flat. Everything stands right before or right behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { colourOf, type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { CREW, lookOf } from "../../people/folk";
import type { Flying } from "../chopper";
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

test("a shot at the helicopter shows where it is, and not when there is none or when it falls", () => {
  const { town, me, police } = start();
  const hit = vi.spyOn(police.chopper, "hit").mockImplementation(() => {});
  const show = vi.spyOn(town, "show");
  town.hitAir(5, me);
  const air = { x: HERE.x + 3, y: HERE.y + 4, h: 9, falls: false } as Flying;
  police.chopper.flying = air;
  expect(town.flying).toBe(air);
  air.falls = true;
  town.hitAir(5, me);
  expect([hit.mock.calls, show.mock.calls]).toEqual([[], []]);
  air.falls = false;
  town.hitAir(5, me);
  expect(show).toHaveBeenCalledWith({ kind: "glass", x: air.x, y: air.y, h: 9, size: 1 });
  expect(hit).toHaveBeenCalledWith(5, me);
});

test("its bullet hits a player who is close enough, outside, and in the open", () => {
  const { town, me } = start();
  const mugged = vi.spyOn(me, "mugged").mockImplementation(() => {});
  const hits = (dx = 0) => {
    mugged.mockClear();
    town.rains(HERE.x + dx, HERE.y);
    return mugged.mock.calls;
  };
  expect(hits(0.85)).toEqual([[3, 0, 0, "army"]]);
  expect(hits(0.95)).toEqual([]);
  const covered = vi.spyOn(town, "covered").mockReturnValue(true);
  me.hero.h = 2;
  expect(hits()).toEqual([]);
  expect(covered).toHaveBeenLastCalledWith(me, HERE.x, HERE.y, 2);
  covered.mockReturnValue(false);
  for (const [what, is] of [
    ["shop", 7],
    ["away", true],
    ["gone", true],
  ] as const) {
    const getter = vi.spyOn(me, what as "away", "get").mockReturnValue(is as true);
    expect(hits(), what).toEqual([]);
    getter.mockRestore();
  }
  expect(hits()).toHaveLength(1);
});

test("and the car of a player once, however many sit in it, and as much as its steel lets through", () => {
  const { town, me, make } = start();
  const flash = vi.spyOn(town, "flash");
  const mugged = vi.spyOn(me, "mugged").mockImplementation(() => {});
  const hits = (car: Loose, dx: number) => {
    me.hero.car = car;
    const before = car.damage;
    town.rains(car.x + dx, car.y);
    return car.damage - before;
  };
  const car = make("merrow");
  const half = car.long / 2;
  expect([hits(car, half + 0.15), hits(car, half + 0.25)]).toEqual([3, 0]);
  expect(flash.mock.calls).toEqual([["glass", car.x + half + 0.15, car.y]]);
  town.guests.push(me);
  expect(hits(car, 0)).toBe(3);
  town.guests.pop();
  expect(hits(make("army-tank"), 0)).toBeCloseTo(0.09, 6);
  expect(hits(make("merrow", { damage: 99 }), 0)).toBe(1);
  // Nobody in a car feels it themselves, and a car without a player is not hit.
  expect(mugged).not.toHaveBeenCalled();
  const empty = make("merrow");
  me.hero.car = null;
  town.rains(empty.x, empty.y);
  expect(empty.damage).toBe(0);
});

test("and who walks there, but nobody inside and no soldier", () => {
  const { town, flow } = start();
  const punch = vi.spyOn(town, "punch").mockReturnValue(true);
  const walker = (kind: keyof typeof CREW, dx: number) => {
    const w = flow.people.join(HERE.x + 30 + dx, HERE.y, lookOf(CREW[kind], 7));
    if (!w) throw new Error("no street");
    return w;
  };
  const near = walker("driver", 0.85);
  walker("driver", 0.95);
  walker("soldier", 0);
  walker("driver", 0).indoors = {} as never;
  town.rains(HERE.x + 30, HERE.y);
  expect(punch.mock.calls).toEqual([[near, 50, 0, 0, null, true]]);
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
  town.strips.push({ id: 1, x: HERE.x + 10, y: HERE.y, dir: 0, long: 6, out: true });
  const car = make("merrow");
  const onFoot = { hero: { ...me.hero, car: null } } as unknown as Guest;
  town.guests.unshift(onFoot);
  me.hero.car = car;
  town.spikes();
  car.x += 20;
  town.spikes();
  expect(car.flat).toBe(true);
});

test("spikes: from where the car was in the step before, on the street, and not twice", () => {
  const { town, me, make } = start();
  const show = vi.spyOn(town, "show");
  town.strips.push({ id: 1, x: HERE.x + 10, y: HERE.y, dir: 0, long: 6, out: true });
  /** Two steps: before the strip, and then past it. */
  const over = (car: Loose, more: Partial<Loose> = {}) => {
    me.hero.car = car;
    Object.assign(car, { x: HERE.x, y: HERE.y });
    town.spikes();
    Object.assign(car, { x: HERE.x + 20, y: HERE.y + 1, ...more });
    town.spikes();
    return car.flat;
  };
  town.spikes();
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
  town.spikes();
  town.spikes();
  expect(past.flat).toBeFalsy();
  // And a strip that is still rolled up.
  for (const strip of town.strips) strip.out = false;
  expect(over(make("merrow"))).toBeFalsy();
});
