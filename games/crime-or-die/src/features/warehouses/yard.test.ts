/** Putting supplies out of a yard on a truck, in a real city: what the button says, and what happens then. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { when } from "../../play/testwhen";
import { AT_HAND, stockOf, TRUCK_NEAR } from "./rules-stock";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  return own;
};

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
    const loads = vi.spyOn(town.systems.warehouses, "loadsUp").mockReturnValue(true);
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
    const here = () => me.stockHere();
    for (const so of [{ car }, { rides: car }, { down: 0.1 }, { z: 0.1 }, { swims: true }]) {
      expect(when(hero, so, here), Object.keys(so)[0]).toBeNull();
    }
    expect(when(me, { inside: {} }, here)).toBeNull();
    expect(here()?.car).toBe(car);
  });
});
