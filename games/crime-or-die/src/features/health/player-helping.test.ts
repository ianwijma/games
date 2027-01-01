/** Helping a friend up who cannot get up alone: whom they can help, how long it takes, and when it begins again. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { BESIDE, type Friend, HELP_TIME } from "../../people/health";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { when } from "../../play/testwhen";
import { aidOf, noOwn } from "../../play/upgrades";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

/** A player on their feet, and a friend on the ground a metre to the east of them. */
const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero } = own;
  const lies = (id: string, x = 1, more: Partial<Friend> = {}): Friend => ({
    ...{ id, name: id, x: hero.x + x, y: hero.y, h: hero.h, shop: 0, state: "down", ...more },
  });
  const helps = vi.spyOn(me.town.systems.health, "helpUp").mockImplementation(() => {});
  return { ...own, lies, helps };
};

describe("a friend who cannot get up alone", () => {
  test("has to lie within reach, at the same height and in the same place", () => {
    const { me, lies } = start();
    const finds = (...all: Friend[]) => {
      me.friends = all;
      return me.patient()?.id ?? null;
    };
    expect(finds()).toBeNull();
    // On a roof, so it is about how much higher the one is than the other.
    me.hero.h = 5;
    expect(finds(lies("bo"))).toBe("bo");
    expect(finds(lies("bo", BESIDE - 0.02))).toBe("bo");
    expect(finds(lies("bo", BESIDE + 0.02))).toBeNull();
    expect(finds(lies("bo", 1, { state: "walk" }))).toBeNull();
    expect(finds(lies("bo", 1, { shop: 3 }))).toBeNull();
    expect(finds(lies("bo", 1, { h: me.hero.h + 1.45 }))).toBe("bo");
    expect(finds(lies("bo", 1, { h: me.hero.h - 1.55 }))).toBeNull();
    // Of more than one it is the closest, whoever comes first.
    expect(finds(lies("bo", 1), lies("al", -0.5), lies("cy", 0.7))).toBe("al");
  });

  test("gets no help from somebody who has something else to do", () => {
    const { me, hero, lies, seat } = start();
    me.friends = [lies("bo")];
    const car = seat();
    hero.car = null;
    const finds = () => me.patient();
    for (const so of [{ car }, { rides: car }, { down: 0.1 }, { z: 0.1 }, { swims: true }]) {
      expect(when(hero, so, finds), Object.keys(so)[0]).toBeNull();
    }
    expect(when(me.machines, { run: {} }, finds)).toBeNull();
    expect(when(me.vitals, { condition: "down" }, finds)).toBeNull();
    expect(when(me, { inBed: {} }, finds)).toBeNull();
    expect(when(me, { seat: {} }, finds)).toBeNull();
    expect(when(me, { travels: { now: { kind: "ride" } } }, finds)).toBeNull();
    expect(finds()?.id).toBe("bo");
  });

  test("gets up after a few seconds, while they kneel there", () => {
    const { me, hero, lies, helps, run } = start();
    me.friends = [lies("bo", 0.4, { y: hero.y + 0.3 })];
    const wish = { help: true, push: 1, toward: Math.PI };
    const { x, y } = hero;
    hero.v = 3;
    run(STEP, wish);
    expect(me.tending).toEqual({ id: "bo", t: STEP });
    expect(hero.v).toBe(0);
    expect(hero.dx).toBeCloseTo(0.8, 6);
    expect(hero.dy).toBeCloseTo(0.6, 6);
    run(HELP_TIME - STEP * 4, wish);
    expect(helps).not.toHaveBeenCalled();
    expect(me.tending?.t).toBeGreaterThan(HELP_TIME - STEP * 5);
    // Only the step in which it is done: after that they would begin again.
    for (let k = 0; k < 6 && helps.mock.calls.length === 0; k++) run(STEP / 2, wish);
    expect(helps.mock.calls).toEqual([["bo"]]);
    expect(me.tending).toBeNull();
    expect([hero.x, hero.y]).toEqual([x, y]);
  });

  test("has to wait again when they let go, or when it is about somebody else", () => {
    const { me, hero, lies, run } = start();
    me.friends = [lies("bo")];
    run(0.5, { help: true });
    expect(me.tending?.t).toBeGreaterThan(0.4);
    run(STEP);
    expect(me.tending).toBeNull();
    run(0.5, { help: true });
    me.friends = [lies("al")];
    run(STEP, { help: true });
    expect(me.tending).toEqual({ id: "al", t: STEP });
    // Without anybody there they walk on, with the button down too.
    me.friends = [];
    const { x } = hero;
    run(0.5, { help: true, push: 1, toward: 0 });
    expect(me.tending).toBeNull();
    expect(hero.x).toBeGreaterThan(x + 0.5);
  });

  test("who lies in the very same spot turns nobody round", () => {
    const { me, hero, lies, run } = start();
    Object.assign(hero, { dx: 0, dy: 1 });
    me.friends = [lies("bo", 0.05)];
    run(STEP, { help: true });
    expect([hero.dx, hero.dy]).toEqual([0, 1]);
    me.friends = [lies("bo", 0.12)];
    run(STEP, { help: true });
    expect(hero.dx).toBeCloseTo(1, 6);
  });

  test("somebody who learned it is quicker", () => {
    const { me, lies, helps, run } = start();
    expect(me.aids).toBe(HELP_TIME);
    Object.assign(me, { ups: { ...noOwn(), aid: 2 } });
    expect(me.aids).toBe(aidOf(2));
    expect(aidOf(2)).toBeLessThan(HELP_TIME / 2);
    me.friends = [lies("bo")];
    run(aidOf(2) + STEP * 2, { help: true });
    expect(helps).toHaveBeenCalled();
  });
});
