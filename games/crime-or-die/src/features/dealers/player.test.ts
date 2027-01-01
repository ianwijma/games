/** Selling what they drive and what is on it: what the button says, and what happens then. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Pad } from "../../play/pads";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";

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
    const { dealers } = town.systems;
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
    const unloads = vi.spyOn(town.systems.dealers, "unloads").mockReturnValue(1200);
    const sells = vi.spyOn(town.systems.dealers, "sell").mockReturnValue(5);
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
    const sells = vi.spyOn(town.systems.dealers, "sell").mockReturnValue(900);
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
    vi.spyOn(town.systems.dealers, "sell").mockReturnValue(900);
    vi.spyOn(me, "getOut").mockReturnValue(true);
    Object.assign(hero, { h: 1, z: 1, v: 1, swims: true });
    expect(me.sell()).toBe(true);
    expect(hero).toMatchObject({ x: 7, y: 8, h: 0, z: 0, v: 0, swims: false });
  });
});
