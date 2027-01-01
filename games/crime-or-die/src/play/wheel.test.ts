/**
 * At the wheel: what somebody who drives or sails does to what they sit in, and what that does to them. The town only writes down here what
 * it is asked. How a car drives: `drive/car.test.ts`. How a boat sails: `afloat.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { drive, HANDS_OFF, STEP } from "../drive/car";
import { giveHeft } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { painOf } from "../people/health";
import { TANK } from "./army";
import { APART } from "./height";
import type { Loose } from "./loose";
import { HIT } from "./shove";
import { PLAIN, testSpot } from "./testspot";
import { asked, sameStreet } from "./teststreet";
import { BOOST, gripOf, PLAIN as STOCK } from "./tuning";
import { HELM, SHIP } from "./vessel";
import type { Wish } from "./world";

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

describe("at the wheel of a car", () => {
  const drives = (name = "merrow") => {
    const own = start();
    const { me, town, seat, hero } = own;
    const car = seat(name, DIR);
    Object.assign(car, { vx: 9 * NOSE.dx + 1, vy: 9 * NOSE.dy, h: 2, idle: 7 });
    Object.assign(hero, { dx: 1, dy: 0 });
    const done: string[] = [];
    const notes = (what: string) => () => {
      done.push(what);
    };
    const heave = vi.spyOn(town, "heave").mockImplementation((_, go) => {
      done.push("heave");
      go();
    });
    const land = vi.spyOn(town, "land").mockImplementation(notes("land"));
    const crash = vi.spyOn(town, "crash").mockImplementation(notes("crash"));
    vi.spyOn(town, "couple").mockImplementation(notes("couple"));
    vi.spyOn(me.payouts, "leaps").mockImplementation(notes("leaps"));
    own.holdOn.mockImplementation(notes("holdOn"));
    own.hurt.mockImplementation(notes("hurt"));
    const burns = vi.spyOn(me.bottles, "burns").mockReturnValue(null);
    const fades = vi.spyOn(me.bottles, "fades").mockImplementation(nothing);
    const flies = vi.spyOn(town.floors, "flies").mockReturnValue(false);
    const ground = vi.spyOn(town.ground, "at");
    ground.mockReturnValue({ grip: 0.8, drag: 1.5, water: false } as never);
    const street = vi.spyOn(town.ground, "street").mockReturnValue(DIR + 0.1);
    const tune = vi.spyOn(town, "tuneOf").mockReturnValue(STOCK);
    town.grip = 0.7;
    /** The same car, that somebody else drives. */
    const twin = () => ({ ...car }) as Loose;
    return {
      ...{ ...own, car, done, heave, land, crash, burns, fades, flies, ground, street, tune, twin },
    };
  };
  const poseOf = ({ x, y, dir, vx, vy, spin }: Loose) => ({ x, y, dir, vx, vy, spin });
  const WISH = { gas: 0.9, turn: 0.4 };

  // The bike has no weight of its own, so it does not go through `heave`.
  test.each(["merrow", "gravelgrin"])("a %s drives as they want over what lies there", (name) => {
    const own = drives(name);
    const { me, hero, car, tune, twin, move, street } = own;
    const tyres = { nitro: 0, tyres: 2 };
    tune.mockReturnValue(tyres);
    const other = twin();
    const help = { corners: true, street: DIR + 0.1 };
    drive(other, { ...HANDS, ...WISH }, 0.8 * 0.7 * gripOf(tyres), 1.5, help, null);
    move(WISH);
    expect(poseOf(car)).toEqual(poseOf(other));
    expect(me.help.street).toBe(DIR + 0.1);
    expect(street).toHaveBeenLastCalledWith(car);
    expect(hero).toMatchObject({ x: car.x, y: car.y, h: 2 });
    expect([hero.dx, hero.dy]).toEqual([Math.cos(car.dir), Math.sin(car.dir)]);
    expect(car.idle).toBe(0);
  });

  test("off the road something rough is slowed down less", () => {
    for (const [name, less] of [
      ["merrow", 1],
      ["oxbow", 0.4],
      ["clodhopper", 0.4],
    ] as const) {
      const { car, twin, move } = drives(name);
      const other = twin();
      const help = { corners: true, street: DIR + 0.1 };
      drive(other, { ...HANDS, ...WISH }, 0.8 * 0.7 * gripOf(STOCK), 1.5 * less, help, null);
      move(WISH);
      expect(poseOf(car), name).toEqual(poseOf(other));
    }
  });

  test("a wreck only rolls on", () => {
    for (const damage of [99, 100]) {
      const { car, twin, move } = drives();
      car.damage = damage;
      const other = twin();
      const help = { corners: true, street: DIR + 0.1 };
      const wish = damage === 100 ? HANDS_OFF : { ...HANDS, ...WISH };
      drive(other, wish, 0.8 * 0.7 * gripOf(STOCK), 1.5, help, null);
      move(WISH);
      expect(poseOf(car), `${damage}`).toEqual(poseOf(other));
    }
  });

  test("the ground is asked as low as the car is", () => {
    for (const [h, below] of [
      [APART + 0.1, false],
      [0.1 - APART, false],
      [-APART - 0.1, true],
    ] as const) {
      const { car, ground, move } = drives();
      car.h = h;
      const { x, y } = car;
      ground.mockClear();
      move();
      expect(ground.mock.calls).toContainEqual([x, y, below, h]);
    }
  });

  test("with nitro it goes faster, and what is left of that wears off after it", () => {
    const own = drives();
    const { me, car, burns, fades, tune, twin, move } = own;
    burns.mockReturnValue(BOOST);
    tune.mockReturnValue({ nitro: 1, tyres: 0 });
    const other = twin();
    const help = { corners: true, street: DIR + 0.1 };
    drive(other, { ...HANDS, ...WISH }, 0.8 * 0.7 * gripOf(STOCK), 1.5, help, BOOST);
    move(WISH);
    expect(poseOf(car)).toEqual(poseOf(other));
    expect(burns).toHaveBeenLastCalledWith(car, { ...HANDS, ...WISH });
    expect(fades).not.toHaveBeenCalled();
    burns.mockReturnValue(null);
    move(WISH);
    expect(fades.mock.calls).toEqual([[car]]);
    // Without any there is nothing to wear off, unless it was the cheat.
    tune.mockReturnValue(STOCK);
    move(WISH);
    expect(fades).toHaveBeenCalledTimes(1);
    me.wild = true;
    move(WISH);
    expect(fades).toHaveBeenCalledTimes(2);
  });

  test("everything after that has its order", () => {
    const { car, done, move, crash, land, holdOn, flies } = drives("gravelgrin");
    const from = { x: car.x, y: car.y };
    let before: number[] = [];
    crash.mockImplementation((c) => {
      done.push("crash");
      before = [c.vx, c.vy];
      Object.assign(c, { vx: 0, vy: 0 });
    });
    move(WISH);
    const last = ["crash", "leaps", "couple", "holdOn", "hurt"];
    // What cannot roll over lands by itself.
    expect(done).toEqual(["land", ...last]);
    expect(land.mock.calls).toEqual([[car, from.x, from.y]]);
    // As fast as it was before it hit something.
    expect(holdOn.mock.calls).toEqual([[car, ...before]]);
    expect(flies).toHaveBeenLastCalledWith(car);
    const heavy = drives();
    heavy.move(WISH);
    expect(heavy.done).toEqual(["heave", ...last]);
    expect(heavy.heave.mock.calls[0]?.[0]).toBe(heavy.car);
  });

  test("in the air no wheel does a thing", () => {
    const { car, done, flies, move } = drives("gravelgrin");
    flies.mockReturnValue(true);
    Object.assign(car, { vx: 6, vy: -5, spin: 0.7 });
    const { x, y } = car;
    move(WISH);
    const [fx, fy, dir] = [x + 6 * STEP, y - 5 * STEP, DIR + 0.7 * STEP];
    const goes = { vx: 6, vy: -5, spin: 0.7 };
    expect(poseOf(car)).toEqual({ x: fx, y: fy, dir, ...goes });
    expect(done).toContain("land");
  });

  test("on its roof they roll it back to the side that they steer to", () => {
    const { move, heave } = drives();
    const rolls = (wish: Partial<Wish>) => {
      move(wish);
      return heave.mock.lastCall?.[2];
    };
    const off = (by: number) => rolls({ push: 1, toward: DIR + by });
    expect([off(0.5), off(-0.5), off(2.5), off(-2.5)]).toEqual([1, -1, 1, -1]);
    expect([rolls({ turn: 0.4 }), rolls({ turn: -0.4 }), rolls({})]).toEqual([1, -1, 0]);
    // A thumb goes before the keys.
    expect(rolls({ push: 0.2, toward: DIR + 0.5, turn: -1 })).toBe(1);
  });

  test("right ahead of it is to the right too", () => {
    const { car, move, heave, burns } = drives();
    // It drives after this, so then it does not look exactly there any more.
    burns.mockReturnValue(null);
    move({ push: 1, toward: car.dir });
    expect(heave.mock.lastCall?.[2]).toBe(1);
  });

  test("it begins to burn when it lies there for too long", () => {
    const lying = (lies: number, damage: number) => {
      const { car, move } = drives();
      car.heft = Object.assign(giveHeft(car), { lies });
      car.damage = damage;
      move();
      return car.damage;
    };
    expect([lying(5.9, 20), lying(6.1, 20), lying(6.1, 90)]).toEqual([20, 85, 90]);
  });

  test("it hurts as hard as what it ran into in this step, and only who is still in it", () => {
    const { me, hero, crash, holdOn, hurt, move } = drives();
    me.hardest = 30;
    crash.mockImplementation(() => me.bumped(12));
    move();
    expect(hurt.mock.calls).toEqual([[painOf("crash", 12), "crash"]]);
    holdOn.mockImplementation(() => {
      hero.car = null;
    });
    move();
    expect(hurt).toHaveBeenCalledTimes(1);
  });

  test("in the water it only floats, also when it lies there already", () => {
    for (const lies of [true, false]) {
      const { town, hero, car, done, move } = drives();
      const takes = vi.spyOn(town.depths, "takes").mockReturnValue(!lies);
      if (lies) car.sunk = 0.2;
      const was = car.x;
      const floats = vi.spyOn(town.depths, "floats").mockImplementation((c) => {
        c.x += 1;
      });
      // It lets go of its trailer once it is slow enough, so after the water did its work.
      const parts = vi.spyOn(town.depths, "parts").mockImplementation((c) => {
        expect(c.x).toBe(was + 1);
      });
      Object.assign(car, { heft: null });
      move({ gas: 1 });
      expect([takes.mock.calls.length, floats.mock.calls, parts.mock.calls]).toEqual([
        ...[1, [[car]], [[car]]],
      ]);
      expect(car.idle).toBe(0);
      expect(hero).toMatchObject({ x: was + 1, y: car.y, h: 0 });
      expect([hero.dx, hero.dy]).toEqual([expect.closeTo(NOSE.dx, 9), expect.closeTo(NOSE.dy, 9)]);
      expect(done).toEqual([]);
    }
  });
});

describe("driving through a shop", () => {
  /** With one person right before the car, that goes so fast. */
  const mows = (v: number, person: { down?: number; far?: number } = {}) => {
    const own = start();
    const { me, town, seat, hero } = own;
    const car = seat("merrow", DIR);
    vi.spyOn(town, "heave").mockImplementation(nothing);
    // A trailer that hooks on takes speed off it, and that comes after this.
    vi.spyOn(town, "couple").mockImplementation((c) => {
      Object.assign(c, { vx: 0, vy: 0 });
    });
    vi.spyOn(town, "crash").mockImplementation((c) => {
      Object.assign(c, { vx: v * 0.6, vy: v * -0.8 });
    });
    const far = car.long / 2 + (person.far ?? 0);
    const at = { a: car.x + NOSE.dx * far, b: car.y + NOSE.dy * far, down: person.down ?? 0 };
    const other = { a: car.x + 60, b: car.y, down: 0 };
    const hole = { people: [other, at], toMap: (a: number, b: number) => [a, b] };
    const inThere = vi.spyOn(me, "hole", "get").mockReturnValue(hole as never);
    const brawl = vi.spyOn(town, "brawl").mockImplementation(nothing);
    const because = vi.spyOn(town.systems.ragdolls, "because").mockImplementation(nothing);
    return { ...own, me, hero, car, hole, at, inThere, brawl, because };
  };
  /** How many of them it hits. */
  const hits = (...what: Parameters<typeof mows>) => {
    const { move, brawl } = mows(...what);
    move();
    return brawl.mock.calls.length;
  };

  test("whoever stands before it flies, and the wheel shakes", () => {
    const { me, move, hole, at, brawl, because } = mows(20);
    move();
    const shove = { vx: expect.closeTo(0.6 * 14, 9), vy: expect.closeTo(-0.8 * 14, 9) };
    const blow = { ...shove, hurts: true, burns: false };
    expect(asked(brawl, { me })).toEqual([[hole, 1, 100, blow, "me"]]);
    expect(because.mock.calls).toEqual([[at, "car"]]);
    // Why they fall is known before they do.
    const [why, falls] = [because, brawl].map((spy) => spy.mock.invocationCallOrder[0] ?? 0);
    expect(why).toBeLessThan(falls as number);
    expect(me.shake).toBe(0.25);
    me.shake = 9;
    move();
    expect(me.shake).toBeGreaterThan(1);
  });

  test("everybody who stands there, and each of them by themselves", () => {
    const { me, move, hole, at, brawl, because } = mows(20);
    const next = { ...at };
    hole.people.push(next);
    move();
    const [first, second] = asked(brawl, { me });
    expect(brawl.mock.calls.map(([, n]) => n)).toEqual([1, 2]);
    expect(second).toEqual([hole, 2, 100, first?.[3], "me"]);
    expect(because.mock.calls.map(([p]) => p === at)).toEqual([true, false]);
    expect(because.mock.calls[1]?.[0] === (next as never)).toBe(true);
  });

  test("slowly it only shoves them, and slower than that it does nothing", () => {
    for (const [v, hurts] of [
      [4.9, false],
      [5.1, true],
      [10, true],
    ] as const) {
      const { move, brawl } = mows(v);
      move();
      const blow = { vx: expect.closeTo(v * 0.6, 9), vy: expect.closeTo(v * -0.8, 9), hurts };
      expect(brawl.mock.calls[0]?.[3], `${v}`).toEqual({ ...blow, burns: false });
    }
    expect([hits(HIT - 0.05), hits(HIT + 0.05)]).toEqual([0, 1]);
  });

  test("not who lies there or stands further away, and on the street there is nobody", () => {
    const all = [hits(20, { far: 0.35 }), hits(20, { far: 0.45 }), hits(20, { down: 0.1 })];
    expect(all).toEqual([1, 0, 0]);
    const street = mows(20);
    street.inThere.mockReturnValue(null);
    street.move();
    expect(street.brawl).not.toHaveBeenCalled();
  });
});

describe("holding on to what they drive", () => {
  /** It went so fast, and now it does no more. `dice`: from 0 to 1, how lucky they are. */
  const holds = (name: string, dice = 0.5) => {
    const own = street();
    const { me, hero, town, seat } = own;
    const car = seat(name, DIR);
    Object.assign(car, { vx: 0, vy: 0, dice: (Math.asin(dice) - town.now * 77.7) / 40 });
    const flash = vi.spyOn(town, "flash").mockImplementation(nothing);
    /** Whether they flew out of it, when it hit something that hard. */
    const flew = (hardest: number, v = 20, way = DIR) => {
      hero.car = car;
      me.hardest = hardest;
      me.holdOn(car, Math.cos(way) * v, Math.sin(way) * v);
      return hero.car === null;
    };
    return { ...own, car, flash, flew };
  };

  test("how hard it takes depends on what it is, and on luck", () => {
    for (const dice of [0.2, 0.9]) {
      const part = dice * 0.9;
      for (const [name, limit] of [
        ["merrow", 12 + 16 * part],
        ["gravelgrin", 9 + 14 * part],
        ["jet-lag", 9 + 14 * part],
      ] as const) {
        const { flew } = holds(name, dice);
        expect([flew(limit - 0.1), flew(limit + 0.1)], `${name} ${dice}`).toEqual([false, true]);
      }
    }
  });

  test("a bike slips away under them when it goes sideways too fast", () => {
    for (const side of [Math.PI / 2, -Math.PI / 2]) {
      const bike = holds("gravelgrin");
      expect([bike.flew(0, 11.9, DIR + side), bike.flew(0, 12.1, DIR + side)]).toEqual([
        ...[false, true],
      ]);
    }
    expect(holds("gravelgrin").flew(0, 40)).toBe(false);
    expect(holds("jet-lag").flew(0, 30, DIR + Math.PI / 2)).toBe(false);
    expect(holds("merrow").flew(0, 30, DIR + Math.PI / 2)).toBe(false);
  });

  test("never out of a tank, out of what hardly moved, or out of another car", () => {
    expect(holds(TANK).flew(99)).toBe(false);
    const { me, hero, car, town, flew } = holds("merrow");
    expect([flew(99, 2.9), flew(99, 3.1)]).toEqual([false, true]);
    const other = town.free(vehicleOf("merrow"), [9, 9, 9], 0.4, HERE.x + 9, HERE.y, 0);
    hero.car = other;
    me.hardest = 99;
    me.holdOn(car, 20, 0);
    expect(hero.car).toBe(other);
  });

  test("a belt keeps them in it, and that they feel", () => {
    const { me, flew } = holds("merrow");
    vi.spyOn(me, "belted", "get").mockReturnValue(true);
    expect(flew(99)).toBe(false);
    expect(me.shake).toBe(0.4);
    me.shake = 0.9;
    flew(99);
    expect(me.shake).toBe(0.9);
    // Not when nothing would have thrown them out.
    me.shake = 0;
    flew(1);
    flew(99, 2.9);
    expect(me.shake).toBe(0);
  });

  test("they fly on the way that it went, high after a blow and low when they slip", () => {
    const { me, hero, car, flash, flew } = holds("merrow");
    Object.assign(hero, { v: 3, x: 0, y: 0 });
    expect(flew(99, 20)).toBe(true);
    const way = { dx: expect.closeTo(NOSE.dx, 9), dy: expect.closeTo(NOSE.dy, 9) };
    const at = (v: number) => ({
      vx: expect.closeTo(NOSE.dx * v, 9),
      vy: expect.closeTo(NOSE.dy * v, 9),
    });
    const lies = { v: 0, x: car.x, y: car.y, down: 1.4, flails: true };
    expect(hero).toMatchObject({ ...lies, ...way, ...at(15), z: 1.6 });
    expect(hero.vz).toBeCloseTo(1.5 + 20 * 0.14, 9);
    expect(me.shake).toBe(0.3);
    expect(me.thrown?.how).toBe("crash");
    expect(flash.mock.calls).toEqual([["shout", car.x, car.y]]);
    // Nobody flies faster than that, nor higher.
    me.shake = 0.9;
    flew(99, 40);
    expect(hero).toMatchObject({ ...at(18), vz: 5 });
    expect(me.shake).toBe(0.9);
    // A bike that slips away without hitting anything goes on by itself.
    const bike = holds("gravelgrin");
    const side = DIR + Math.PI / 2;
    const slips = (less: number) => {
      const [c, s] = [Math.cos(side), Math.sin(side)];
      Object.assign(bike.car, { vx: c * (14 - less), vy: s * (14 - less) });
      expect(bike.flew(0, 14, side)).toBe(true);
      return [bike.hero.z, bike.hero.vz];
    };
    expect(slips(2.1)).toEqual([0.4, 0.5]);
    expect(slips(2.3)).toEqual([1.6, expect.closeTo(1.5 + 14 * 0.14, 9)]);
    // And a small blow makes no difference to that.
    Object.assign(bike.car, { vx: Math.cos(side) * 14, vy: Math.sin(side) * 14 });
    expect([bike.flew(2.1, 14, side), bike.hero.z]).toEqual([true, 0.4]);
    expect([bike.flew(2.3, 14, side), bike.hero.z]).toEqual([true, 1.6]);
  });

  test("what still drives goes on without them", () => {
    const { car, flew } = holds("merrow");
    const goes = (v: number) => {
      Object.assign(car, { vx: v * 0.6, vy: v * -0.8, wild: false });
      expect(flew(99)).toBe(true);
      return car.wild;
    };
    expect([goes(2.9), goes(3.1)]).toEqual([false, true]);
  });
});
