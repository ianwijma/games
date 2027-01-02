/**
 * The switches of the cheat app, on a real player in an empty street: with Boilerman on nothing knocks them over, and nothing runs out. Each
 * test does the same without it first, so it is red when that stops working.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { lookOfMe } from "../draw/looks";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { ARMS, mostFor, numberOfArm } from "../people/arms";
import { FULL } from "../people/health";
import { inBoiler } from "../play/boiler";
import { PLAIN } from "../play/testspot";
import { sameStreet } from "../play/teststreet";
import type { World } from "../play/world";
import { holdOn } from "../play/world/steering";
import { packSeats, readSeats } from "../room/wire/pose";
import { ENDLESS } from "./cheats";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const street = sameStreet(city);
const named = (name: string) => {
  const found = ENDLESS.find((e) => e.name === name);
  if (!found) throw new Error(`no switch ${name}`);
  return found;
};
const boilerman = named("Boilerman");
/** The same player for every test, so they give it back. */
let last: World | null = null;
afterEach(() => {
  if (last) boilerman.set(last, false);
});
const start = (on: boolean) => {
  const own = street();
  last = own.me;
  boilerman.set(own.me, on);
  return own;
};
type Own = ReturnType<typeof start>;
const isDown = ({ hero }: Own) => hero.down > 0;

describe("Boilerman", () => {
  const blows: readonly [string, (own: Own) => void][] = [
    ["an explosion", ({ me, hero }) => me.blasted(hero.x - 1, hero.y, 12, null)],
    [
      "their own car that explodes",
      (own) => {
        const car = own.seat();
        own.me.blasted(car.x, car.y, 12, car);
      },
    ],
    ["a hard blow", ({ me }) => me.mugged(95, 8, 0, "friend")],
    ["a car", ({ me }) => me.fling(1, 0, 20, 1)],
    ["a push", ({ me }) => me.knock(5, 5)],
    [
      "a long way down",
      (own) => {
        Object.assign(own.hero, { z: 12, vz: 0 });
        own.run(1.7);
      },
    ],
    [
      "a crash",
      (own) => {
        const car = own.seat();
        own.me.hardest = 40;
        holdOn(own.me, car, 20, 0);
      },
    ],
  ];
  test.each(blows)("%s does not knock them over", (_, does) => {
    const weak = start(false);
    does(weak);
    expect(isDown(weak)).toBe(true);

    const strong = start(true);
    does(strong);
    expect(isDown(strong)).toBe(false);
    expect(strong.hero).toMatchObject({ vx: 0, vy: 0, z: 0 });
    expect(strong.me.vitals).toMatchObject({ health: FULL, armour: FULL, condition: "up" });
  });

  test("a blast in a shop does not either", () => {
    for (const on of [false, true]) {
      const own = start(on);
      vi.spyOn(own.me, "shop", "get").mockReturnValue(7);
      vi.spyOn(own.me, "company", "get").mockReturnValue(null);
      const was = own.me.inside;
      Object.assign(own.me, { inside: { unit: {} } });
      own.me.blasted(own.hero.x - 1, own.hero.y, 7, null, 7);
      Object.assign(own.me, { inside: was });
      expect(isDown(own), `${on}`).toBe(!on);
    }
  });

  test("a hundred explosions later they are as good as new", () => {
    const { me, hero } = start(true);
    for (let k = 0; k < 100; k++) me.blasted(hero.x - 0.5, hero.y, 18, null);
    expect(me.vitals).toMatchObject({ health: FULL, armour: FULL, condition: "up" });
  });

  test("fills every gun they have", () => {
    const { me, town } = start(false);
    const pistol = numberOfArm("pistol");
    me.fight.wear(ARMS.map((_, n) => (n === pistol ? 1 : -1)));
    boilerman.set(me, true);
    expect(me.fight.bullets[pistol]).toBe(mostFor(pistol, town.carry));
    expect(me.fight.endless).toBe(true);
  });

  test("puts them in the suit, and others hear of it", () => {
    for (const on of [false, true]) {
      const { me } = start(on);
      expect(lookOfMe(me).head === "boiler", `${on}`).toBe(on);
      const pose = {
        ...{ x: 1, y: 2, h: 0, z: 0, dir: 0, v: 0, shop: 0, burns: false },
        state: "stand",
        ...{ sprays: false, helmet: true, health: 100, armour: 100, left: 0, arm: 0 },
        ...{ blows: 0, sound: 0, car: 0, cash: true, flashy: false },
      } as const;
      const sent = inBoiler(me) ? { ...pose, boiler: true as const } : pose;
      const [seen] = readSeats(packSeats([sent]));
      expect(seen).toMatchObject({ helmet: true, cash: true, burns: false });
      expect(seen?.boiler === true).toBe(on);
    }
  });

  test("is four switches in one, and is off as soon as one of them is", () => {
    const { me } = start(true);
    const four = ["Endless bullets", "Endless health", "Endless armour", "Never knocked over"];
    const on = () => four.filter((name) => named(name).is(me));
    expect(on()).toEqual(four);
    expect(named("Nitro everything").is(me)).toBe(false);
    named("Endless armour").set(me, false);
    expect(boilerman.is(me)).toBe(false);
    expect(on().length).toBe(3);
    boilerman.set(me, false);
    expect(on()).toEqual([]);
  });
});
