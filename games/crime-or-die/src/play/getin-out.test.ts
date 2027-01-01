/**
 * Who gets the wheel, where somebody comes out of what they were in, and what the one key does first when there is more than one thing for
 * it. See `getin.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Box, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import * as afloat from "./afloat";
import { APART } from "./height";
import type { Wall } from "./kerb";
import { JUMP, type Loose } from "./loose";
import { BODY } from "./shove";
import { asked } from "./teststreet";
import { when } from "./testwhen";
import { nothing, DIR, besideThem } from "./testgetin";


vi.setConfig({ testTimeout: 60_000 });

const { C, S, start } = besideThem();
type Own = ReturnType<typeof start>;

describe("the wheel", () => {
  test("they have it when nobody else does, or else they sit down beside them", () => {
    const { me, town, hero } = start();
    const car = {} as Loose;
    // Whoever stole it is known by what they came out of, so this is asked before they sit in it.
    const board = vi.spyOn(town, "board").mockImplementation(() => {
      expect(hero.car).toBeNull();
    });
    const along = vi.spyOn(town, "rideAlong").mockImplementation(nothing);
    const door = vi.spyOn(me, "within").mockReturnValue(null);
    expect(me.getIn()).toBe(false);
    door.mockReturnValue({ label: "", get: () => null, along: false, line: false });
    expect(me.getIn()).toBe(false);
    Object.assign(hero, { rides: {}, swims: true });
    // What it comes loose as may be something else to them: what they saw before that counts.
    const get = () => {
      door.mockReturnValue({ label: "", get: () => null, along: true, line: false });
      return car;
    };
    door.mockReturnValue({ label: "", get, along: false, line: false });
    expect(me.getIn()).toBe(true);
    expect(asked(board, { me })).toEqual([["me", car]]);
    expect(hero).toMatchObject({ rides: null, swims: false });
    expect([hero.car === car, me.last === car, along.mock.calls.length]).toEqual([true, true, 0]);
    hero.car = null;
    door.mockReturnValue({ label: "", get: () => car, along: true, line: false });
    expect(me.getIn()).toBe(true);
    expect(asked(along, { me })).toEqual([["me", car]]);
    expect([hero.car, board.mock.calls.length]).toEqual([null, 1]);
  });

  test("they take it over when whoever had it left", () => {
    const { me, town, hero, seat } = start();
    const drives = vi.spyOn(me, "drives").mockImplementation(nothing);
    const car = seat();
    expect([me.canTakeWheel(), me.takeWheel()]).toEqual([false, false]);
    Object.assign(hero, { car: null, rides: car });
    expect(me.canTakeWheel()).toBe(true);
    expect(me.takeWheel()).toBe(true);
    expect(drives.mock.calls).toEqual([[car]]);
    const can = () => me.canTakeWheel();
    expect(when(car, { damage: 100 }, can)).toBe(false);
    expect(when(car, { damage: 99 }, can)).toBe(true);
    expect(when(me.law, { cuffs: true }, can)).toBe(false);
    vi.spyOn(town, "driverOf").mockReturnValue({} as never);
    expect([can(), me.takeWheel(), drives.mock.calls.length]).toEqual([false, false, 1]);
  });

  test("they leave a trailer behind", () => {
    const { me, town, hero, seat } = start();
    const off = vi.spyOn(town, "uncouple").mockReturnValue(true);
    expect([me.drop(), off.mock.calls.length]).toEqual([false, 0]);
    const car = seat();
    expect([me.drop(), off.mock.calls]).toEqual([true, [[car]]]);
    off.mockReturnValue(false);
    expect(me.drop()).toBe(false);
    Object.assign(hero, { car: null, rides: car });
    expect([me.drop(), off.mock.calls.length]).toEqual([false, 2]);
  });
});

describe("where they come out", () => {
  const sits = (name = "merrow") => {
    const own = start();
    const car = own.seat(name, DIR);
    Object.assign(car, { h: 1 });
    own.me.near.walls = [];
    /** So far to the right of the middle of the car. */
    const aside = (b: number, a = 0) => ({
      x: expect.closeTo(car.x + C * a - S * b, 9),
      y: expect.closeTo(car.y + S * a + C * b, 9),
    });
    const wall = (b: number, more: Partial<Wall> = {}): Wall => {
      const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
      const box: Box = { x: car.x - S * b, y: car.y + C * b, dir: DIR, long: 9, wide: 1, ...still };
      return { ...box, ...more } as Wall;
    };
    return { ...own, car, aside, wall };
  };

  test("beside their own door, or on the other side when there is a wall", () => {
    const { me, car, aside, wall } = sits();
    const off = car.wide / 2 + 0.6;
    const left = { ...aside(-off), side: -1, swims: false };
    const right = { ...aside(off), side: 1, swims: false };
    expect(me.beside(car, true)).toEqual(left);
    expect(me.beside(car, false)).toEqual(right);
    // A wall whose side they would just touch.
    me.near.walls = [wall(-off - 0.5 - BODY - 0.02)];
    expect(me.beside(car, true)).toEqual(left);
    me.near.walls = [wall(-off - 0.5 - BODY + 0.02)];
    expect(me.beside(car, true)).toEqual(right);
    expect(me.beside(car, false)).toEqual(right);
    // What only stops who falls, and what stands on another floor.
    me.near.walls = [wall(-off, { bar: true }), wall(-off, { h: 1 + APART + 0.1 })];
    expect(me.beside(car, true)).toEqual(left);
    me.near.walls = [wall(-off), wall(off)];
    expect(me.beside(car, true)).toBeNull();
    me.near.walls = [wall(off)];
    expect(me.beside(car, false)).toEqual(left);
  });

  test("of a ship on its bridge, and never when it breaks", () => {
    const { me, town, car } = sits("debtor");
    const toMap = vi.fn((a: number, b: number) => [a * 2, b * 3]);
    const vessel = { plan: { helm: { a: 5, b: 7 }, deck: 6 }, toMap };
    const of = vi.spyOn(town.systems.ships, "of").mockReturnValue(vessel as never);
    const bridge = { x: 10, y: 21, side: 1, swims: false, deck: 6 };
    expect(me.beside(car, true)).toEqual(bridge);
    expect(of).toHaveBeenLastCalledWith(car);
    of.mockReturnValue(null);
    expect(me.beside(car, true)).toBeNull();
    // Of a boat with a deck at sea too. At a pier they step off it.
    car.vehicle = vehicleOf("tax-haven");
    const shore = vi.spyOn(afloat, "ashore").mockReturnValue({ x: 1, y: 2, dry: true });
    of.mockReturnValue(vessel as never);
    expect(me.beside(car, true)).toEqual({ x: 1, y: 2, side: -1, swims: false });
    shore.mockReturnValue({ x: 1, y: 2, dry: false });
    expect(me.beside(car, true)).toEqual(bridge);
    // And without one they swim, just as out of a car that sinks.
    of.mockReturnValue(null);
    expect(me.beside(car, true)).toEqual({ x: 1, y: 2, side: -1, swims: true });
    car.vehicle = vehicleOf("merrow");
    car.sunk = 0.2;
    expect(me.beside(car, true)).toEqual({ x: 1, y: 2, side: -1, swims: true });
  });

  test("of a boat on a spot of the shore without a wall", () => {
    const { me, town, car, wall } = sits("bobber");
    const shore = vi.spyOn(afloat, "ashore").mockReturnValue({ x: 1, y: 2, dry: true });
    me.near.walls = [wall(3)];
    me.beside(car, true);
    const [box, ground, free] = shore.mock.lastCall ?? [];
    expect([box === car, ground === town.ground]).toEqual([true, true]);
    const at = (b: number) => free?.(car.x - S * b, car.y + C * b);
    expect([at(3), at(3.5 + BODY - 0.02), at(3.5 + BODY + 0.02)]).toEqual([false, false, true]);
  });

  /** They get out of something that goes so fast, to a side that a test chooses. */
  const jumps = (v: number, more: object = {}, name = "merrow", rides = false) => {
    const own = sits(name);
    const { me, hero, car } = own;
    Object.assign(car, { vx: v * 0.6, vy: v * 0.8, h: 3 });
    if (rides) Object.assign(hero, { car: null, rides: car });
    Object.assign(hero, { v: 2, z: 0, vz: 0, vx: 0, vy: 0, down: 0, flails: true, swims: false });
    const at = { x: 11, y: 22, side: -1, swims: false, ...more };
    const beside = vi.spyOn(me, "beside").mockReturnValue(at as never);
    return { ...own, beside, out: me.getOut() };
  };

  test("standing still they stand there, and look the way that it looks", () => {
    const { me, hero, car, out, beside } = jumps(JUMP - 0.1);
    expect(out).toBe(true);
    expect(beside.mock.calls).toEqual([[car, true]]);
    const way = { dx: C, dy: S };
    const still = { car: null, rides: null, v: 0, down: 0, z: 0, swims: false };
    expect(hero).toMatchObject({ x: 11, y: 22, h: 3, ...way, ...still });
    expect([car.wild === true, me.shake]).toEqual([false, 0]);
    // Whoever sat beside them gets out on the other side.
    const other = jumps(0, {}, "merrow", true);
    expect(other.beside.mock.calls).toEqual([[other.car, false]]);
    expect(other.hero.rides).toBeNull();
    // With a wall on both sides nobody gets out, and without a car there is nothing to get out of.
    other.beside.mockReturnValue(null);
    expect(other.me.getOut()).toBe(false);
    other.hero.car = other.car;
    expect([other.me.getOut(), other.hero.car === other.car]).toEqual([false, true]);
  });

  test("out of a car that drives they roll over the ground, and it goes on without them", () => {
    for (const side of [1, -1]) {
      const v = 10;
      const { me, hero, car, out } = jumps(v, { side });
      expect(out).toBe(true);
      const [vx, vy] = [v * 0.6 * 0.85 - S * side * 3, v * 0.8 * 0.85 + C * side * 3];
      expect(hero).toMatchObject({ vx: expect.closeTo(vx, 9), vy: expect.closeTo(vy, 9) });
      expect(hero).toMatchObject({ vz: 1.6, z: 0.05, down: 1, flails: false });
      expect([car.wild, me.shake]).toEqual([true, expect.closeTo(v / 60, 9)]);
    }
    // Nobody flies faster than that, and they lie there no longer.
    const fast = jumps(30);
    expect(fast.hero.vx).toBeCloseTo(30 * 0.6 * 0.5 + S * 3, 9);
    expect([fast.hero.down, fast.me.shake]).toEqual([1.4, 0.3]);
    fast.me.shake = 0.9;
    fast.hero.car = fast.car;
    fast.me.getOut();
    expect(fast.me.shake).toBe(0.9);
    // The driver is still in it.
    const other = jumps(10, {}, "merrow", true);
    expect([other.car.wild === true, other.hero.down]).toEqual([false, 1]);
    // From fourteen kilometres an hour on nobody just steps out.
    const [slow, quick] = [jumps(3.95).hero.down, jumps(4.05).hero.down];
    expect([slow > 0, quick > 0]).toEqual([false, true]);
  });

  test("out of a boat they are in the water at once, or on its deck", () => {
    const swims = jumps(10, { swims: true }, "bobber");
    expect(swims.hero).toMatchObject({ h: 0, swims: true, down: 0, z: 0 });
    const { me } = swims;
    me.was = { x: 0, y: 0 };
    const deck = jumps(10, { deck: 6 }, "debtor");
    expect(deck.hero).toMatchObject({ h: 6, swims: false, down: 0 });
    expect(deck.me.was).toEqual({ x: 11, y: 22 });
    // Only then: beside a car that is where the car was.
    const car = jumps(0);
    expect(car.me.was).not.toEqual({ x: 11, y: 22 });
    // A deck as high as the water is one too.
    expect(jumps(10, { deck: 0 }, "debtor").hero.down).toBe(0);
  });
});

describe("the one key", () => {
  /** All that it can be for, in the order in which it asks. */
  const ALL = [
    ...["climbsOut", "climbAboard", "getUpFromTable", "usesWaterDoor", "pullsOpen", "jumpsOver"],
    ...["leave", "pickUp", "handles", "openGate", "loadsUp", "reads", "talks", "boards"],
    ...["getIn", "workCrane", "play", "climbsIn"],
  ] as const;
  /** Everything from the `first` one on would do something now. Which of them did? */
  const uses = (first: number, more: (own: Own) => void = nothing) => {
    const own = start();
    const { me } = own;
    const did: string[] = [];
    for (const [k, name] of ALL.entries()) {
      const of = name === "climbsOut" || name === "climbsIn" ? me.hideout : me;
      const acts = () => {
        if (k >= first) did.push(name);
        return k >= first;
      };
      vi.spyOn(of as unknown as Record<string, () => unknown>, name).mockImplementation(
        name === "boards" ? () => (k >= first ? { act: acts } : null) : acts,
      );
    }
    vi.spyOn(me, "ladder").mockReturnValue({ low: false } as never);
    vi.spyOn(me, "job", "get").mockReturnValue(null);
    more(own);
    return [me.use(), did] as const;
  };

  test("does the first thing that there is, and only that", () => {
    for (const [k, name] of ALL.entries()) {
      const [is, did] = uses(k);
      expect(is, name).toBe(true);
      // They are up a ladder before it asks for a table or a door at the water. Nobody has both.
      expect(did, name).toEqual(name === "climbAboard" ? [name, "getUpFromTable"] : [name]);
    }
    expect(uses(ALL.length)).toEqual([false, []]);
    // Up a ladder, and there is nothing else.
    const ladder = ({ me }: Own) => vi.spyOn(me, "climbAboard").mockReturnValue(true);
    expect(uses(ALL.length, ladder)).toEqual([true, []]);
  });

  test("does nothing with an officer", () => {
    expect(uses(0, ({ me }) => Object.assign(me.law, { cuffs: true }))).toEqual([false, []]);
  });

  test("goes up a high ladder, and leaves a low deck to the other key", () => {
    const from = ALL.indexOf("climbAboard");
    const low = ({ me }: Own) => vi.spyOn(me, "ladder").mockReturnValue({ low: true } as never);
    expect(uses(from, low)).toEqual([true, ["getUpFromTable"]]);
    const none = ({ me }: Own) => vi.spyOn(me, "ladder").mockReturnValue(null);
    expect(uses(from, none)).toEqual([true, ["getUpFromTable"]]);
  });

  test("puts nothing down that they carry for a job: that is another key", () => {
    const from = ALL.indexOf("handles");
    const job = (can: string) => (own: Own) => {
      vi.spyOn(own.me, "job", "get").mockReturnValue({ can } as never);
    };
    expect(uses(from, job("put"))).toEqual([true, ["openGate"]]);
    expect(uses(from, job("take"))).toEqual([true, ["handles"]]);
  });

  test("gets on what stands at their stop, but a car right beside them goes before a bus", () => {
    const { me } = start();
    const [bus, tram] = [{ bus: true, act: nothing }, { act: nothing }];
    const choices = vi.spyOn(me, "choices").mockReturnValue([]);
    const door = vi.spyOn(me, "within").mockReturnValue(null);
    const near = (line: boolean) => ({ label: "", get: () => null, along: false, line });
    expect(me.boards()).toBeNull();
    choices.mockReturnValue([bus, tram] as never);
    expect(me.boards()).toBe(bus);
    door.mockReturnValue(near(false));
    expect(me.boards()).toBeNull();
    // It is that bus.
    door.mockReturnValue(near(true));
    expect(me.boards()).toBe(bus);
    door.mockReturnValue(near(false));
    choices.mockReturnValue([tram, bus] as never);
    expect(me.boards()).toBe(tram);
  });
});

test("the street stays empty while nothing happens on it", () => {
  const { town, run } = start();
  run(STEP);
  expect(town.loose).toEqual([]);
});
