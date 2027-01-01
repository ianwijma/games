/** The police on the water: when they come, how they follow, the arrest out there, and how you get rid of them. */
import { describe, expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { carOf } from "../../play/guest";
import { ARMY } from "../../play/law";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { CUTTER, PULLS } from "./rules-cutters";
import { visitBoat } from "../../play/world/visits";

vi.setConfig({ testTimeout: 90_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

/** Somebody in a boat, far out on the water, with its bow to the east. */
function afloat(name = "splashback") {
  const own = policeTown(city, HERE);
  const { me, hero, town, police, run } = own;
  const { wet } = town.ground;
  const [berth] = me.boats(1);
  if (!berth) throw new Error("no boat");
  visitBoat(me, berth.key);
  run(0.1);
  me.getIn();
  const boat = carOf(hero) as Loose;
  boat.vehicle = vehicleOf(name);
  Object.assign(boat, { long: boat.vehicle.long, wide: boat.vehicle.wide });
  /** A spot with nothing but water, so many metres round it. */
  const sea = (room: number) => {
    for (let far = 100; far < 6000; far += 60) {
      for (let k = 0; k < 8; k++) {
        const way = (k / 8) * Math.PI * 2;
        const [x, y] = [berth.x + Math.cos(way) * far, berth.y + Math.sin(way) * far];
        let free = true;
        for (let a = -room; a <= room && free; a += 12) {
          for (let b = -room; b <= room && free; b += 12) free = wet(x + a, y + b);
        }
        if (free) return { x, y };
      }
    }
    throw new Error("no sea");
  };
  const at = sea(170);
  Object.assign(boat, { ...at, dir: 0, vx: 0, vy: 0, spin: 0 });
  Object.assign(hero, at);
  run(0.1);
  const { cutters } = police;
  const farOf = (n = 0) => {
    const c = cutters.all[n]?.car;
    return c ? Math.hypot(c.x - boat.x, c.y - boat.y) : Number.POSITIVE_INFINITY;
  };
  return { ...own, boat, cutters, farOf, sea };
}

describe("the police on the water", () => {
  test("at heat 1 nobody comes over the water, at heat 2 one boat, and at heat 4 two of the FBI", () => {
    const { me, police, run, until, cutters } = afloat();
    police.accuse(me, 1);
    run(12);
    expect(cutters.all).toHaveLength(0);
    police.accuse(me, 2);
    expect(until(20, () => cutters.all.length > 0)).toBeLessThan(5);
    const [first] = cutters.all;
    expect(first?.car.vehicle.name).toBe(CUTTER);
    expect(first?.car.aboard.map((l) => l.kind.name)).toEqual(["officer", "officer"]);
    // From out of sight.
    const { x = 0, y = 0 } = first?.car ?? {};
    expect(Math.hypot(x - me.hero.x, y - me.hero.y)).toBeGreaterThan(80);
    run(3);
    expect(cutters.all).toHaveLength(1);
    police.accuse(me, 4);
    expect(until(30, () => cutters.all.length > 1)).toBeLessThan(30);
    expect(cutters.all[1]?.car.aboard[0]?.kind.name).toBe("agent");
    run(12);
    expect(cutters.all).toHaveLength(2);
  });

  test("they do not come for somebody on land", () => {
    const { me, police, run } = policeTown(city, HERE);
    Object.assign(me.vitals.endless, { health: true });
    police.accuse(me, 3);
    run(20);
    expect(police.cutters.all).toHaveLength(0);
  });

  test("whoever lies still out there is arrested in a few seconds, without anybody on foot", () => {
    const { me, police, until, farOf, cutters, boat } = afloat();
    const jailed = vi.spyOn(police, "jails");
    police.accuse(me, 2);
    until(5, () => cutters.all.length > 0);
    // It lies beside them, and not on top of them.
    expect(until(40, () => farOf() < 8)).toBeLessThan(40);
    expect(boat.damage).toBeLessThan(15);
    const took = until(12, () => jailed.mock.calls.length > 0);
    expect(took).toBeGreaterThan(PULLS - 0.6);
    expect(took).toBeLessThan(12);
    expect(me.heat).toBe(0);
  });

  test("whoever swims too", () => {
    const { me, hero, police, until, boat } = afloat();
    const jailed = vi.spyOn(police, "jails");
    me.leave();
    until(1, () => hero.swims);
    expect(hero.swims).toBe(true);
    me.town.remove(boat);
    police.accuse(me, 2);
    expect(until(60, () => jailed.mock.calls.length > 0)).toBeLessThan(60);
  });

  test("whoever keeps going is not arrested, and a fast boat gets away from them", () => {
    const { me, police, run, until, cutters, farOf } = afloat();
    const jailed = vi.spyOn(police, "jails");
    police.accuse(me, 2);
    until(5, () => cutters.all.length > 0);
    until(30, () => farOf() < 30, { gas: 0.3 });
    expect(farOf()).toBeLessThan(30);
    run(10, { gas: 1 });
    // They cannot keep up.
    expect(me.heat).toBe(2);
    expect(until(35, () => me.heat === 0, { gas: 1 })).toBeLessThan(35);
    expect(jailed).not.toHaveBeenCalled();
  });

  test("a slow boat they catch up with", () => {
    const { me, police, run, until, cutters, farOf } = afloat("bobber");
    police.accuse(me, 2);
    until(5, () => cutters.all.length > 0);
    // Round and round, so there is water enough.
    expect(until(40, () => farOf() < 9, { gas: 1, turn: 0.15 })).toBeLessThan(40);
    // And it stays with them.
    for (let k = 0; k < 10; k++) {
      run(1.5, { gas: 1, turn: 0.15 });
      expect(farOf()).toBeLessThan(20);
    }
    expect(me.law.seen).toBe(true);
  });

  test("from heat 3 on they shoot, and arrest nobody", () => {
    const { me, police, until, boat, run } = afloat();
    const jailed = vi.spyOn(police, "jails");
    police.accuse(me, 3);
    expect(until(60, () => me.vitals.health < 100 || boat.damage > 0)).toBeLessThan(60);
    run(8);
    expect(jailed).not.toHaveBeenCalled();
  });

  test("a wrecked one is one thing more they are angry about, and another one comes", () => {
    const { me, police, town, run, until, cutters } = afloat();
    police.accuse(me, 2);
    until(5, () => cutters.all.length > 0);
    const [first] = cutters.all;
    const { car } = first as (typeof cutters.all)[number];
    expect(town.hasSeat(car)).toBe(false);
    expect(town.hasSiren(car)).toBe(true);
    town.dent(car, 40, 0, 0, me);
    expect(car.damage).toBeCloseTo(32);
    town.dent(car, 90, 0, 0, me);
    run(0.3);
    expect(cutters.all.some((u) => u.car === car)).toBe(false);
    expect(car.aboard).toHaveLength(0);
    expect(police.fileOf(me).heat).toBe(3);
    expect(until(25, () => cutters.all.length > 0)).toBeLessThan(25);
  });

  test("they leave when it is over, and nobody sees them go", () => {
    const { me, police, town, until, cutters, farOf } = afloat();
    police.accuse(me, 2);
    until(30, () => farOf() < 40);
    const car = cutters.all[0]?.car as Loose;
    police.forgives(me);
    expect(until(60, () => cutters.all.length === 0)).toBeLessThan(60);
    expect(town.loose).not.toContain(car);
    expect(Math.hypot(car.x - me.hero.x, car.y - me.hero.y)).toBeGreaterThan(85);
  });

  test("the army has none, and without police there are none either", () => {
    const { me, police, run, until, cutters } = afloat();
    police.accuse(me, 2);
    until(5, () => cutters.all.length > 0);
    police.accuse(me, ARMY);
    run(1);
    expect(cutters.all.every((u) => u.file === null)).toBe(true);
    // And when they come back the first one does not wait for what was before that.
    expect(cutters["next"].size).toBe(1);
    police.strength = "off";
    run(0.5);
    expect([cutters.all.length, cutters["next"].size]).toEqual([0, 0]);
  });

  test("round an island they do not run aground for long", () => {
    const { me, police, town, run, until, cutters, farOf, boat, sea } = afloat();
    const { wet } = town.ground;
    // As close to the shore as there is water, with the island in between now and then.
    const shore = sea(24);
    Object.assign(boat, shore, { vx: 0, vy: 0, spin: 0 });
    Object.assign(me.hero, shore);
    run(0.1);
    police.accuse(me, 2);
    expect(until(40, () => cutters.all.length > 0)).toBeLessThan(40);
    expect(until(90, () => farOf() < 14)).toBeLessThan(90);
    const { car } = cutters.all[0] as (typeof cutters.all)[number];
    expect(wet(car.x, car.y)).toBe(true);
    expect(car.damage).toBeLessThan(40);
    expect(speedOf(car)).toBeLessThan(22);
  });
});
