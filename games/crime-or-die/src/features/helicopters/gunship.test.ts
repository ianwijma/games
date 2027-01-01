/** The attack helicopter of the army (feedback 231): when it comes, where its bullets land, and how to get away from them. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { numberOfArm } from "../../people/arms";
import { CREW, lookOf } from "../../people/folk";
import { TANK } from "../../play/army";
import { AIR, ALL_OUT, ARMY } from "../../play/law";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { AFTER_FOOT, AIMS, BURST, HURTS } from "./rules-gun";
import type { Flying } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

/** Somebody with so much heat. Nobody comes over the road, so it is about what flies. */
function start(heat: number) {
  const own = policeTown(city, HERE);
  const { flow, police, me } = own;
  Object.assign(flow, { services: [], bodies: flow.bodies.filter((b) => !b.service) });
  vi.spyOn(police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
  vi.spyOn(police.blocks, "tick").mockImplementation(() => {});
  police.accuse(me, heat);
  return own;
}
type Own = ReturnType<typeof start>;
/** It is there, with its light on the player. */
function lit(own: Own): Flying {
  expect(own.until(40, () => own.town.systems.helicopters.flying?.sees === true)).toBeLessThan(40);
  return own.town.systems.helicopters.flying as Flying;
}

describe("who comes", () => {
  test("up to heat 5 the one of the police, that never shoots", () => {
    for (const heat of [AIR, ALL_OUT]) {
      const own = start(heat);
      const air = lit(own);
      const rains = vi.spyOn(own.town.systems.helicopters, "rains");
      own.run(12);
      expect(air.army).toBe(false);
      expect(air.gun).toBe("off");
      expect(rains).not.toHaveBeenCalled();
    }
  });

  test("at heat 6 that one leaves, and one of the army takes its place", () => {
    const own = start(ALL_OUT);
    const { me, police, town, until } = own;
    Object.assign(me.vitals.endless, { health: true });
    const old = lit(own);
    police.accuse(me, ARMY);
    expect(until(30, () => town.systems.helicopters.flying !== old)).toBeLessThan(30);
    expect(until(30, () => town.systems.helicopters.flying?.army === true)).toBeLessThan(30);
    expect(old.army).toBe(false);
  });
});

describe("its gun", () => {
  test("is a red ring first, and then a burst that costs who stands still", () => {
    const own = start(ARMY);
    const { me, until, run } = own;
    Object.assign(me.vitals.endless, { health: true });
    const beaten = vi.spyOn(me.fight, "beaten");
    const air = lit(own);
    expect(until(6, () => air.gun === "aims")).toBeLessThan(6);
    run(AIMS * 0.7);
    expect(air.gun).toBe("aims");
    expect(beaten).not.toHaveBeenCalled();
    expect(until(2, () => air.gun === "fires")).toBeLessThan(2);
    run(BURST);
    expect(beaten.mock.calls.length).toBeGreaterThan(5);
    expect(beaten.mock.calls[0]?.[0]).toBe(HURTS);
    expect(beaten.mock.calls[0]?.[3]).toBe("army");
    // One burst is never the end of somebody.
    expect(beaten.mock.calls.length * HURTS).toBeLessThan(55);
    expect(until(1, () => air.gun === "off")).toBeLessThan(1);
  });

  test("does not catch who keeps running", () => {
    const own = start(ARMY);
    const { me, until, run } = own;
    const beaten = vi.spyOn(me.fight, "beaten");
    const air = lit(own);
    until(6, () => air.gun === "aims", { push: 1, toward: 0, run: true });
    expect(AFTER_FOOT).toBeLessThan(7);
    // Straight away from where the ring begins.
    const away = Math.atan2(me.hero.y - air.gy, me.hero.x - air.gx);
    let least = Number.POSITIVE_INFINITY;
    run(AIMS + BURST, { push: 1, toward: away, run: true }, () => {
      if (air.gun !== "off") {
        least = Math.min(least, Math.hypot(air.gx - me.hero.x, air.gy - me.hero.y));
      }
    });
    expect(least).toBeGreaterThan(2);
    expect(beaten).not.toHaveBeenCalled();
  });

  test("stops as soon as something hangs over them", () => {
    const own = start(ARMY);
    const { me, town, until, run } = own;
    Object.assign(me.vitals.endless, { health: true });
    const air = lit(own);
    expect(until(8, () => air.gun === "fires")).toBeLessThan(8);
    vi.spyOn(town, "covered").mockReturnValue(true);
    const beaten = vi.spyOn(me.fight, "beaten");
    run(8);
    expect(air.gun).toBe("off");
    expect(beaten).not.toHaveBeenCalled();
  });
});

describe("a bullet of it", () => {
  test("hits a car, hardly a tank, and who walks there, but no soldier", () => {
    const own = start(ARMY);
    const { me, town, flow, seat } = own;
    const car = seat("merrow");
    town.systems.helicopters.rains(car.x, car.y);
    expect(car.damage).toBeGreaterThan(2);
    const tank = town.free(vehicleOf(TANK), [94, 104, 62], 0.4, car.x, car.y, 0);
    me.hero.car = tank;
    town.systems.helicopters.rains(tank.x, tank.y);
    expect(tank.damage).toBeLessThan(0.2);
    const [x, y] = [HERE.x + 9, HERE.y];
    const [passer, soldier] = [CREW.driver, CREW.soldier].map((kind) => {
      const w = flow.people.join(x, y, lookOf(kind, 7));
      if (!w) throw new Error("no street");
      return Object.assign(w, { state: "stand", left: 60 });
    });
    town.systems.helicopters.rains(x, y);
    town.systems.helicopters.rains(x, y);
    expect(["fly", "lie"]).toContain(passer?.state);
    // They can run from it, but it does not hit them.
    expect(["fly", "lie"]).not.toContain(soldier?.state);
    expect(soldier?.bruises).toBe(0);
  });
});

describe("bringing it down", () => {
  test("takes twice as much as that of the police, and the next one is there sooner", () => {
    const own = start(ARMY);
    const { me, town, police, run, until } = own;
    Object.assign(me.vitals.endless, { health: true });
    const air = lit(own);
    let rockets = 0;
    while (!air.falls && rockets < 10) {
      rockets++;
      const { x, y } = me.hero;
      const dir = Math.atan2(air.y - y, air.x - x);
      town.systems.shells.shoots(me, numberOfArm("rocket"), { x, y, h: 0, dir }, 30);
      run(1);
    }
    expect(rockets).toBe(4);
    const down = police.now;
    expect(until(4, () => town.systems.helicopters.flying === null)).toBeLessThan(4);
    const sees = () => {
      const { x, y } = me.hero;
      const file = police.fileOf(me);
      Object.assign(file, { heat: ARMY, seen: true, hidden: 0, circle: null });
      file.last = { ...file.last, x, y, vx: 0, vy: 0 };
    };
    run(35, {}, sees);
    expect(town.systems.helicopters.flying).toBeNull();
    run(20, {}, sees);
    expect(town.systems.helicopters.flying).not.toBeNull();
    expect(police.now - down).toBeLessThan(62);
  });

  test("a rocket of their own soldiers goes past it", () => {
    const own = start(ARMY);
    const { me, town, run } = own;
    Object.assign(me.vitals.endless, { health: true });
    const air = lit(own);
    const from = { x: air.x - 6, y: air.y, h: 0, dir: 0 };
    town.bombards(me, numberOfArm("rocket"), from, 14);
    run(1);
    expect(air.whole).toBe(1);
  });
});
