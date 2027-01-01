/**
 * Getting in and out: what somebody could get into from where they stand, the wheel of it, where they come out, and what the one key does
 * first when there is more than one thing for it. Everything stands on a street, and the town only writes down what it is asked.
 */
import { describe, expect, test, vi } from "vitest";
import { type Box, STEP } from "../drive/car";
import { CARGO, ON_ROUND, TRAMCAR, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Body } from "../traffic/body";
import * as afloat from "./afloat";
import { TANK } from "./army";
import { TRACTOR } from "./boxes";
import { APART } from "./height";
import type { Kerb, Wall } from "./kerb";
import { JUMP, type Loose, SLOW } from "./loose";
import { BODY } from "./shove";
import { PLAIN, testSpot } from "./testspot";
import { asked, sameStreet } from "./teststreet";
import { when } from "./testwhen";
import { SHIP } from "./vessel";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const nothing = () => {};
const street = sameStreet(city, HERE);
/** Which way everything here lies: no sine or cosine of it is 0 or 1. */
const DIR = 2.2;
const [C, S] = [Math.cos(DIR), Math.sin(DIR)];
/** How far they reach a car, and how much further they jump over the water. */
const [REACH, LEAPS] = [1.9, afloat.LEAPS];

/** They stand at the spot, with nothing round them. */
const start = () => {
  const own = street();
  const { me, hero, town, flow } = own;
  Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
  me.near.kerbs = [];
  const none = () => [];
  const lists = {
    tractors: vi.spyOn(town, "tractors").mockImplementation(none),
    floaters: vi.spyOn(town, "floaters").mockImplementation(none),
    haulers: vi.spyOn(town, "haulers").mockImplementation(none),
  };
  /** The middle of something of this size, with its long side so far from them. */
  const beside = ({ long, wide }: { long: number; wide: number }, far: number, along = 0) => {
    const [a, b] = [along * long, far + wide / 2];
    return { x: HERE.x + C * a - S * b, y: HERE.y + S * a + C * b };
  };
  const loose = (name: string, far: number, more: Partial<Loose> = {}) => {
    const car = town.free(vehicleOf(name), [9, 9, 9], 0.4, HERE.x, HERE.y, DIR);
    return Object.assign(car, beside(car, far), { driven: false }, more);
  };
  /** What they could get into, by name. */
  const could = () => me.within()?.label ?? null;
  return { ...own, me, hero, town, flow, lists, beside, loose, could };
};
type Own = ReturnType<typeof start>;
const labelOf = (name: string) => vehicleOf(name).label;

describe("a loose car beside them", () => {
  test("within reach of any side of it", () => {
    const { me, loose, could, beside } = start();
    const car = loose("merrow", REACH - 0.05);
    expect(could()).toBe(labelOf("merrow"));
    expect(me.within()).toMatchObject({ along: false, line: false, ours: false });
    expect(me.within()?.get()).toBe(car);
    Object.assign(car, beside(car, REACH + 0.05));
    expect(could()).toBeNull();
    Object.assign(car, beside(car, -REACH + 0.05 - car.wide));
    expect(could()).toBe(labelOf("merrow"));
    // Before its nose.
    for (const [far, is] of [
      [REACH - 0.05, true],
      [REACH + 0.05, false],
    ] as const) {
      for (const side of [1, -1]) {
        const off = side * (car.long / 2 + far);
        Object.assign(car, { x: HERE.x + C * off, y: HERE.y + S * off });
        expect(could() !== null, `${side * far}`).toBe(is);
      }
    }
  });

  test("the closest of them", () => {
    const { me, loose } = start();
    loose("merrow", 1.5);
    const close = loose("cab", 1);
    loose("skarn", 1.2);
    expect(me.within()?.get()).toBe(close);
  });

  test("not a wreck, one that is full or held, a box, or a car of a tram", () => {
    const { town, loose, could } = start();
    const car = loose("merrow", 1);
    expect(when(car, { damage: 100 }, could)).toBeNull();
    expect(when(car, { damage: 99 }, could)).not.toBeNull();
    const seat = vi.spyOn(town, "hasSeat").mockReturnValue(false);
    expect(could()).toBeNull();
    seat.mockReturnValue(true);
    expect(when(car, { vehicle: vehicleOf(TRAMCAR) }, could)).toBeNull();
    expect(when(car, { vehicle: CARGO[0] }, could)).toBeNull();
    const held = vi.spyOn(town, "isHeld").mockImplementation((c) => c === car);
    expect(could()).toBeNull();
    held.mockReturnValue(false);
    expect(could()).not.toBeNull();
  });

  test("as high as they are", () => {
    const own = start();
    const { hero, loose, could } = own;
    const car = loose("merrow", 1);
    hero.h = 5;
    for (const [h, is] of [
      [APART - 0.1, true],
      [APART + 0.1, false],
      [0.1 - APART, true],
      [-APART - 0.1, false],
    ] as const) {
      expect(when(car, { h: 5 + h }, could) !== null, `${h}`).toBe(is);
    }
    // Out of the water into a boat, also when they are below a bridge.
    own.town.remove(car);
    const boat = loose("bobber", 0.5, { h: -8 });
    hero.h = -1;
    expect(could()).toBeNull();
    hero.swims = true;
    expect(could()).toBe(boat.vehicle.label);
    boat.vehicle = vehicleOf("merrow");
    expect(could()).toBeNull();
  });

  test("beside whoever drives it, when it is slow enough", () => {
    const { me, town, loose, could } = start();
    const car = loose("merrow", 1);
    vi.spyOn(town, "driverOf").mockImplementation((c) => (c === car ? {} : null) as never);
    const goes = (v: number) => when(car, { vx: v * 0.6, vy: v * 0.8 }, could) !== null;
    expect(me.within()?.along).toBe(true);
    expect([goes(SLOW - 0.1), goes(SLOW + 0.1)]).toEqual([true, false]);
    vi.spyOn(town, "driverOf").mockReturnValue(null);
    expect([goes(SLOW + 0.1), me.within()?.along]).toEqual([true, false]);
    // Nobody climbs on a tank that drives.
    car.vehicle = vehicleOf(TANK);
    expect([goes(SLOW - 0.1), goes(SLOW + 0.1)]).toEqual([true, false]);
  });

  test("it says when the team bought it", () => {
    const { me, loose } = start();
    const car = loose("merrow", 1);
    Object.assign(car, { from: "own:0" });
    expect(me.within()?.ours).toBe(true);
  });
});

describe("a boat", () => {
  test("they jump over the water to it, and a car on the shore goes first when it is closer", () => {
    const { me, loose, could, beside } = start();
    const boat = loose("bobber", REACH + LEAPS - 0.05);
    expect(could()).toBe(labelOf("bobber"));
    Object.assign(boat, beside(boat, REACH + LEAPS + 0.05));
    expect(could()).toBeNull();
    // One metre of the jump left is as close as a car at one metre.
    Object.assign(boat, beside(boat, LEAPS + 1));
    const car = loose("merrow", 0.9);
    expect(me.within()?.get()).toBe(car);
    Object.assign(car, beside(car, 1.1));
    expect(me.within()?.get()).toBe(boat);
  });

  test("of one with a deck that they stand on they only get the wheel", () => {
    const { me, hero, town, loose, could } = start();
    const ship = loose("debtor", -5);
    const [holds, helm, carries] = [vi.fn(() => true), vi.fn(() => true), vi.fn(() => true)];
    const vessel = { car: ship, holds, atHelm: helm, carries };
    vi.spyOn(town.systems.ships, "of").mockImplementation(
      (c) => (c === ship ? vessel : null) as never,
    );
    hero.h = SHIP.deck;
    expect(me.within()).toMatchObject({ helm: true, along: false, line: false });
    expect(me.within()?.get()).toBe(ship);
    expect(could()).toBe(labelOf("debtor"));
    expect(carries).toHaveBeenLastCalledWith(SHIP.deck);
    expect(helm).toHaveBeenLastCalledWith(hero.x, hero.y);
    const driven = vi.spyOn(town, "driverOf").mockReturnValue({} as never);
    expect(could()).toBeNull();
    driven.mockReturnValue(null);
    const seat = vi.spyOn(town, "hasSeat").mockReturnValue(false);
    expect(could()).toBeNull();
    seat.mockReturnValue(true);
    helm.mockReturnValue(false);
    expect(could()).toBeNull();
    // From beside it nobody gets in a ship like that, however close.
    helm.mockReturnValue(true);
    carries.mockReturnValue(false);
    ship.h = hero.h;
    expect(could()).toBeNull();
    // Of a yacht it is the same on its deck. In the water beside it that is a boat like any other.
    ship.vehicle = vehicleOf("tax-haven");
    carries.mockReturnValue(true);
    helm.mockReturnValue(false);
    expect(could()).toBeNull();
    expect(holds).toHaveBeenLastCalledWith(hero.x, hero.y);
    holds.mockReturnValue(false);
    expect(could()).toBe(labelOf("tax-haven"));
    holds.mockReturnValue(true);
    carries.mockReturnValue(false);
    expect(could()).toBe(labelOf("tax-haven"));
  });

  test("a ferry on its timetable: when they stand at its wheel", () => {
    const { me, hero, town, loose, could } = start();
    const sails = vi.spyOn(town.systems.ships, "ferryUnder").mockReturnValue({ n: 3 } as never);
    const at = vi.spyOn(town.systems.ships, "atWheel").mockReturnValue(true);
    const taken = {} as Loose;
    const off = vi.spyOn(town, "offLine").mockReturnValue(taken);
    expect(me.within()).toMatchObject({ helm: true, along: false, line: false });
    expect(could()).toBe(labelOf("godmother"));
    expect(at).toHaveBeenLastCalledWith(3, hero.x, hero.y);
    expect(off).not.toHaveBeenCalled();
    expect(me.within()?.get()).toBe(taken);
    expect(off.mock.calls).toEqual([[3]]);
    // Also with a car right beside them.
    const car = loose("merrow", 0.1);
    expect(me.within()?.helm).toBe(true);
    town.remove(car);
    at.mockReturnValue(false);
    expect(could()).toBeNull();
    at.mockReturnValue(true);
    sails.mockReturnValue(null);
    expect(could()).toBeNull();
  });
});

describe("what is not loose yet", () => {
  test("a tractor in the field, and one of a yard", () => {
    const own = start();
    const { me, hero, town, lists, beside, could } = own;
    const got = {} as Loose;
    const tractor = { ...beside(TRACTOR, 1), dx: C, dy: S };
    lists.tractors.mockReturnValue([tractor as never]);
    const field = vi.spyOn(town, "offField").mockReturnValue(got);
    expect(could()).toBe(TRACTOR.label);
    expect(lists.tractors).toHaveBeenLastCalledWith(hero.x, hero.y);
    const plain = { along: false, line: false, ours: false };
    expect(me.within()).toMatchObject(plain);
    expect([me.within()?.get(), field.mock.calls]).toEqual([got, [[tractor]]]);
    Object.assign(tractor, beside(TRACTOR, REACH - 0.05));
    expect(could()).toBe(TRACTOR.label);
    Object.assign(tractor, beside(TRACTOR, REACH + 0.05));
    expect(could()).toBeNull();
    lists.tractors.mockReturnValue([]);
    const vehicle = vehicleOf("boxgrabber");
    const hauler = { ...beside(vehicle, 1), dx: C, dy: S, vehicle: vehicle.name, h: 0 };
    lists.haulers.mockReturnValue([hauler as never]);
    const yard = vi.spyOn(town, "outOfYard").mockReturnValue(got);
    expect(could()).toBe(vehicle.label);
    expect(me.within()).toMatchObject(plain);
    expect([me.within()?.get(), yard.mock.calls]).toEqual([got, [[hauler]]]);
    heights(own, hauler);
  });
  /** It counts when it stands as high as they do, on the street and on a bridge. */
  const heights = ({ hero, could }: Own, what: { h: number }) => {
    for (const own of [0, 5]) {
      hero.h = own;
      for (const [h, is] of [
        [APART - 0.1, true],
        [APART + 0.1, false],
        [0.1 - APART, true],
        [-APART - 0.1, false],
      ] as const) {
        expect(when(what, { h: own + h }, could) !== null, `${h} from ${own}`).toBe(is);
      }
    }
    hero.h = 0;
  };

  test("a boat on its round: over the water, but not from down in a tunnel", () => {
    const { me, hero, town, lists, beside, could } = start();
    const size = afloat.boxOfRound({ dx: 1, dy: 0, v: 0, boat: "tug" } as never);
    const round = { ...beside(size, REACH + LEAPS - 0.05), dx: C, dy: S, v: 0, boat: "tug" };
    lists.floaters.mockReturnValue([round as never]);
    const got = {} as Loose;
    const off = vi.spyOn(town, "offRound").mockReturnValue(got);
    expect(could()).toBe(labelOf(ON_ROUND.tug ?? ""));
    expect(me.within()).toMatchObject({ along: false, line: false });
    expect([me.within()?.get(), off.mock.calls]).toEqual([got, [[round]]]);
    Object.assign(round, beside(size, REACH + LEAPS + 0.05));
    expect(could()).toBeNull();
    const plain = afloat.boxOfRound({ dx: 1, dy: 0, v: 0, boat: null } as never);
    Object.assign(round, beside(plain, 1), { boat: null });
    expect(could()).toBe(labelOf("splashback"));
    expect(when(hero, { h: 0.1 - APART }, could)).not.toBeNull();
    expect(when(hero, { h: -APART - 0.1 }, could)).toBeNull();
    expect(when(hero, { h: -APART - 0.1, swims: true }, could)).not.toBeNull();
  });

  test("a parked car, or a boat at its pier", () => {
    const own = start();
    const { me, town, beside, could } = own;
    const vehicle = vi.spyOn(town.stands, "vehicleAt").mockReturnValue(vehicleOf("merrow"));
    const size = vehicleOf("merrow");
    const kerb = { ...beside(size, REACH - 0.05), dx: C, dy: S, what: "car", h: 0, key: "it" };
    me.near.kerbs = [kerb as Kerb];
    const got = {} as Loose;
    const unpark = vi.spyOn(town, "unpark").mockReturnValue(got);
    expect(could()).toBe(size.label);
    expect(me.within()).toMatchObject({ along: false, line: false });
    expect([me.within()?.get(), unpark.mock.calls]).toEqual([got, [[kerb]]]);
    expect(when(kerb, { what: "tree" }, could)).toBeNull();
    heights(own, kerb);
    Object.assign(kerb, beside(size, REACH + 0.05));
    expect(could()).toBeNull();
    const boat = vehicleOf("bobber");
    vehicle.mockReturnValue(boat);
    Object.assign(kerb, beside(boat, REACH + LEAPS - 0.05));
    expect(could()).toBe(boat.label);
    Object.assign(kerb, beside(boat, REACH + LEAPS + 0.05));
    expect(could()).toBeNull();
  });

  /**
   * Over the water they reach every boat within the length of their leap as easily. So of those it is not the closest that counts, but which
   * of them is asked first. That is how it is today, and the order of these lists is a part of the rules.
   */
  test("of more boats within one leap the loose one goes first, then one on its round, and then one at its pier", () => {
    const { me, town, lists, loose, beside } = start();
    const [far, near] = [LEAPS - 0.1, 0.2];
    const [first, second] = [loose("bobber", far), loose("bobber", near)];
    const [off, pier] = [{} as Loose, {} as Loose];
    vi.spyOn(town, "offRound").mockReturnValue(off);
    vi.spyOn(town, "unpark").mockReturnValue(pier);
    vi.spyOn(town.stands, "vehicleAt").mockReturnValue(vehicleOf("bobber"));
    const size = afloat.boxOfRound({ dx: 1, dy: 0, v: 0, boat: "tug" } as never);
    const round = { ...beside(size, far), dx: C, dy: S, v: 0, boat: "tug" };
    lists.floaters.mockReturnValue([round as never]);
    const kerb = { ...beside(vehicleOf("bobber"), near), dx: C, dy: S, what: "car", h: 0 };
    me.near.kerbs = [{ ...kerb, key: "it" } as Kerb];
    const gets = () =>
      wordFor(me.within()?.get(), { first, second, "on its round": off, "at its pier": pier });
    expect(gets()).toBe("first");
    town.remove(first);
    expect(gets()).toBe("second");
    town.remove(second);
    expect(gets()).toBe("on its round");
    // Only from further than that leap the closest one counts.
    Object.assign(round, beside(size, LEAPS + 0.1));
    expect(gets()).toBe("at its pier");
    lists.floaters.mockReturnValue([]);
    expect(gets()).toBe("at its pier");
  });
  /** What a boat is called in a test, so one that is red does not print all of it. */
  const wordFor = (one: unknown, names: Readonly<Record<string, Loose>>) =>
    Object.keys(names).find((name) => names[name] === one) ?? "none of them";

  test("the wheel of a ferry that they stand at goes before every boat within a leap, and that of a loose ship before both", () => {
    const { me, hero, town, loose } = start();
    const [boat, ferry] = [loose("bobber", 0.2), {} as Loose];
    vi.spyOn(town.systems.ships, "ferryUnder").mockReturnValue({ n: 3 } as never);
    vi.spyOn(town.systems.ships, "atWheel").mockReturnValue(true);
    vi.spyOn(town, "offLine").mockReturnValue(ferry);
    expect(wordFor(me.within()?.get(), { boat, ferry })).toBe("ferry");
    const ship = loose("debtor", -5);
    const vessel = { car: ship, holds: () => true, atHelm: () => true, carries: () => true };
    vi.spyOn(town.systems.ships, "of").mockImplementation(
      (c) => (c === ship ? vessel : null) as never,
    );
    // The boat is loose for longer, and right beside them: that makes no difference.
    expect([town.loose.indexOf(boat), town.loose.indexOf(ship)]).toEqual([0, 1]);
    expect(wordFor(me.within()?.get(), { boat, ferry, ship })).toBe("ship");
    // It only looks: they are in none of them yet.
    expect(hero.car === null).toBe(true);
  });

  test("a car in the traffic that hardly moves, and a bus", () => {
    const own = start();
    const { me, town, flow, beside, could } = own;
    const vehicle = vehicleOf("merrow");
    const b = new Body(1, "car", vehicle.long, vehicle.wide, 0.5);
    Object.assign(b, { ...beside(vehicle, 1), h: 0, v: 0, vehicle });
    // It lies where a test says, and not on a street.
    b.locate = (s, out) => Object.assign(out, { x: b.x + C * (s - b.s), y: b.y + S * (s - b.s) });
    flow.bodies = [b];
    const got = {} as Loose;
    const off = vi.spyOn(town, "outOfTraffic").mockReturnValue(got);
    expect(could()).toBe(vehicle.label);
    expect(me.within()).toMatchObject({ along: false, line: false });
    expect([me.within()?.get(), off.mock.calls]).toEqual([got, [[b]]]);
    expect(when(b, { service: {} }, () => me.within()?.line)).toBe(true);
    expect(when(b, { vehicle: undefined }, could)).toBeNull();
    expect(when(b, { v: SLOW - 0.1 }, could)).not.toBeNull();
    expect(when(b, { v: SLOW + 0.1 }, could)).toBeNull();
    heights(own, b);
    // Something very long, and they stand at its tail: further than thirty metres along both axes together it does not look.
    const long = (l: number) => {
      const at = beside({ long: l, wide: b.wide }, 1, 0.49);
      return when(b, { ...at, long: l }, could) !== null;
    };
    expect([long(40), long(50)]).toEqual([true, false]);
    // With a trailer it is two boxes, and beside each of them they can get in.
    const ends = [0.4, -0.4].map((along) => {
      const at = beside({ long: 20, wide: b.wide }, 1, along);
      return when(b, { ...at, long: 20, trailer: "box" }, could);
    });
    expect(ends).toEqual([vehicle.label, vehicle.label]);
  });
});

describe("when they cannot get in anything", () => {
  test("in a car, on the ground, in the air, in a crane, or with an officer", () => {
    const { me, hero, loose, could } = start();
    const car = loose("merrow", 1);
    expect(could()).not.toBeNull();
    const never = [
      [hero, { car }],
      [hero, { rides: car }],
      [hero, { down: 0.1 }],
      [hero, { z: 0.1 }],
      [me.machines, { run: {} }],
      [me.law, { cuffs: true }],
      [me, { arrested: true }],
    ] as const;
    for (const [of, so] of never) expect(when(of, so, could), Object.keys(so)[0]).toBeNull();
  });

  test("in a shop only what somebody drove in there", () => {
    const { me, hero, loose, could, lists, beside } = start();
    const car = loose("merrow", 1.5);
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    Object.assign(me, { inside: { open: false } });
    expect(could()).toBeNull();
    Object.assign(me, { inside: { open: true } });
    expect(me.within()?.get()).toBe(car);
    // And nothing that stands on the street outside, however close.
    lists.tractors.mockReturnValue([{ ...beside(TRACTOR, 0.5), dx: C, dy: S } as never]);
    expect(me.within()?.get()).toBe(car);
    // Also when there is nothing in there that they can get into.
    expect(when(car, { damage: 100 }, could)).toBeNull();
    expect(when(hero, { down: 0.1 }, could)).toBeNull();
    Object.assign(me, { inside: null });
    expect(could()).toBeNull();
    away.mockReturnValue(false);
    expect(could()).toBe(TRACTOR.label);
  });
});

describe("a crane", () => {
  test("they climb in one that is close, and stand still", () => {
    const { me, hero, seat } = start();
    const crane = { machine: { dx: 0.6, dy: 0.8 }, label: "Crane" };
    const near = vi.spyOn(me.machines, "near").mockReturnValue(crane as never);
    const goes = vi.spyOn(me.machines, "start").mockImplementation(nothing);
    const could = () => me.crane();
    expect(could()).toBe(crane);
    expect(near).toHaveBeenLastCalledWith(hero.x, hero.y);
    hero.v = 3;
    expect(me.workCrane()).toBe(true);
    expect(goes.mock.calls).toEqual([[crane.machine]]);
    expect(hero).toMatchObject({ v: 0, dx: 0.6, dy: 0.8 });
    const car = seat();
    hero.car = null;
    const never = [
      [hero, { car }],
      [hero, { rides: car }],
      [hero, { down: 0.1 }],
      [hero, { z: 0.1 }],
      [me.machines, { run: {} }],
      [me.law, { cuffs: true }],
    ] as const;
    for (const [of, so] of never) expect(when(of, so, could), Object.keys(so)[0]).toBeNull();
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(could()).toBeNull();
    away.mockRestore();
    near.mockReturnValue(null);
    expect([me.workCrane(), goes.mock.calls.length]).toEqual([false, 1]);
  });

  test("and out of it with the same key", () => {
    const { me, hero, seat } = start();
    const stop = vi.spyOn(me.machines, "stop").mockImplementation(nothing);
    const out = vi.spyOn(me, "getOut").mockReturnValue(true);
    expect([me.leave(), out.mock.calls.length]).toEqual([false, 0]);
    seat();
    expect([me.leave(), out.mock.calls.length, stop.mock.calls.length]).toEqual([true, 1, 0]);
    out.mockReturnValue(false);
    expect(me.leave()).toBe(false);
    Object.assign(me.machines, { run: {} });
    hero.car = null;
    expect([me.leave(), stop.mock.calls.length]).toEqual([true, 1]);
    me.law.cuffs = true;
    expect([me.leave(), stop.mock.calls.length]).toEqual([false, 1]);
  });
});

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
