/**
 * From where somebody can use the door of a safehouse at the water, with its many conditions one at a time, and what that does to them. How
 * that plays from begin to end: `waterdoor.test.ts`. With two at once: `safehouse.test.ts`.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { APART } from "../../play/height";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { when } from "../../play/testwhen";
import { upFrom } from "../../shops/den";
import { onMapOf, unitsOf } from "../../shops/units";
import { FROM_BOAT, STEPS_ON } from "./rules";
import type { WaterDoor } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  return own;
};
let own: ReturnType<typeof start>;
beforeEach(() => {
  own = start();
});

describe("the door at the water", () => {
  const [unit, other] = [...own_units()];
  function own_units() {
    const { flow } = start();
    const all = [...flow.finder.everyHouse()].flatMap((h) => unitsOf(city, h));
    return all.slice(0, 2);
  }
  if (!unit || !other) throw new Error("No two shops in this city");

  /** One right before them, and one of another safehouse further on. */
  const doors = () => {
    const { me, hero, town, seat } = own;
    const at = (off: number, of = unit): WaterDoor => ({
      ...{ unit: of, x: hero.x + off, y: hero.y, dx: 0, dy: 1 },
    });
    const [near, far] = [at(1), at(30, other)];
    vi.spyOn(town, "waterDoors", "get").mockReturnValue([far, near]);
    const boat = seat("bobber");
    hero.car = null;
    const asks = () => me.waterDoor();
    return { me, hero, town, near, far, boat, asks };
  };

  test("on foot at the hatch, and further off when they swim", () => {
    const { hero, near, asks } = doors();
    const from = (off: number, so = {}) => when(hero, { x: near.x - off, ...so }, asks);
    expect(asks()).toBe(near);
    expect([from(STEPS_ON - 0.02), from(STEPS_ON + 0.02)]).toEqual([near, null]);
    const swims = { swims: true };
    expect([from(FROM_BOAT / 2 - 0.02, swims), from(FROM_BOAT / 2 + 0.02, swims)]).toEqual([
      ...[near, null],
    ]);
    // Not from above or from below.
    expect(when(hero, { h: APART - 0.02 }, asks)).toBe(near);
    expect(when(hero, { h: APART + 0.02 }, asks)).toBeNull();
    expect(when(hero, { h: -APART - 0.02 }, asks)).toBeNull();
  });

  test("not when they are busy", () => {
    const { me, hero, near, asks } = doors();
    for (const so of [{ down: 0.1 }, { z: 0.1 }]) expect(when(hero, so, asks)).toBeNull();
    expect(when(me.machines, { run: {} }, asks)).toBeNull();
    expect(when(me, { arrested: true }, asks)).toBeNull();
    expect(when(me, { seat: {} }, asks)).toBeNull();
    expect(when(me, { shut: {} }, asks)).toBeNull();
    expect(when(me, { travels: { now: { kind: "ride" } } }, asks)).toBeNull();
    expect(asks()).toBe(near);
  });

  test("out of a boat that lies beside it, and out of nothing else", () => {
    const { hero, near, boat, asks } = doors();
    const reach = FROM_BOAT + boat.wide / 2;
    // It is the boat that has to be there.
    const sits = (off: number, car: Partial<Loose> = {}, by: "car" | "rides" = "car") => {
      Object.assign(boat, { x: near.x - off, y: near.y, vx: 0, vy: 0, vehicle: BOAT }, car);
      return when(hero, { [by]: boat, x: near.x + 60 }, asks);
    };
    const BOAT = boat.vehicle;
    expect([sits(reach - 0.02), sits(reach + 0.02)]).toEqual([near, null]);
    expect(sits(1, {}, "rides")).toBe(near);
    expect([sits(1, { vx: 2.9, vy: 3.9 }), sits(1, { vx: 3.1, vy: 4.1 })]).toEqual([near, null]);
    expect(sits(1, { vehicle: vehicleOf("merrow") })).toBeNull();
    expect(sits(1, { vehicle: vehicleOf("debtor") })).toBeNull();
  });

  test("inside at the ladder, and that is the one of this safehouse", () => {
    const { me, hero, boat, near, far, asks } = doors();
    const { a, b } = upFrom(other);
    const place = { unit: other, toRoom: vi.fn(() => ({ a, b })) };
    const inside = (so = {}) => when(me, { inside: { ...place, ...so } }, asks);
    const safe = vi.spyOn(me, "safe", "get").mockReturnValue(true);
    expect(inside()).toBe(far);
    expect(place.toRoom).toHaveBeenLastCalledWith(hero.x, hero.y);
    expect(inside({ toRoom: () => ({ a: a + 3, b: b + 3 }) })).toBeNull();
    expect(when(hero, { car: boat }, inside)).toBeNull();
    safe.mockReturnValue(false);
    expect(inside()).toBeNull();
    // One without water.
    safe.mockReturnValue(true);
    vi.spyOn(me.town, "waterDoors", "get").mockReturnValue([near]);
    expect(inside()).toBeNull();
  });

  test("who rides along in a boat does not sit in it any more", () => {
    const { me, hero, boat } = doors();
    const into = vi.spyOn(me, "goesInto").mockImplementation(() => undefined as never);
    hero.rides = boat;
    expect(me.usesWaterDoor()).toBe(true);
    expect([hero.rides, into.mock.calls.length]).toEqual([null, 1]);
  });

  test("they go in, and out again on dry feet", () => {
    const { me, hero, near, far } = doors();
    const into = vi.spyOn(me, "goesInto").mockImplementation(() => undefined as never);
    const wet = { rides: null, swims: true, vz: 1, vx: 2, vy: 3, v: 4 };
    const dry = { rides: null, swims: false, z: 0, vz: 0, vx: 0, vy: 0, v: 0 };
    Object.assign(hero, wet);
    expect(me.usesWaterDoor()).toBe(true);
    expect(into.mock.calls).toEqual([[unit]]);
    // At the top of the ladder, with their back to it.
    const { a, b } = upFrom(unit);
    const [x, y] = onMapOf(unit, a, b);
    expect(hero).toMatchObject({ ...dry, x, y, dx: -unit.uy, dy: unit.ux });

    vi.spyOn(me, "waterDoor").mockReturnValue(far);
    Object.assign(me, { inside: { unit: other } });
    Object.assign(hero, wet);
    expect(me.usesWaterDoor()).toBe(true);
    expect(hero).toMatchObject({ ...dry, x: far.x, y: far.y, dx: 0, dy: 1 });
    expect([me.inside, into.mock.calls.length]).toEqual([null, 1]);
    vi.mocked(me.waterDoor).mockReturnValue(null);
    Object.assign(hero, { x: near.x });
    expect(me.usesWaterDoor()).toBe(false);
    expect([hero.x, into.mock.calls.length]).toEqual([near.x, 1]);
  });
});
