/**
 * The police at heat 4 and 5: how it gets that far, the FBI with their vans and riot trucks, and what it pays. Their helicopter has a folder of its
 * own, and here it is only how somebody is seen.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { AIR, ALL_OUT, FORCES, LASTS, MOST_HEAT, PAYS, WAR, WORSE } from "../../play/law";
import type { Loose } from "../../play/loose";
import { ARMOUR } from "../../play/policecars";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

/** Somebody with so much heat, and nobody else of the police in the street. */
function start(heat: number) {
  const own = policeTown(city, HERE);
  vi.spyOn(own.police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
  vi.spyOn(own.police.blocks, "tick").mockImplementation(() => {});
  own.police.accuse(own.me, heat);
  return own;
}
/** The helicopter is there, with its light on the player. */
function lit(own: ReturnType<typeof start>) {
  expect(own.until(40, () => own.town.systems.helicopters.flying?.sees === true)).toBeLessThan(40);
}

describe("how it gets worse", () => {
  test("from heat 3 on it takes a few of their cars to get one more", () => {
    const { me, police } = start(WAR);
    const file = police.fileOf(me);
    for (let k = 1; k < (WORSE[3] as number); k++) police.enraged(me);
    expect(file.heat).toBe(WAR);
    police.enraged(me);
    expect(file.heat).toBe(AIR);
    for (let k = 0; k < (WORSE[4] as number); k++) police.enraged(me);
    expect(file.heat).toBe(ALL_OUT);
    // After that comes the army, and it does not get worse than that.
    for (let k = 0; k < 20; k++) police.enraged(me);
    expect(file.heat).toBe(MOST_HEAT);
  });

  test("shooting alone never gives more than heat 3", () => {
    const { me, police, run, patrol } = start(WAR);
    patrol(-30);
    vi.spyOn(police as unknown as { holds: () => void }, "holds").mockImplementation(() => {});
    for (let k = 0; k < 8; k++) {
      run(2.6);
      police.crime(me, "shots", HERE.x, HERE.y);
    }
    expect(police.fileOf(me).heat).toBe(WAR);
  });

  test("the FBI at heat 4 with an armoured van, and at heat 5 a riot truck and one van more", () => {
    const names = (heat: number) => {
      const own = policeTown(city, HERE);
      const { me, police, run } = own;
      vi.spyOn(police.blocks, "tick").mockImplementation(() => {});
      police.accuse(me, heat);
      const file = police.fileOf(me);
      run(30, {}, () => Object.assign(file, { grip: 0, circle: null }));
      return police.units.map((u) => u.name).sort();
    };
    const four = names(AIR);
    expect(four.filter((n) => n === "patrol-van")).toHaveLength(1);
    expect(four).toContain("patrol-fbi");
    expect(four).not.toContain("patrol-riot");
    // Until then it is only the police.
    expect(new Set(names(WAR))).toEqual(new Set(["patrol"]));
    const five = names(ALL_OUT);
    expect(five.filter((n) => n === "patrol-van")).toHaveLength(2);
    expect(five.filter((n) => n === "patrol-riot")).toHaveLength(1);
    expect(five.length).toBeLessThanOrEqual(FORCES.normal.cars[4]);
  });

  test("their armour stops a part of every blow, and a rocket does not wreck it at once", () => {
    const own = policeTown(city, HERE);
    const { town } = own;
    const van = own.seat("patrol-van");
    own.me.hero.car = null;
    town.dent(van, 20, 0, 0, null);
    expect(van.damage).toBeCloseTo(20 * (ARMOUR["patrol-van"] as number));
    van.damage = 0;
    const bang = { wrecks: 5, pushes: 10, spreads: false, pays: 0 };
    town.burst({ x: van.x + 3, y: van.y, h: 0 }, bang, null, null);
    expect(van.damage).toBeGreaterThan(40);
    expect(van.damage).toBeLessThan(100);
    town.burst({ x: van.x + 3, y: van.y, h: 0 }, bang, null, null);
    expect(van.damage).toBe(100);
  });
});

describe("heat 5 pays", () => {
  test("for every ten seconds that they see somebody, and not while they hide", () => {
    const own = start(ALL_OUT);
    const { me, run } = own;
    lit(own);
    const before = me.score;
    run(LASTS * 2 + 0.5);
    expect(me.score - before).toBe(PAYS * 2);
    // A tree with room under it.
    vi.spyOn(own.town, "covered").mockReturnValue(true);
    run(LASTS * 2);
    expect(me.score - before).toBeLessThanOrEqual(PAYS * 3);
    const hidden = me.score;
    run(LASTS);
    expect(me.score).toBe(hidden);
  });

  test("and not at heat 4", () => {
    const own = start(AIR);
    lit(own);
    const before = own.me.score;
    own.run(LASTS * 2);
    expect(own.me.score).toBe(before);
  });

  test("a riot truck rams without waiting for its turn", () => {
    const { me, police, patrol, town, seat } = start(ALL_OUT);
    const file = police.fileOf(me);
    const normal = patrol(-9);
    normal.chase(file);
    police.rammed(file);
    expect(police.rams(file, normal)).toBe(false);
    const truck: Loose = seat("patrol-riot");
    me.hero.car = null;
    town.loose.splice(town.loose.indexOf(normal.car as Loose), 1);
    normal.car = truck;
    expect(normal.riot).toBe(true);
    expect(police.rams(file, normal)).toBe(true);
  });
});
