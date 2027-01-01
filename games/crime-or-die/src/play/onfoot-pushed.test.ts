/** Who drives into somebody on foot, and how they walk in a shop. See `onfoot.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { WALL } from "../shops/grid";
import { Body } from "../traffic/body";
import { APART } from "./height";
import type { Wall } from "./kerb";
import { BODY, HIT } from "./shove";
import { nothing, none, near, boxAt, onFoot } from "./testonfoot";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, start } = onFoot();

describe("who drives into them", () => {
  /** Something in front of which they stand, that comes at them. */
  const COMES = { vx: -8, vy: 0 };

  test("a loose car on their own height, and it hurts less when that is a friend", () => {
    const { me, town, hero, seat, walk } = start();
    const car = seat();
    hero.car = null;
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const at = (off: number, h = 0, own = 0) => {
      over.mockClear();
      Object.assign(hero, { x: HERE.x, y: HERE.y, h: own });
      // They are pushed out of it first, so they stand against its nose.
      Object.assign(car, { x: HERE.x + car.long / 2 + off, y: HERE.y, dir: 0, h, ...COMES });
      walk();
      return over.mock.calls.length;
    };
    expect([at(0.38), at(0.42)]).toEqual([1, 0]);
    at(0.38);
    expect(over.mock.calls).toEqual([[car, -8, 0, false]]);
    expect([at(0.38, APART + 0.1), at(0.38, APART - 0.1)]).toEqual([0, 1]);
    expect([at(0.38, 5, 5), at(0.38, 0, 5)]).toEqual([1, 0]);
    hero.h = 0;
    const gently = (friendlyFire: boolean, driver: object | null) => {
      vi.spyOn(town, "friendlyFire", "get").mockReturnValue(friendlyFire);
      vi.spyOn(town, "driverOf").mockReturnValue(driver as never);
      at(0.38);
      return over.mock.lastCall?.[3];
    };
    expect([gently(false, {}), gently(false, null), gently(true, {})]).toEqual([
      true,
      false,
      false,
    ]);
  });

  test("a plane, and the traffic when it goes fast enough", () => {
    const { me, town, flow, hero, walk } = start();
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const planes = vi.spyOn(town, "planes");
    const plane = { ...boxAt(HERE.x + 2.38, HERE.y), vx: 3, vy: 4 };
    planes.mockReturnValue([plane]);
    walk();
    expect(over.mock.calls).toEqual([[plane, 3, 4]]);
    plane.x = HERE.x + 2.42;
    hero.x = HERE.x;
    walk();
    expect(over).toHaveBeenCalledTimes(1);
    planes.mockReturnValue([]);
    const b = new Body(1, "car", 4, 2, 0.5);
    b.locate = (s, out) => Object.assign(out, { x: b.x + s - b.s, y: b.y });
    flow.bodies = [b];
    const hits = (off: number, so: Partial<Body> = {}, h = 0) => {
      over.mockClear();
      Object.assign(hero, { x: HERE.x, y: HERE.y, h, v: 0 });
      Object.assign(b, { x: HERE.x + 2 + off, y: HERE.y, h: 0, v: 5, dx: -0.6, dy: 0.8, ...so });
      walk();
      return over.mock.calls.length;
    };
    expect([hits(0.43), hits(0.47)]).toEqual([1, 0]);
    hits(0.43);
    expect(over.mock.calls[0]?.slice(1)).toEqual([near(-3), near(4)]);
    expect(over.mock.calls[0]?.[0]).toMatchObject({ x: near(HERE.x + 2.43), long: 4, wide: 2 });
    expect([hits(0.43, { v: HIT - 0.1 }), hits(0.43, { v: HIT })]).toEqual([0, 1]);
    expect([hits(0.43, { h: APART - 0.1 }), hits(0.43, { h: APART + 0.1 })]).toEqual([1, 0]);
    expect([hits(0.43, { h: -APART - 0.1 }), hits(0.43, { h: 5 }, 5)]).toEqual([0, 1]);
  });

  test("not who just walked onto the stairs of a station", () => {
    const { me, hero, town, seat, walk } = start();
    const car = seat();
    hero.car = null;
    Object.assign(car, { x: HERE.x + car.long / 2 + 0.38, y: HERE.y, dir: 0, ...COMES });
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const enter = vi.fn(() => true);
    Object.assign(me, { travels: { now: null, hallsNear: none, blocks: () => false, enter } });
    walk();
    expect(enter.mock.calls).toEqual([[hero]]);
    expect(over).not.toHaveBeenCalled();
    enter.mockReturnValue(false);
    walk();
    expect(over).toHaveBeenCalledTimes(1);
    expect(town.loose).toEqual([car]);
  });

  test("only what they stand before throws them, and only when it is fast enough", () => {
    const { me, hero, fling } = start();
    const box = boxAt(HERE.x, HERE.y, 4, 2);
    const hits = (ahead: number, side: number, v = 10, gently?: boolean) => {
      fling.mockClear();
      const [c, s] = [0.6, 0.8];
      // It drives that way, and they stand so far ahead of its middle and to the side.
      Object.assign(hero, { x: HERE.x + c * ahead - s * side, y: HERE.y + s * ahead + c * side });
      me.runOver(box, v * c, v * s, gently);
      return fling.mock.calls[0];
    };
    expect(hits(2, 0.5)).toEqual([near(0.6), near(0.8), near(10), near(0.5), false]);
    expect(hits(2, -0.5, 10, true)).toEqual([near(0.6), near(0.8), near(10), near(-0.5), true]);
    expect([hits(1.35, 0) === undefined, hits(1.45, 0) === undefined]).toEqual([true, false]);
    expect([hits(2, 0, HIT - 0.1), hits(2, 0, HIT + 0.1) === undefined]).toEqual([
      undefined,
      false,
    ]);
    hero.down = 0.1;
    expect(hits(2, 0)).toBeUndefined();
  });

  test("the town asks the same when something else drives into them", () => {
    const { me } = start();
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const box = boxAt(0, 0);
    me.struck(box, 3, 4);
    expect(over.mock.calls).toEqual([[box, 3, 4]]);
  });
});

describe("in a shop", () => {
  /** Its front is at the north, and `a` goes to the east. */
  const shops = (more: object = {}) => {
    const own = start();
    const { me, hero, shopAt, walk } = own;
    const shop = {
      ...{ id: 9, unit: { key: "it", ux: 0.6, uy: 0.8 }, people: [], nerves: { blows: [] } },
      ...{ open: false, step: nothing, covers: () => false },
      toRoom: (x: number, y: number) => ({ a: x - HERE.x, b: y - HERE.y + 5 }),
      toMap: (a: number, b: number) => [HERE.x + a, HERE.y + b - 5],
      push: vi.fn((p: { a: number; b: number }, _room: number) => ({ ...p })),
      within: vi.fn(() => 3),
      liftAt: vi.fn((..._: unknown[]) => null as object | null),
      ...more,
    };
    shopAt.mockReturnValue(shop as never);
    const refuses = vi.spyOn(me, "refuses").mockReturnValue(false);
    const force = vi.spyOn(me.rooms, "force").mockImplementation(nothing);
    const ride = vi.spyOn(me, "ride").mockImplementation(nothing);
    const away = vi.spyOn(me, "turnsAway").mockImplementation(nothing);
    vi.spyOn(me, "peep").mockImplementation(nothing);
    vi.spyOn(me, "keepsOut").mockImplementation(nothing);
    vi.spyOn(me.security, "step").mockImplementation(nothing);
    me.shut = null;
    return { ...own, me, hero, shop, refuses, force, ride, away, walk };
  };

  test("only its own walls count", () => {
    const { me, hero, shop, bump, walk } = shops();
    me.near.walls = [boxAt(HERE.x, HERE.y, 9, 9) as Wall];
    shop.push.mockReturnValue({ a: 1, b: 6 });
    hero.v = 2;
    walk({ push: 0.5 });
    expect(shop.push.mock.calls).toEqual([[{ a: near(2 * STEP), b: near(5) }, 0.3]]);
    expect([hero.x, hero.y]).toEqual([HERE.x + 1, HERE.y + 1]);
    expect(me.inside).toBe(shop);
    expect(bump).not.toHaveBeenCalled();
  });

  test("they are in it from behind its wall on, and out of it only from the pavement on", () => {
    const { me, shop, walk } = shops();
    const isIn = (over: number, from: object | null) => {
      Object.assign(me, { inside: from });
      shop.within.mockReturnValue(over);
      walk();
      return me.inside !== null;
    };
    expect([isIn(WALL - 0.02, null), isIn(WALL + 0.02, null)]).toEqual([false, true]);
    expect([isIn(-0.45, shop), isIn(-0.55, shop)]).toEqual([true, false]);
    // From one shop into the next.
    expect(isIn(-0.45, { ...shop })).toBe(false);
  });

  test("a shop that refuses them is a house like any other", () => {
    const { me, hero, shop, refuses, bump, walk } = shops();
    refuses.mockReturnValue(true);
    Object.assign(me, { inside: shop });
    walk({ push: 0.5 });
    expect([me.inside, bump.mock.calls.length]).toEqual([null, 1]);
    expect(refuses).toHaveBeenLastCalledWith(shop);
    expect(hero.x).toBeGreaterThan(HERE.x);
  });

  test("behind a door that is shut at night they get no further than that", () => {
    const { me, hero, shop, away, walk } = shops();
    const at = (b: number) => {
      away.mockClear();
      shop.push.mockReturnValue({ a: 0, b });
      walk();
      return [hero.y - HERE.y + 5, away.mock.calls];
    };
    const edge = WALL + 0.29;
    expect(at(edge - 0.1)).toEqual([near(edge - 0.1), []]);
    me.shut = { key: "it" } as never;
    expect(at(edge - 0.1)).toEqual([near(edge), [["night"]]]);
    expect(at(edge + 0.02)).toEqual([near(edge + 0.02), []]);
    me.shut = { key: "other" } as never;
    expect(at(edge - 0.1)).toEqual([near(edge - 0.1), []]);
  });

  test("a car that drove in there stands in the way, and can throw them", () => {
    const { me, town, hero, shop, seat, walk } = shops();
    const car = seat();
    hero.car = null;
    const over = vi.spyOn(me, "runOver").mockImplementation(nothing);
    const at = (off: number, h = 0) => {
      over.mockClear();
      Object.assign(hero, { x: HERE.x, y: HERE.y, z: 0 });
      Object.assign(car, { x: HERE.x + car.long / 2 + off, y: HERE.y, dir: 0, h, vx: -8, vy: 0 });
      walk();
      return [hero.x - HERE.x, over.mock.calls.length];
    };
    // Closed: then no car can be in there.
    expect(at(0.1)).toEqual([near(0), 0]);
    shop.open = true;
    expect(at(0.1)).toEqual([near(0.1 - BODY), 1]);
    expect(over.mock.calls).toEqual([[car, -8, 0, false]]);
    expect([at(0.38), at(0.42)]).toEqual([
      [near(0), 1],
      [near(0), 0],
    ]);
    expect(at(0.1, APART + 0.1)).toEqual([near(0), 0]);
    // In the step that they come in they are as high as they were outside.
    const comesIn = (h: number) => {
      Object.assign(me, { inside: null });
      hero.h = 5;
      return at(0.1, h)[1];
    };
    expect([comesIn(5), comesIn(0)]).toEqual([1, 0]);
    hero.h = 0;
    shop.within.mockClear();
    at(0.1);
    expect(shop.within).toHaveBeenCalledTimes(1);
    // Thrown by it, they are in the air, and not on the way to anywhere.
    shop.within.mockClear();
    over.mockImplementation(() => {
      hero.z = 0.05;
    });
    at(0.1);
    expect(shop.within).not.toHaveBeenCalled();
    expect(town.loose).toEqual([car]);
  });

  test("onto an escalator, and against a door, by which way they push", () => {
    const { me, hero, shop, ride, force, walk } = shops();
    const lift = {};
    shop.liftAt.mockReturnValue(lift);
    me.rooms.kick = 0.5;
    // Along the front is 0.6, 0.8. So this is 0.96 along it and 0.28 inwards.
    const wish = { push: 0.5, turn: 0, toward: Math.atan2(0.936, 0.352) };
    walk(wish);
    const [p, da, db] = shop.liftAt.mock.lastCall ?? [];
    expect(p).toMatchObject({ a: near(hero.x - HERE.x), b: near(hero.y - HERE.y + 5) });
    expect([da, db]).toEqual([near(0.96), near(0.936 * 0.6 - 0.352 * 0.8)]);
    expect(ride.mock.calls).toEqual([[shop, lift]]);
    expect(force.mock.calls).toEqual([[shop, da, db]]);
    expect(me.rooms.kick).toBe(0.5);
    // A small push does not force anything, and is enough for an escalator.
    walk({ ...wish, push: 0.3 });
    expect([ride.mock.calls.length, force.mock.calls.length, me.rooms.kick]).toEqual([2, 1, 0]);
    walk({ ...wish, push: 0.31 });
    expect(force).toHaveBeenCalledTimes(2);
    // Who stands still is not taken along, and who is not in there yet neither.
    walk();
    expect([ride.mock.calls.length, shop.liftAt.mock.calls.length]).toEqual([3, 3]);
    shop.within.mockReturnValue(-9);
    walk(wish);
    expect(ride).toHaveBeenCalledTimes(3);
    shop.within.mockReturnValue(3);
    shop.liftAt.mockReturnValue(null);
    walk(wish);
    expect(ride).toHaveBeenCalledTimes(3);
  });

  test("there is no water in it, whatever lies below", () => {
    const { me, hero, shop, wets, walk } = shops();
    wets(true);
    Object.assign(me, { inside: shop });
    walk();
    expect(hero.swims).toBe(false);
    Object.assign(me, { inside: null });
    walk();
    expect(hero.swims).toBe(true);
  });
});
