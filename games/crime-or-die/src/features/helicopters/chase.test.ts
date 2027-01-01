/** The police at heat 4 and 5: the helicopter and its light, hiding from it, shooting it down, vans, riot trucks and the pay. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { ARMS, numberOfArm } from "../../people/arms";
import { AIR, ALL_OUT, FORCES, LASTS, MOST_HEAT, PAYS, WAR, WORSE } from "../../play/law";
import type { Loose } from "../../play/loose";
import { ARMOUR } from "../../play/policecars";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { HIGH, LIGHT } from "./rules";
import type { Flying } from "./types";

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
type Own = ReturnType<typeof start>;
/** The helicopter is there, with its light on the player. */
function lit(own: Own): Flying {
  expect(own.until(40, () => own.town.systems.helicopters.flying?.sees === true)).toBeLessThan(40);
  return own.town.systems.helicopters.flying as Flying;
}
/** A tree with room under it. */
const under = (own: Own) => {
  vi.spyOn(own.town, "covered").mockReturnValue(true);
};

describe("the helicopter", () => {
  test("it comes at heat 4, follows with its light, and never shoots", () => {
    const early = start(WAR);
    early.run(12);
    expect(early.town.systems.helicopters.flying).toBeNull();

    const own = start(AIR);
    const { me, town, run } = own;
    const fired = vi.spyOn(town, "shootsAt");
    const air = lit(own);
    expect(air.h).toBe(HIGH);
    // Somebody who runs stays in its light.
    let out = 0;
    run(6, { push: 1, toward: 0, run: true }, () => {
      if (Math.hypot(air.lx - me.hero.x, air.ly - me.hero.y) > LIGHT) out++;
    });
    expect(out).toBe(0);
    expect(me.law.seen).toBe(true);
    // Close enough to see it, and to shoot at it.
    expect(Math.hypot(air.x - me.hero.x, air.y - me.hero.y)).toBeLessThan(11);
    expect(fired).not.toHaveBeenCalled();
    expect(me.vitals.health).toBe(100);
  });

  test("under a roof it loses them, and its light looks around", () => {
    const own = start(AIR);
    const { me, run } = own;
    const air = lit(own);
    under(own);
    run(3);
    expect(air.sees).toBe(false);
    expect(me.law.seen).toBe(false);
    expect(me.law.circle?.r).toBe(FORCES.normal.circle[3]);
    let far = 0;
    run(12, {}, () => {
      far = Math.max(far, Math.hypot(air.lx - me.hero.x, air.ly - me.hero.y));
    });
    expect(far).toBeGreaterThan(LIGHT);
    // And it is gone when nobody wants them any more.
    own.police.forgives(me);
    expect(own.until(30, () => own.town.systems.helicopters.flying === null)).toBeLessThan(30);
  });

  test("a bridge, a car park and a tree hide somebody, the open street does not", () => {
    const { me, town, flow } = policeTown(city, HERE);
    expect(town.covered(me, HERE.x, HERE.y, 0)).toBe(false);
    const [garage] = town.stands.garages.all;
    if (garage) {
      const { x, y } = garage.house;
      expect(town.covered(me, x, y, 0)).toBe(true);
      expect(town.covered(me, x, y, garage.floors * garage.storey)).toBe(false);
    }
    const [deck] = flow.decks.all;
    if (!deck) throw new Error("no bridge");
    const mid = { x: deck.x + (deck.dx * deck.long) / 2, y: deck.y + (deck.dy * deck.long) / 2 };
    expect(town.covered(me, mid.x, mid.y, 0)).toBe(false);
    expect(town.covered(me, mid.x, mid.y, -3)).toBe(true);
    const tree = me.near.kerbs.find((k) => k.what === "tree");
    if (tree) expect(town.covered(me, tree.x + 1, tree.y, tree.h)).toBe(true);
  });
});

describe("shooting it down", () => {
  test("a lot of bullets bring it down, that pays, and a new one comes a minute and a half later", () => {
    const own = start(AIR);
    const { me, town, police, run, until } = own;
    const pistol = numberOfArm("pistol");
    me.fight.wear(ARMS.map((_, n) => (n === pistol ? 200 : -1)));
    me.fight.take(pistol);
    const air = lit(own);
    const before = me.score;
    let shots = 0;
    for (; shots < 60 && !air.falls; shots++) {
      const aim = Math.atan2(air.y - me.hero.y, air.x - me.hero.x);
      run(0.3, { fire: true, aim, exact: true });
    }
    expect(air.falls).toBe(true);
    // A pistol does 6 of 100 with every bullet, and not all of them hit.
    expect(shots).toBeGreaterThanOrEqual(16);
    const down = police.now;
    expect(until(4, () => town.systems.helicopters.flying === null)).toBeLessThan(4);
    expect(me.score - before).toBeGreaterThanOrEqual(1000);
    // Whoever does that is not forgotten.
    police.accuse(me, AIR);
    run(60, {}, () => {
      const file = police.fileOf(me);
      const last = { ...file.last, x: me.hero.x, y: me.hero.y, vx: 0, vy: 0 };
      Object.assign(file, { seen: true, hidden: 0, last });
    });
    expect(town.systems.helicopters.flying).toBeNull();
    police.accuse(me, AIR);
    expect(until(60, () => town.systems.helicopters.flying !== null)).toBeLessThan(60);
    expect(police.now - down).toBeGreaterThan(88);
  });

  test("two rockets are enough, and one is not", () => {
    const own = start(AIR);
    const { me, town, run } = own;
    const air = lit(own);
    const rocket = () => {
      const { x, y } = me.hero;
      const dir = Math.atan2(air.y - y, air.x - x);
      town.launch(me, numberOfArm("rocket"), { x, y, h: 0, dir }, 30);
      run(1);
    };
    rocket();
    expect(air.falls).toBe(false);
    expect(air.whole).toBeCloseTo(0.5);
    rocket();
    expect(air.falls).toBe(true);
  });
});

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
    under(own);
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
