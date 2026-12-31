/** Selling what they drive and what is on it, and putting supplies on a truck: what the button says, and what happens then. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Pad } from "./dealers";
import type { Kerb } from "./kerb";
import type { Loose } from "./loose";
import { AT_HAND, stockOf, TRUCK_NEAR } from "./stock";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  return own;
};

describe("on the mat of who buys", () => {
  const mat = (what: Pad["what"] = "chop", more: Partial<Pad> = {}) => {
    const own = start();
    const { me, town, seat } = own;
    const car = seat();
    const pad = { what, name: "", slogan: "", ...HERE, dx: 1, dy: 0, crane: null, ...more } as Pad;
    const { dealers } = town;
    const at = vi.spyOn(dealers, "at").mockReturnValue(pad);
    const on = vi.spyOn(dealers, "on").mockReturnValue(null);
    const loadOf = vi.spyOn(dealers, "loadOf").mockReturnValue(null);
    const offer = vi.spyOn(dealers, "offer").mockReturnValue({ price: 12345 });
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    me.score = 10;
    return { ...own, car, pad, at, on, loadOf, offer, flash };
  };

  test("the button says what they pay, or why not", () => {
    const says = (what: Pad["what"]) => mat(what).me.sale()?.label;
    expect(says("press")).toBe("Crush it for $12,345");
    expect(says("export")).toBe("Ship it for $12,345");
    expect(says("chop")).toBe("Sell it for $12,345");
    const { me, car, pad, at, on, offer, loadOf } = mat();
    expect(me.sale()).toEqual({ pad, price: 12345, label: "Sell it for $12,345" });
    for (const f of [at, loadOf, offer]) expect(f.mock.lastCall).toContain(car);
    expect(on).toHaveBeenLastCalledWith(pad);
    offer.mockReturnValue({ no: "Too heavy" });
    expect(me.sale()).toEqual({ pad, price: null, label: "Too heavy" });
    // First what is on it.
    car.load = 3;
    loadOf.mockReturnValue(1200);
    const load = { pad, price: 1200, label: "Sell the 3 on it for $1,200", load: true };
    expect(me.sale()).toEqual(load);
    // Somebody else is busy there, or this is no mat.
    on.mockReturnValue({} as never);
    expect(me.sale()).toBeNull();
    on.mockReturnValue(null);
    at.mockReturnValue(null);
    expect([me.sale(), me.sell()]).toEqual([null, false]);
  });

  test("they have to stand still, and a boat nearly", () => {
    const { me, hero, car } = mat();
    const at = (vx: number, vy: number) => {
      Object.assign(car, { vx, vy });
      return me.sale() !== null;
    };
    expect([at(0.59, 0.78), at(0.61, 0.82)]).toEqual([true, false]);
    car.vehicle = vehicleOf("splashback");
    expect([at(1.47, 1.96), at(1.53, 2.04)]).toEqual([true, false]);
    // Who rides along sells nothing.
    Object.assign(car, { vx: 0, vy: 0 });
    Object.assign(hero, { car: null, rides: car });
    expect([me.sale(), me.sell()]).toEqual([null, false]);
  });

  test("first the load is sold, and they stay at the wheel", () => {
    const { me, hero, town, car, pad, loadOf, flash } = mat();
    const unloads = vi.spyOn(town, "unloads").mockReturnValue(1200);
    const sells = vi.spyOn(town, "sell").mockReturnValue(5);
    loadOf.mockReturnValue(1200);
    expect(me.sell()).toBe(true);
    expect(unloads.mock.calls).toEqual([[car, pad]]);
    expect(flash.mock.calls).toEqual([["money", hero.x, hero.y, 2]]);
    expect([me.score, hero.car]).toEqual([1210, car]);
    // Somebody else was first.
    unloads.mockReturnValue(null);
    expect(me.sell()).toBe(false);
    expect([me.score, flash.mock.calls.length, sells.mock.calls.length]).toEqual([1210, 1, 0]);
  });

  test("then the car, and they get out for that", () => {
    const { me, hero, town, car, pad, offer, flash } = mat();
    const sells = vi.spyOn(town, "sell").mockReturnValue(900);
    const out = vi.spyOn(me, "getOut").mockReturnValue(false);
    expect(me.sell()).toBe(false);
    expect(sells).not.toHaveBeenCalled();
    out.mockReturnValue(true);
    sells.mockReturnValue(null);
    expect([me.sell(), me.score, flash.mock.calls.length]).toEqual([false, 10, 0]);
    sells.mockReturnValue(900);
    // They stay where they got out.
    Object.assign(hero, { h: 1, z: 0.5, v: 2 });
    const { x, y } = hero;
    expect(me.sell()).toBe(true);
    expect(sells).toHaveBeenLastCalledWith(car, pad);
    expect(flash.mock.calls).toEqual([["money", x, y, 2]]);
    expect(me.score).toBe(910);
    expect(hero).toMatchObject({ x, y, h: 1, z: 0.5, v: 2 });
    // Nobody wants it.
    offer.mockReturnValue({ no: "Too heavy" });
    out.mockClear();
    expect([me.sell(), me.score, out.mock.calls.length]).toEqual([false, 910, 0]);
  });

  test("who buys a boat gives them a hand onto the pier", () => {
    const { me, hero, town } = mat("dock", { foot: { x: 7, y: 8 } });
    vi.spyOn(town, "sell").mockReturnValue(900);
    vi.spyOn(me, "getOut").mockReturnValue(true);
    Object.assign(hero, { h: 1, z: 1, v: 1, swims: true });
    expect(me.sell()).toBe(true);
    expect(hero).toMatchObject({ x: 7, y: 8, h: 0, z: 0, v: 0, swims: false });
  });
});

describe("supplies in a yard", () => {
  // Things of this city that somebody pays for: two kinds, so the button says which.
  const things = city.islands.flatMap(({ spotKind }, n) =>
    Array.from(spotKind, (_, k) => `spot:${n}:${k}`),
  );
  const [ONE, OTHER] = (() => {
    const first = things.find((key) => stockOf(city, key));
    const name = first && stockOf(city, first);
    const other = things.find((key) => {
      const own = stockOf(city, key);
      return own !== null && own !== name;
    });
    if (!first || !other) throw new Error("No supplies in this city");
    return [first, other] as const;
  })();
  const JUNK = things.find((key) => stockOf(city, key) === null) ?? "spot:0:none";

  const yard = () => {
    const own = start();
    const { me, hero, town } = own;
    const thing = (key: string, far: number, high = 0) =>
      ({
        key,
        x: hero.x + far,
        y: hero.y,
        dx: 1,
        dy: 0,
        dice: 0,
        h: hero.h + high,
        what: "loose",
      }) as Kerb;
    for (const c of [...town.loose]) town.remove(c);
    /** A truck so many metres from the first thing. */
    const truck = (far: number, more: Partial<Loose> = {}, name = "cratewell"): Loose => {
      const car = town.free(vehicleOf(name), [9, 9, 9], 0.4, hero.x + 1 + far, hero.y, 0);
      return Object.assign(car, { driven: false, load: 0 }, more);
    };
    me.near.kerbs = [thing(ONE, 1)];
    return { ...own, thing, truck };
  };

  test("the closest thing goes on the closest truck", () => {
    const { me, thing, truck, town } = yard();
    expect(me.stockHere()).toBeNull();
    const [, car] = [truck(9), truck(6, { load: 2 }), truck(8)];
    const [near] = me.near.kerbs;
    expect(me.stockHere()).toEqual({
      ...{ k: near, car },
      label: `Load the ${stockOf(city, ONE)}: 3 of 6`,
    });
    // An empty one says so too.
    Object.assign(car as Loose, { load: undefined });
    expect(me.stockHere()?.label).toMatch(/: 1 of 6$/);
    me.near.kerbs = [thing(ONE, 1.5), thing(OTHER, -1), thing(ONE, 1.2)];
    expect(me.stockHere()?.label).toContain(stockOf(city, OTHER));
    const loads = vi.spyOn(town, "loadsUp").mockReturnValue(true);
    expect(me.loadsUp()).toBe(true);
    expect(loads.mock.calls).toEqual([[me, me.near.kerbs[1], car]]);
    loads.mockReturnValue(false);
    expect(me.loadsUp()).toBe(false);
    me.near.kerbs = [];
    loads.mockClear();
    expect([me.loadsUp(), loads.mock.calls.length]).toEqual([false, 0]);
  });

  test("it has to lie within reach, and be worth something", () => {
    const { me, hero, thing, truck, town } = yard();
    truck(3);
    // On a quay that lies higher than the street.
    hero.h = 3;
    const has = (...all: Kerb[]) => {
      me.near.kerbs = all;
      return me.stockHere() !== null;
    };
    expect([has(thing(ONE, AT_HAND - 0.02)), has(thing(ONE, AT_HAND + 0.02))]).toEqual([
      true,
      false,
    ]);
    expect([has(thing(ONE, 1, 0.98)), has(thing(ONE, 1, 1.02))]).toEqual([true, false]);
    expect([has(thing(ONE, 1, -0.98)), has(thing(ONE, 1, -1.02))]).toEqual([true, false]);
    expect(has(thing(JUNK, 1))).toBe(false);
    expect(has(thing("lot:0:3", 1))).toBe(false);
    // Junk that is closer does not hide what lies behind it.
    expect(has(thing(ONE, 1), thing(JUNK, 0.5))).toBe(true);
    town.stands.taken.add(ONE);
    expect(has(thing(ONE, 1))).toBe(false);
  });

  test("and the truck has to stand there, with room on it", () => {
    const { me, truck, town } = yard();
    const fits = (far: number, more: Partial<Loose> = {}, name?: string) => {
      const car = truck(far, more, name);
      const here = me.stockHere();
      town.remove(car);
      return here !== null;
    };
    expect([fits(TRUCK_NEAR - 0.05), fits(TRUCK_NEAR + 0.05)]).toEqual([true, false]);
    expect([fits(5, { load: 5 }), fits(5, { load: 6 })]).toEqual([true, false]);
    expect([fits(5, { vx: 0.59, vy: 0.78 }), fits(5, { vx: 0.61, vy: 0.82 })]).toEqual([
      true,
      false,
    ]);
    expect(fits(5, {}, "merrow")).toBe(false);
    const held = vi.spyOn(town, "isHeld").mockReturnValue(true);
    expect(fits(5)).toBe(false);
    held.mockReturnValue(false);
    expect(fits(5)).toBe(true);
  });

  test("only on their own feet, on the street", () => {
    const { me, hero, truck } = yard();
    const car = truck(5);
    const when = (of: object, so: object) => {
      const was = Object.fromEntries(Object.keys(so).map((k) => [k, Reflect.get(of, k)]));
      Object.assign(of, so);
      const here = me.stockHere();
      Object.assign(of, was);
      return here;
    };
    for (const so of [{ car }, { rides: car }, { down: 0.1 }, { z: 0.1 }, { swims: true }]) {
      expect(when(hero, so), Object.keys(so)[0]).toBeNull();
    }
    expect(when(me, { inside: {} })).toBeNull();
    expect(me.stockHere()?.car).toBe(car);
  });
});
