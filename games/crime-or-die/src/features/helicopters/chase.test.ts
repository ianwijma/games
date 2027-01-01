/** The helicopter at heat 4 and 5: its light, hiding from it, and shooting it down. What else comes then: `features/police/worse.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { ARMS, numberOfArm } from "../../people/arms";
import { AIR, FORCES, WAR } from "../../play/law";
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
      town.systems.shells.shoots(me, numberOfArm("rocket"), { x, y, h: 0, dir }, 30);
      run(1);
    };
    rocket();
    expect(air.falls).toBe(false);
    expect(air.whole).toBeCloseTo(0.5);
    rocket();
    expect(air.falls).toBe(true);
  });
});
