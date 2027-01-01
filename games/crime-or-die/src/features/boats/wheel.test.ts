/**
 * At the wheel of a boat: what whoever sails it does to it, and what that does to them. The town only writes down here what it is asked. In
 * which order, and for two players: `helm.test.ts`. How a boat sails: `rules.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { painOf } from "../../people/health";
import { PLAIN, testSpot } from "../../play/testspot";
import { asked, sameStreet } from "../../play/teststreet";
import { BOOST } from "../../play/tuning";
import { HELM, SHIP } from "../../play/vessel";
import type { Wish } from "../../play/world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = { ...HANDS_OFF, run: false };
/** Which way they drive: no sine or cosine of it is 0 or 1. */
const DIR = 2.2;
const NOSE = { dx: Math.cos(DIR), dy: Math.sin(DIR) };
const nothing = () => {};

const street = sameStreet(city, HERE);
const start = () => {
  const own = street();
  const { me } = own;
  const hurt = vi.spyOn(me, "hurt").mockImplementation(nothing);
  const holdOn = vi.spyOn(me, "holdOn").mockImplementation(nothing);
  /** Only what they do themselves: the town stands still. */
  const move = (wish: Partial<Wish> = {}) => me.move({ ...HANDS, ...wish });
  return { ...own, hurt, holdOn, move };
};

describe("at the wheel of a boat", () => {
  const sails = (name = "bobber") => {
    const own = start();
    const { me, town, seat, hero } = own;
    const car = seat(name, DIR);
    Object.assign(car, { vx: 3, vy: -2, h: -1.1, idle: 7 });
    Object.assign(hero, { dx: 1, dy: 0, h: 2 });
    const sail = vi.spyOn(town.systems.boats, "sails").mockImplementation(nothing);
    const burns = vi.spyOn(me.bottles, "burns").mockReturnValue(null);
    const drifts = vi.spyOn(town.systems.boats, "drifts").mockImplementation(nothing);
    const moors = vi.spyOn(town, "moors").mockImplementation(nothing);
    const race = vi.spyOn(me, "race", "get").mockReturnValue(null);
    return { ...own, car, sail, burns, drifts, moors, race };
  };

  test("it goes where they want, and they sit where it is", () => {
    const { hero, car, sail, burns, move, holdOn, hurt } = sails();
    const wish = { ...HANDS, gas: 0.7, turn: -0.3 };
    sail.mockImplementation((c) => {
      Object.assign(c, { x: HERE.x + 2, y: HERE.y + 1, vx: 1, vy: 1 });
    });
    move(wish);
    expect(sail.mock.calls).toEqual([[car, wish, null]]);
    expect(hero).toMatchObject({ x: HERE.x + 2, y: HERE.y + 1, h: 0 });
    expect([hero.dx, hero.dy]).toEqual([expect.closeTo(NOSE.dx, 9), expect.closeTo(NOSE.dy, 9)]);
    expect(car.idle).toBe(0);
    // As fast as it went before it hit something.
    expect(holdOn.mock.calls).toEqual([[car, 3, -2]]);
    expect(hurt.mock.calls).toEqual([[painOf("crash", 0), "crash"]]);
    burns.mockReturnValue(BOOST);
    move(wish);
    expect(sail).toHaveBeenLastCalledWith(car, wish, BOOST);
    expect(burns).toHaveBeenLastCalledWith(car, wish);
  });

  test("it hurts as hard as what it ran into in this step, and only who is still in it", () => {
    const { me, hero, sail, move, holdOn, hurt } = sails();
    me.hardest = 30;
    sail.mockImplementation(() => me.bumped(12));
    move();
    expect(hurt.mock.calls).toEqual([[painOf("crash", 12), "crash"]]);
    expect(painOf("crash", 12)).toBeGreaterThan(0);
    holdOn.mockImplementation(() => {
      hero.car = null;
    });
    move();
    expect(hurt).toHaveBeenCalledTimes(1);
  });

  test("a wreck does nothing any more", () => {
    const { car, sail, move } = sails();
    for (const [damage, gas] of [
      [100, 0],
      [99, 1],
    ] as const) {
      car.damage = damage;
      move({ gas: 1 });
      expect(sail.mock.lastCall?.[1].gas).toBe(gas);
      // The town knows by this whether somebody steers.
      expect(sail.mock.lastCall?.[1] === HANDS_OFF).toBe(damage === 100);
    }
  });

  test("before the start of a race it stays where it is", () => {
    const { car, sail, burns, race, move } = sails();
    race.mockReturnValue({ mine: true, phase: "counts", time: 2 } as never);
    burns.mockReturnValue(BOOST);
    move({ gas: 1, turn: 1 });
    expect(sail.mock.calls).toEqual([[car, { ...HANDS_OFF, hand: true }, null]]);
    expect(burns).not.toHaveBeenCalled();
  });

  test("tied up it lies there, until they want to sail", () => {
    const own = sails();
    const { me, hero, car, sail, drifts, moors, move, holdOn } = own;
    const moor = { x: car.x, y: car.y, rope: 2 };
    const goes = (wish: Partial<Wish>) => {
      for (const f of [sail, drifts, moors, holdOn]) f.mockClear();
      Object.assign(car, { moor, idle: 7 });
      Object.assign(hero, { x: car.x + 1, y: car.y - 1, dx: 1, dy: 0, h: 2 });
      me.mooring.berth = { x: 1, y: 2 } as never;
      move(wish);
      return sail.mock.calls.length > 0;
    };
    // Turning the wheel alone is not sailing.
    const lies = [{}, { push: 0.24 }, { gas: 0.09 }, { brake: 0.09 }, { turn: 1 }, { turn: -1 }];
    for (const wish of lies) {
      expect(goes(wish), JSON.stringify(wish)).toBe(false);
      expect(drifts.mock.calls).toEqual([[car]]);
      expect([moors.mock.calls.length, holdOn.mock.calls.length, car.idle]).toEqual([0, 0, 0]);
      expect(me.mooring.berth).not.toBeNull();
      expect(hero).toMatchObject({ x: car.x, y: car.y, h: 0 });
      expect([hero.dx, hero.dy]).toEqual([expect.closeTo(NOSE.dx, 9), expect.closeTo(NOSE.dy, 9)]);
    }
    for (const wish of [{ push: 0.26 }, { gas: 0.11 }, { brake: 0.11 }]) {
      expect(goes(wish), JSON.stringify(wish)).toBe(true);
      expect(asked(moors, { me })).toEqual([["me", car, null]]);
      expect(me.mooring.berth).toBeNull();
      expect(drifts).not.toHaveBeenCalled();
    }
  });

  test("of a ship they stand on its bridge, and nothing throws them off that", () => {
    const { town, hero, car, move, holdOn, hurt } = sails("debtor");
    const toMap = vi.fn(() => [HERE.x + 5, HERE.y - 6]);
    const of = vi.spyOn(town.systems.ships, "of").mockReturnValue({ toMap } as never);
    move();
    expect(hero).toMatchObject({ x: HERE.x + 5, y: HERE.y - 6, h: SHIP.deck });
    expect([hero.dx, hero.dy]).toEqual([expect.closeTo(NOSE.dx, 9), expect.closeTo(NOSE.dy, 9)]);
    expect(toMap).toHaveBeenLastCalledWith(HELM.a, HELM.b);
    expect([holdOn.mock.calls.length, hurt.mock.calls.length]).toEqual([0, 0]);
    // One that breaks carries nobody any more.
    of.mockReturnValue(null);
    move();
    expect(hero).toMatchObject({ x: car.x, y: car.y, h: 0 });
    expect(holdOn).toHaveBeenCalledTimes(1);
  });

  test("of a yacht with a deck they sit in it as in any other boat", () => {
    const { town, hero, car, move, holdOn } = sails("tax-haven");
    vi.spyOn(town.systems.ships, "of").mockReturnValue({ toMap: () => [0, 0] } as never);
    move();
    expect(hero).toMatchObject({ x: car.x, y: car.y, h: 0 });
    expect(holdOn).toHaveBeenCalledTimes(1);
  });
});
