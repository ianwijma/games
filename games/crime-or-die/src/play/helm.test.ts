/**
 * At the wheel of a boat: what one step does to it and to whoever steers it. The boat lies on a street and the town only writes down what it
 * is asked, so nothing moves but by what a test says. How one sails: `town/boats.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { HANDS_OFF } from "../drive/car";
import { ROPE } from "../drive/drift";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { painOf } from "../people/health";
import type { Loose } from "./loose";
import { PLAIN, testSpot } from "./testspot";
import { asked, newcomer, sameStreet } from "./teststreet";
import { BOOST } from "./tuning";
import { HELM, SHIP } from "./vessel";
import type { Wish } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
/** Which way the boat lies: no sine or cosine of it is 0 or 1. */
const DIR = 2.2;
const near6 = (n: number) => expect.closeTo(n, 6);
const street = sameStreet(city, HERE);

/** They sit at the wheel of a boat that moves a bit. Everything the town is asked for it is in `log`, in that order. */
function start(name = "splashback") {
  const own = street();
  const { me, hero, town } = own;
  const boat = own.seat(name, DIR);
  Object.assign(boat, { vx: 1.5, vy: -0.5, h: -1.1, idle: 7, moor: null });
  const log: string[] = [];
  const notes = (what: string) => () => void log.push(what);
  const sails = vi.spyOn(town.systems.boats, "sails").mockImplementation(notes("sails"));
  const drifts = vi.spyOn(town.systems.boats, "drifts").mockImplementation(notes("drifts"));
  const moors = vi.spyOn(town, "moors").mockImplementation((_, car, moor) => {
    log.push("moors");
    car.moor = moor;
  });
  const holdOn = vi.spyOn(me, "holdOn").mockImplementation(notes("holds on"));
  const hurt = vi.spyOn(me, "hurt").mockImplementation(notes("hurt"));
  /** One step of theirs, and nothing of the town. */
  const step = (wish: Partial<Wish> = {}) => {
    log.length = 0;
    me.move({ ...HANDS_OFF, run: false, ...wish });
    return [...log];
  };
  return { ...own, me, hero, town, boat, log, sails, drifts, moors, holdOn, hurt, step };
}
type Own = ReturnType<typeof start>;
/** Where they are, and which way they look. */
const sits = ({ hero: { x, y, h, dx, dy } }: Own) => ({ x, y, h, dx, dy });
const at = (c: Loose) => ({
  ...{ x: c.x, y: c.y, h: 0, dx: near6(Math.cos(c.dir)), dy: near6(Math.sin(c.dir)) },
});

test("it sails as they want, and they go where it goes", () => {
  const own = start();
  const { me, hero, boat, sails, holdOn, hurt, step } = own;
  me.hardest = 50;
  sails.mockImplementation((car) => {
    own.log.push("sails");
    Object.assign(car, { x: HERE.x + 2, y: HERE.y - 1, dir: 0.7, vx: 9, vy: 8 });
  });
  hero.h = 3;
  expect(step({ gas: 0.6, turn: 0.3 })).toEqual(["sails", "holds on", "hurt"]);
  const [[car, wish, boost] = []] = sails.mock.calls;
  expect([car === boat, boost]).toEqual([true, null]);
  expect(wish).toMatchObject({ gas: 0.6, turn: 0.3 });
  expect(sits(own)).toEqual(at(boat));
  expect([boat.x, boat.idle]).toEqual([HERE.x + 2, 0]);
  // It is about how fast it went before, and about the blows of this step alone.
  expect(asked(holdOn, { boat })).toEqual([["boat", 1.5, -0.5]]);
  expect(hurt.mock.calls).toEqual([[painOf("crash", 0), "crash"]]);
});

test("a blow hurts whoever is still at the wheel, by how hard that was", () => {
  const own = start();
  const { me, hero, sails, holdOn, hurt, step } = own;
  sails.mockImplementation(() => me.bumped(20));
  step({ gas: 1 });
  expect(painOf("crash", 20)).toBeGreaterThan(0);
  expect(hurt.mock.calls).toEqual([[painOf("crash", 20), "crash"]]);
  // Whoever is thrown out of it feels that when they land.
  hurt.mockClear();
  holdOn.mockImplementation(() => void Object.assign(hero, { car: null }));
  step({ gas: 1 });
  expect(hurt).not.toHaveBeenCalled();
});

test("at its rope it goes with the wind, as long as they only push a little", () => {
  for (const rope of [0, ROPE]) {
    const own = start();
    const { me, boat, moors, drifts, step } = own;
    const moor = { x: 1, y: 2, rope };
    const berth = { x: 1, y: 2, name: "Splashback" };
    boat.moor = moor;
    me.mooring.berth = berth;
    drifts.mockImplementation((car) => {
      own.log.push("drifts");
      Object.assign(car, { x: HERE.x + 0.5, y: HERE.y - 0.3, dir: 0.9 });
    });
    for (const wish of [
      {},
      { push: 0.24 },
      { gas: 0.09 },
      { brake: 0.09 },
      { turn: 1 },
      { hand: true },
    ]) {
      Object.assign(own.hero, { h: 3, dx: 1, dy: 0 });
      boat.idle = 7;
      expect(step(wish), JSON.stringify(wish)).toEqual(["drifts"]);
      expect(asked(drifts, { boat }).at(-1)).toEqual(["boat"]);
      expect([sits(own), boat.idle]).toEqual([at(boat), 0]);
    }
    expect([boat.moor, me.mooring.berth, moors.mock.calls.length]).toEqual([moor, berth, 0]);
  }
});

test("a bit more, and it comes loose by itself and sails in that same step", () => {
  for (const wish of [{ push: 0.26 }, { gas: 0.11 }, { brake: 0.11 }]) {
    const { me, boat, moors, sails, step } = start();
    boat.moor = { x: 1, y: 2, rope: ROPE };
    me.mooring.berth = { x: 1, y: 2, name: "Splashback" };
    expect(step(wish), JSON.stringify(wish)).toEqual(["moors", "sails", "holds on", "hurt"]);
    expect(asked(moors, { me, boat })).toEqual([["me", "boat", null]]);
    expect(sails.mock.calls[0]?.[1]).toMatchObject(wish);
    expect([boat.moor, me.mooring.berth]).toEqual([null, null]);
  }
});

test("one that is not tied up does not ask to be let go, and they still know where they left another one", () => {
  const { me, step } = start();
  const berth = { x: 1, y: 2, name: "Bobber" };
  me.mooring.berth = berth;
  expect(step({ gas: 1 })).toEqual(["sails", "holds on", "hurt"]);
  expect(me.mooring.berth).toBe(berth);
});

test("nobody steers one that is burnt out: it glides", () => {
  const { boat, sails, step } = start();
  const wishAt = (damage: number) => {
    boat.damage = damage;
    step({ gas: 1 });
    return sails.mock.calls.at(-1)?.[1];
  };
  expect(wishAt(99)).toMatchObject({ gas: 1 });
  // That very one: it says that nobody is at the wheel.
  expect(wishAt(100)).toBe(HANDS_OFF);
});

test("before the start of a race the engine holds it where it is, without nitro", () => {
  const { me, boat, sails, step } = start();
  const burns = vi.spyOn(me.bottles, "burns").mockReturnValue(BOOST);
  const waits = vi.spyOn(me, "waitsForStart", "get").mockReturnValue(true);
  step({ gas: 1, turn: 1 });
  const [[, wish, boost] = []] = sails.mock.calls;
  expect([wish, boost, burns.mock.calls.length]).toEqual([{ ...HANDS_OFF, hand: true }, null, 0]);
  // Somebody has the wheel: it is another one than that of nobody.
  expect(wish).not.toBe(HANDS_OFF);
  boat.damage = 100;
  step({ gas: 1 });
  expect(sails.mock.calls.at(-1)?.[1]).toBe(HANDS_OFF);
  boat.damage = 0;
  // Whoever wants to go comes loose from the pier all the same, and then it is held there.
  boat.moor = { x: 1, y: 2, rope: 0 };
  expect(step({ gas: 1 })).toEqual(["moors", "sails", "holds on", "hurt"]);
  expect(sails.mock.calls.at(-1)?.slice(1)).toEqual([{ ...HANDS_OFF, hand: true }, null]);
  waits.mockReturnValue(false);
  step({ gas: 1, turn: 1 });
  expect(sails.mock.calls.at(-1)?.[1]).toMatchObject({ gas: 1, turn: 1 });
  expect(sails.mock.calls.at(-1)?.[2]).toBe(BOOST);
  const [[car, asks] = []] = burns.mock.calls;
  expect([car === boat, asks]).toMatchObject([true, { gas: 1, turn: 1 }]);
});

test("at the wheel of a container ship they stand high above the water, and nothing throws them off", () => {
  const own = start(SHIP.name);
  const { hero, town, boat, step } = own;
  const toMap = vi.fn((a: number, b: number) => [HERE.x + a / 100, HERE.y + b / 100 + 1]);
  const of = vi.spyOn(town.systems.ships, "of").mockReturnValue({ toMap } as never);
  // The deck has not carried them yet in this step: that is asked of the same ship.
  vi.spyOn(own.me.deck, "carried").mockImplementation(() => {});
  expect(step({ gas: 1 })).toEqual(["sails"]);
  expect(of).toHaveBeenCalledWith(boat);
  expect(toMap).toHaveBeenLastCalledWith(HELM.a, HELM.b);
  expect([hero.x, hero.y, hero.h]).toEqual([
    ...[HERE.x + HELM.a / 100, HERE.y + HELM.b / 100 + 1, SHIP.deck],
  ]);
  expect([hero.dx, hero.dy]).toEqual([near6(Math.cos(DIR)), near6(Math.sin(DIR))]);
  // One that the town does not know as a ship yet counts as any other boat.
  of.mockReturnValue(null);
  expect(step({ gas: 1 })).toEqual(["sails", "holds on", "hurt"]);
  expect([hero.x, hero.h]).toEqual([boat.x, 0]);
});

test("a boat with a deck is no ship: they sit in that one, and can fall", () => {
  const { town, step, hero, boat } = start("tax-haven");
  vi.spyOn(town.systems.ships, "of").mockReturnValue({ toMap: () => [0, 0] } as never);
  expect(step({ gas: 1 })).toEqual(["sails", "holds on", "hurt"]);
  expect([hero.x, hero.y, hero.h]).toEqual([boat.x, boat.y, 0]);
});

test("two with a boat each: each lets go of their own, and remembers their own", () => {
  const own = start();
  const { me, town, boat, moors, step } = own;
  const other = newcomer(own);
  town.guests.push(other);
  const theirs = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, HERE.x + 9, HERE.y, DIR);
  other.hero.car = theirs;
  const [mine, yours] = [
    { x: 1, y: 2, rope: 0 },
    { x: 3, y: 4, rope: ROPE },
  ];
  Object.assign(boat, { moor: mine });
  Object.assign(theirs, { driven: false, moor: yours });
  me.mooring.berth = { x: 1, y: 2, name: "Splashback" };
  other.mooring.berth = { x: 3, y: 4, name: "Bobber" };
  other.move({ ...HANDS_OFF, run: false, gas: 1 });
  expect(asked(moors, { me, other, boat, theirs })).toEqual([["other", "theirs", null]]);
  expect([boat.moor, theirs.moor]).toEqual([mine, null]);
  expect([me.mooring.berth?.name, other.mooring.berth]).toEqual(["Splashback", null]);
  expect(step()).toEqual(["drifts"]);
});

test("somebody else who takes the wheel of a boat that they left lets it go. They only find out when they look", () => {
  const own = start();
  const { me, hero, town, boat, moors, log } = own;
  // The real rule of the town, or it still is theirs.
  moors.mockRestore();
  const other = newcomer(own);
  town.guests.push(other);
  expect(me.moors()).toBe(true);
  expect(town.systems.boats.moored.get(me)).toBe(boat);
  hero.car = null;
  other.hero.car = boat;
  log.length = 0;
  other.move({ ...HANDS_OFF, run: false, gas: 1 });
  expect(log).toContain("sails");
  // It is no boat of whoever took it, so the town still has it under who tied it up.
  expect([boat.moor, town.systems.boats.moored.get(me)]).toEqual([null, boat]);
  expect(me.mooring.berth).not.toBeNull();
  expect(me.ownBoat).toBeNull();
});
