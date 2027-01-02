/**
 * In which car somebody sits on their own page, and what of it goes up: getting in, staying in it, getting out, and changing seats. Whether
 * the town agrees, and what comes of that, is in `pagehears.test.ts`. There are always two cars here, so that the other one can be taken for it.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { deckOf } from "../drive/boatseats";
import { FLEET } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import { SWIMS } from "../play/effects";
import { noLaw } from "../play/law";
import type { Loose } from "../play/loose";
import { car, carLook, HERE, near, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { type Near, packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** Two cars, 7 and 8, with nobody in them. */
const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0, mates: 0 }) }));

/** A page of somebody out at sea, that heard this at 100 seconds. */
function open(first: Partial<Near> = { cars }) {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet(first)).text, "", []);
  const { mirror, me } = page;
  page.flow.advance(100, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  // Where a car rolls to is not what this is about.
  vi.spyOn(mirror, "roll").mockImplementation(() => {});
  const hears = (t: number, more: Partial<Near> = {}) => mirror.hear(t, quiet({ cars, ...more }));
  /** What waits here, by its name. */
  const words = () => mirror.controls([60, 40]).r.map(([k]) => k);
  const numbered = (id: number) => must(mirror.numbered(id));
  const drives = (c: Loose) => {
    mirror.board(me, c);
    me.hero.car = c;
  };
  const rides = (c: Loose) => mirror.rideAlong(me, c);
  const steps = (many = 1) => {
    for (let k = 0; k < many; k++) mirror.step();
  };
  return { mirror, me, hero: me.hero, hears, words, numbered, drives, rides, steps };
}

describe("what goes up", () => {
  test("nothing for as long as they stay where they are", () => {
    const own = open();
    own.drives(own.numbered(7));
    own.steps(3);
    expect(own.words()).toEqual(["in"]);
    const next = open();
    next.rides(next.numbered(7));
    next.steps(3);
    expect(next.words()).toEqual(["along"]);
  });

  test("they get out before a step has seen them in it", () => {
    const own = open();
    own.drives(own.numbered(7));
    own.hero.car = null;
    own.steps(2);
    expect(own.words()).toEqual(["in", "out"]);
    const next = open();
    next.rides(next.numbered(7));
    next.hero.rides = null;
    next.steps(2);
    expect(next.words()).toEqual(["along", "off"]);
  });

  test("from the seat beside them to the wheel is one thing, and into another car are two", () => {
    const own = open();
    const c = own.numbered(7);
    own.rides(c);
    own.steps();
    own.hero.rides = null;
    own.drives(c);
    own.steps(2);
    expect(own.words()).toEqual(["along", "in"]);
    const next = open();
    next.rides(next.numbered(7));
    next.steps();
    next.hero.rides = null;
    next.drives(next.numbered(8));
    next.steps(2);
    expect(next.words()).toEqual(["along", "in", "off"]);
  });

  test("out of the one that they drove, and not out of the other one", () => {
    const { mirror, hero, numbered, steps } = open();
    const [a, b] = [numbered(7), numbered(8)];
    hero.car = a;
    steps();
    Object.assign(a, { x: 31, wild: true });
    Object.assign(b, { x: 41, wild: true });
    hero.car = b;
    steps(2);
    expect(mirror.controls([60, 40]).r.map(([what, x]) => [what, x])).toEqual([["out", 31]]);
    expect([a.wild, b.wild, mirror.wheel === b]).toEqual([false, true, true]);
    const { own } = must(mirror.cars.get(a));
    expect(own).toBe(100.45);
    expect(must(mirror.cars.get(b)).own).not.toBe(own);
  });

  test("the car is gone at the moment that they get out", () => {
    const { mirror, hero, numbered, drives, steps, words } = open();
    const c = numbered(7);
    drives(c);
    steps();
    mirror.remove(c);
    hero.car = null;
    steps();
    expect([words(), mirror.loose.includes(c)]).toEqual([["in", "out"], false]);
  });
});

describe("a page that is new, and does not know yet how the car looks that they were in", () => {
  test("they get into another one first: then nobody puts them back", () => {
    const own = open({ car: 7, cars: [car(7), must(cars[1])] });
    own.drives(own.numbered(8));
    own.hero.car = null;
    own.steps();
    own.hears(101, { car: 7, ack: 2 });
    expect(own.hero.car).toBeNull();
    const next = open({ car: 7, cars: [car(7), must(cars[1])] });
    next.rides(next.numbered(8));
    next.hero.rides = null;
    next.steps();
    next.hears(101, { car: 7, ack: 2 });
    expect(next.hero.car).toBeNull();
  });
});

test("a town that begins again from nothing knows of no seat, whatever they said before", () => {
  const { mirror, hero, numbered, rides, hears, me } = open();
  mirror.pay(1);
  rides(numbered(7));
  hears(101, { ack: 2, along: 7 });
  expect(hero.rides).toBe(numbered(7));
  mirror.forget();
  hears(102, { ack: 0, along: 0 });
  expect([hero.rides, me.hero.car]).toEqual([null, null]);
});

test("at night they are at home, whatever a moment ago still says about a patrol car (issue 666)", () => {
  const taken = { law: { ...noLaw(), cuffs: true }, along: 7 };
  const day = open();
  day.hears(101, taken);
  expect(day.hero.rides).toBe(day.numbered(7));
  const night = open();
  night.me.shut = {} as never;
  night.hears(101, taken);
  expect(night.hero.rides).toBeNull();
});

describe("who gets in", () => {
  const BOATS = ["splashback", "cab"].map((name, k) =>
    car(7 + k, {
      ...near(-30, 40 * k),
      look: carLook({
        ...{ was: 7 + k, aboard: 2, dice: 0.25 * (k + 1), mates: 0 },
        vehicle: FLEET.findIndex((v) => v.name === name),
      }),
    }),
  );
  const start = () => {
    const own = open({ cars: BOATS });
    const jumps = vi.spyOn(own.mirror, "allJump").mockImplementation(() => {});
    const flash = vi.spyOn(own.mirror, "flash").mockImplementation(() => {});
    return { ...own, jumps, flash };
  };

  test("has it to themselves: nobody drives it on, and it is theirs when it breaks something", () => {
    const { me, numbered, drives } = start();
    const [boat, other] = [numbered(7), numbered(8)];
    const was = { idle: 9, wild: true, by: null, driven: true };
    Object.assign(boat, was);
    Object.assign(other, was);
    drives(boat);
    expect([boat.idle, boat.wild, boat.by === me, boat.driven]).toEqual([0, false, true, false]);
    expect(other).toMatchObject(was);
  });

  test("the passengers on the deck jump too, each over their own side, and nobody is left there", () => {
    const { numbered, drives, jumps, flash } = start();
    jumps.mockRestore();
    const boat = numbered(7);
    const deck = deckOf(boat.vehicle);
    expect(deck.length).toBeGreaterThan(1);
    boat.mates = 2;
    drives(boat);
    const [c, s] = [Math.cos(boat.dir), Math.sin(boat.dir)];
    /** Of each splash: what it is, how far along the boat, and how far to which side of it. */
    const all = flash.mock.calls.map(([what, x, y]) => {
      const [dx, dy] = [x - boat.x, y - boat.y];
      return [what, dx * c + dy * s, dy * c - dx * s] as const;
    });
    // First those two, each from their own seat and beside the boat, and then who steered it.
    const seats = deck.slice(0, 2);
    expect(seats.map(({ b }) => Math.sign(b))).toEqual([-1, 1]);
    for (const [k, { a, b }] of seats.entries()) {
      const out = Math.sign(b) * (boat.wide / 2 + 0.9);
      expect(all[k]).toEqual(["plunge", expect.closeTo(a, 6), expect.closeTo(out, 6)]);
    }
    expect([all.length, boat.mates]).toEqual([3, 0]);
    expect(flash.mock.calls.at(-1)?.[3]).toBe(SWIMS + boat.dice);
    // And not off the other one.
    const next = start();
    next.jumps.mockRestore();
    next.numbered(7).mates = 2;
    next.drives(next.numbered(8));
    expect([next.flash.mock.calls, next.numbered(7).mates]).toEqual([[], 2]);
  });

  test("who steered a boat swims off at once, and whoever is on deck is asked to jump", () => {
    const { numbered, drives, jumps, flash } = start();
    const boat = numbered(7);
    expect(boat.driven).toBe(true);
    drives(boat);
    expect(jumps.mock.calls.map(([c]) => c === boat)).toEqual([true]);
    expect(flash).toHaveBeenCalledTimes(1);
    const [[what, x, y, size]] = flash.mock.calls as unknown as [[string, number, number, number]];
    // The dice of the boat say who that is.
    expect(boat.dice).toBeCloseTo(0.25, 2);
    expect([what, size]).toEqual(["plunge", SWIMS + boat.dice]);
    // Beside the boat, and not on it.
    const far = Math.hypot(x - boat.x, y - boat.y);
    expect(far).toBeGreaterThan(boat.wide / 2);
    expect(far).toBeLessThan(boat.long);
  });

  test("nobody swims off when nobody steered it, from a car, or when the police have it", () => {
    for (const change of ["nobody", "a car", "police"] as const) {
      const { mirror, numbered, drives, jumps, flash } = start();
      const boat = numbered(change === "a car" ? 8 : 7);
      if (change === "nobody") boat.driven = false;
      if (change === "police") must(mirror.cars.get(boat)).police = "off" as never;
      drives(boat);
      expect([jumps.mock.calls.length, flash.mock.calls], change).toEqual([1, []]);
    }
  });

  test("at the side of a pier they step on it, and nobody is in the water", () => {
    const { mirror, numbered, drives, flash } = start();
    const boat = numbered(7);
    // The pier begins 20 metres to the east, and is 3 metres wide.
    Object.assign(boat, { x: HERE.x + 26, y: HERE.y - boat.wide / 2 - 0.3, dir: 0 });
    expect(mirror.ground.at(HERE.x + 26, HERE.y + 1).water).toBe(false);
    drives(boat);
    expect(flash).not.toHaveBeenCalled();
  });
});
