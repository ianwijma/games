/** The bag with all the cash that somebody has on them: when they can pick one up or put theirs down, where it falls, and that of a friend. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Friend } from "../people/health";
import type { Drop } from "./drop";
import type { Wall } from "./kerb";
import { BODY } from "./shove";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero, town, seat } = own;
  me.score = 700;
  // They look south-east.
  Object.assign(hero, { dx: 0.6, dy: 0.8 });
  const car = seat();
  hero.car = null;
  const bag = { id: 5, x: hero.x, y: hero.y } as Drop;
  const by = vi.spyOn(town.supplies, "bagBy").mockReturnValue(bag);
  const grab = vi.spyOn(town, "grab").mockImplementation(() => {});
  const leaves = vi.spyOn(town, "leaveBag").mockImplementation(() => {});
  /** What they say while something is so, and then it is as it was. */
  const when = <T>(of: object, so: object, asks: () => T): T => {
    const was = Object.fromEntries(Object.keys(so).map((k) => [k, Reflect.get(of, k)]));
    Object.assign(of, so);
    const says = asks();
    Object.assign(of, was);
    return says;
  };
  return { ...own, car, bag, by, grab, leaves, when };
};

describe("a bag beside them", () => {
  test("is theirs when they pick it up", () => {
    const { me, bag, by, grab } = start();
    expect(me.bagHere()).toBe(bag);
    expect(by).toHaveBeenLastCalledWith(me);
    expect(me.pickUp()).toBe(true);
    expect(grab.mock.calls).toEqual([[me, bag]]);
    by.mockReturnValue(null);
    expect(me.pickUp()).toBe(false);
    expect(grab).toHaveBeenCalledTimes(1);
  });

  test("but not when they are busy", () => {
    const { me, bag, when } = start();
    const here = () => me.bagHere();
    expect(when(me.vitals, { condition: "down" }, here)).toBeNull();
    expect(when(me, { arrested: true }, here)).toBeNull();
    expect(when(me, { inBed: {} }, here)).toBeNull();
    expect(when(me, { seat: {} }, here)).toBeNull();
    expect(when(me.machines, { run: {} }, here)).toBeNull();
    expect(here()).toBe(bag);
  });
});

describe("their own bag", () => {
  test("stays on them where it would drive or float away, and while they are busy", () => {
    const { me, hero, leaves, when } = start();
    const can = () => me.canPutDown();
    expect(can()).toBe(true);
    const never = [
      [me, { score: 0 }],
      [me, { score: -3 }],
      [me.vitals, { condition: "down" }],
      [me, { arrested: true }],
      [me, { inBed: {} }],
      [me, { travels: { now: { kind: "ride" } } }],
      [me, { travels: { now: null, onRails: true } }],
      [me.machines, { run: {} }],
      [me, { lifting: {} }],
      [me, { hoist: {} }],
      [me, { seat: {} }],
      [hero, { down: 0.1 }],
      [hero, { z: 0.1 }],
      [hero, { swims: true }],
    ] as const;
    for (const [of, so] of never) expect(when(of, so, can), JSON.stringify(so)).toBe(false);
    expect(when(me, { score: 1 }, can)).toBe(true);
    expect(when(me, { travels: { now: null, onRails: false } }, can)).toBe(true);
    // Nothing happens then.
    expect(when(hero, { swims: true }, () => me.putDown())).toBe(false);
    expect([me.score, leaves.mock.calls.length]).toEqual([700, 0]);
  });

  /** Where it falls, after so much of a push. */
  const falls = (own: ReturnType<typeof start>) => {
    const { me, leaves } = own;
    leaves.mockClear();
    me.score = 700;
    expect(me.putDown()).toBe(true);
    expect(me.score).toBe(0);
    const [[who, much, x, y] = []] = leaves.mock.calls;
    expect([who, much, leaves.mock.calls.length]).toEqual([me, 700, 1]);
    return { x, y };
  };

  test("falls right before their feet, and not in a wall", () => {
    const own = start();
    const { me, hero, when } = own;
    const at = { x: hero.x + 0.6 * 0.7, y: hero.y + 0.8 * 0.7 };
    const feet = { x: hero.x, y: hero.y };
    const wall = (off: number): Wall[] => [
      {
        x: at.x + 1 + off,
        y: at.y,
        dir: 0,
        long: 2,
        wide: 2,
        vx: 0,
        vy: 0,
        spin: 0,
        mass: 0,
      } as Wall,
    ];
    me.near.walls = [];
    expect(falls(own)).toEqual(at);
    expect(when(me.near, { walls: wall(BODY + 0.02) }, () => falls(own))).toEqual(at);
    expect(when(me.near, { walls: wall(BODY - 0.02) }, () => falls(own))).toEqual(feet);
    // In a shop it falls where they stand, and on a platform too.
    expect(when(me, { inside: {} }, () => falls(own))).toEqual(feet);
    expect(when(me, { travels: { now: null, hall: {} } }, () => falls(own))).toEqual(feet);
  });

  test("falls out of the window of a car", () => {
    const own = start();
    const { me, hero, car } = own;
    const spot = { x: 12, y: 34, side: 1, swims: false };
    const beside = vi.spyOn(me as unknown as { beside(c: unknown, d: boolean): unknown }, "beside");
    beside.mockReturnValue(spot);
    hero.car = car;
    expect(falls(own)).toEqual({ x: 12, y: 34 });
    expect(beside).toHaveBeenLastCalledWith(car, true);
    Object.assign(hero, { car: null, rides: car });
    falls(own);
    expect(beside).toHaveBeenLastCalledWith(car, false);
    // No room on either side.
    beside.mockReturnValue(null);
    expect(falls(own)).toEqual({ x: hero.x, y: hero.y });
  });
});

test("the cash of a friend who lies there falls beside them", () => {
  const { me, hero, town } = start();
  const rob = vi.spyOn(town, "rob").mockImplementation(() => {});
  const lies = (cash?: boolean): Friend => ({
    ...{ id: "bo", name: "Bo", x: hero.x + 1, y: hero.y, h: hero.h, shop: 0, state: "down" },
    ...(cash !== undefined && { cash }),
  });
  expect([me.purse(), me.rob()]).toEqual([null, false]);
  for (const cash of [undefined, false]) {
    me.friends = [lies(cash)];
    expect([me.purse(), me.rob()]).toEqual([null, false]);
  }
  expect(rob).not.toHaveBeenCalled();
  me.friends = [lies(true)];
  expect(me.purse()?.id).toBe("bo");
  expect(me.rob()).toBe(true);
  expect(rob.mock.calls).toEqual([["bo"]]);
});
