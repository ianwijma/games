/**
 * Two who fight on one street, in the same steps: what one of them has, holds and does is never that of the other. A piece that keeps something for
 * itself, or asks the first of the list, would mix them up. So each of these is played twice: once the first of them does it, and once the second.
 *
 * Every field of `Fight` is in here. On paper: `testfight.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { type ArmId, numberOfArm } from "../../people/arms";
import { only, paperFighter } from "../testfight";
import type { World } from "../world";

const N = numberOfArm;
const near = (n: number) => expect.closeTo(n, 6);
type On = ReturnType<typeof paperFighter>;
type Wish = Parameters<On["step"]>[0];

/** `one` does it, and `other` stands 50 metres away. `x`: where that one stands. */
const both = (name: string, plays: (on: On, one: World, other: World) => void) => {
  test.each(["the first", "the second"])(`${name}: %s of them`, (who) => {
    const on = paperFighter();
    const bob = on.fighter("bob", 50, 0);
    if (who === "the first") plays(on, on.me, bob);
    else plays(on, bob, on.me);
  });
};
const steps = (on: On, who: World, many: number, wish: Wish = {}) => {
  for (let k = 0; k < many; k++) on.step(wish, who);
};
/** A mouse that points that way. */
const mouse = (aim: number, far?: number): Wish => ({ aim, exact: true, ...(far && { far }) });

describe("what they have", () => {
  both("a gun that one of them finds", (_, one, other) => {
    expect(one.fight.give("smg")).toBe(true);
    expect([one.fight.has(N("smg")), other.fight.has(N("smg"))]).toEqual([true, false]);
    expect([one.fight.arm.id, other.fight.arm.id]).toEqual(["smg", "fists"]);
  });

  both("the cheat with which nothing runs out", (on, one, other) => {
    for (const who of [one, other]) on.holds("smg", 20, who);
    one.fight.never(true);
    for (const who of [one, other]) on.step({ fire: true }, who);
    expect([one.fight.left, other.fight.left]).toEqual([450, 19]);
  });

  both("what they used last of a slice", (_, one, other) => {
    for (const { fight } of [one, other]) fight.wear(only({ pistol: 5, revolver: 5, smg: 5 }));
    for (const group of [1, 1, 2]) one.fight.swap(group);
    other.fight.swap(1);
    one.fight.swap(1);
    expect([one.fight.arm.id, other.fight.arm.id]).toEqual(["revolver", "pistol"]);
  });

  both("what each held before the bat comes out in a car", (on, one, other) => {
    for (const [who, id] of [
      [one, "pistol"],
      [other, "rifle"],
    ] as const) {
      who.fight.wear(only({ pistol: 5, rifle: 5, smg: 5 }));
      for (const arm of [id, "bat"] as const) who.fight.take(N(arm));
    }
    for (const who of [one, other]) {
      on.sits("car", "car", {}, who);
      on.step({}, who);
    }
    expect([one.fight.arm.id, other.fight.arm.id]).toEqual(["pistol", "rifle"]);
  });

  both("what each held before they woke up in a gown", (on, one, other) => {
    on.holds("smg", 20, one);
    on.holds("rifle", 20, other);
    const gown = (is: unknown) => {
      for (const who of [one, other]) {
        Object.assign(who, { gown: is });
        on.step({}, who);
      }
    };
    gown("gown");
    expect([one.fight.arm.id, other.fight.arm.id]).toEqual(["fists", "fists"]);
    gown(null);
    expect([one.fight.arm.id, other.fight.arm.id]).toEqual(["smg", "rifle"]);
  });
});

describe("what they do", () => {
  both("a tap that came too soon", (on, one, other) => {
    for (const who of [one, other]) on.holds("pistol", 20, who);
    Object.assign(one.fight, { rests: 3.5 * STEP });
    on.step({ tap: true, ...mouse(2) }, one);
    steps(on, other, 10);
    expect(other.fight.blows).toBe(0);
    steps(on, one, 4);
    expect([one.fight.blows, one.fight.blow?.dir, other.fight.blows]).toEqual([1, 2, 0]);
  });

  both("how long they have to wait, and how far the barrels turn", (on, one, other) => {
    for (const who of [one, other]) on.holds("minigun", 20, who);
    steps(on, one, 20, { fire: true });
    on.step({}, other);
    expect([one.fight.spun > 0.3, other.fight.spun]).toEqual([true, 0]);
    for (const who of [one, other]) on.holds("sniper", 20, who);
    on.step({ fire: true }, one);
    on.step({ fire: true }, other);
    expect([one.fight.blows, other.fight.blows]).toEqual([1, 1]);
  });

  both("the blow of each of them, and how many there were", (on, one, other) => {
    on.holds("bat", 20, one);
    on.step({ fire: true, ...mouse(1) }, one);
    on.step({}, other);
    expect([one.fight.blow?.dir, other.fight.blow]).toEqual([1, null]);
    expect([one.fight.blows, other.fight.blows]).toEqual([1, 0]);
  });

  both("the click of an empty gun", (on, one, other) => {
    on.holds("smg", 0, one);
    on.holds("smg", 5, other);
    for (const who of [one, other]) on.step({ fire: true }, who);
    expect([one.fight.clicks, other.fight.clicks]).toEqual([1, 0]);
  });

  both("where the mouse of each points, and where they aim and look", (on, one, other) => {
    for (const who of [one, other]) on.holds("grenade", 20, who);
    on.step(mouse(1, 5), one);
    on.step(mouse(2, 9), other);
    expect([one.fight.sight(1).far, other.fight.sight(1).far]).toEqual([5, 9]);
    expect([one.fight.aims, other.fight.aims]).toEqual([1, 2]);
    expect([one.fight.watch?.dir, other.fight.watch?.dir]).toEqual([1, 2]);
  });

  both("a grenade that they hold back, and let go of", (on, one, other) => {
    for (const who of [one, other]) on.holds("grenade", 20, who);
    on.step({ fire: true, ...mouse(1, 5) }, one);
    on.step({ fire: true, ...mouse(2, 9) }, other);
    expect([one.fight.winds, other.fight.winds]).toEqual([
      { dir: 1, far: 5 },
      { dir: 2, far: 9 },
    ]);
    // One of them lets go, while their arm is not ready yet. The other goes on holding it.
    for (const { fight } of [one, other]) Object.assign(fight, { rests: 2.5 * STEP });
    on.step({}, one);
    for (let k = 0; k < 9; k++) {
      on.step({ fire: true, ...mouse(2, 9) }, other);
      on.step({}, one);
    }
    expect([one.fight.blows, other.fight.blows]).toEqual([1, 0]);
  });

  both("the bullets that each of them sees", (on, one, other) => {
    on.holds("smg", 20, one);
    steps(on, one, 7, { fire: true, ...mouse(0) });
    on.step({}, other);
    expect([one.fight.traces.length, other.fight.traces.length]).toEqual([2, 0]);
    // The dice of the other begin where theirs begin.
    on.holds("smg", 20, other);
    on.step({ fire: true, ...mouse(0) }, other);
    expect(other.fight.traces[0]?.dir).toBe(one.fight.traces[0]?.dir);
    expect(one.fight.traces[1]?.dir).not.toBe(one.fight.traces[0]?.dir);
  });
});

describe("who is around each of them", () => {
  const fist = (on: On, who: World) => {
    on.holds("fists", 20, who);
    on.step({ fire: true }, who);
    const dir = who.fight.blow?.dir;
    steps(on, who, 10);
    return dir;
  };

  both("a friend of one of them, whom only their page knows", (on, one, other) => {
    const { x } = one.hero;
    on.friend("cas", x + 1, 0.3, {}, one);
    expect([fist(on, one), fist(on, other)]).toEqual([near(Math.atan2(0.3, 1)), 0]);
    expect(on.heard("strike").map(([, who]) => who)).toEqual(["cas"]);
  });

  both("the same out of the window of a shop", (on, one, other) => {
    const shop = on.shop({}, { a: 10, b: 6 }, one);
    const [x, y] = shop.toMap(10, 6);
    other.inside = shop;
    Object.assign(other.hero, { x, y });
    on.friend("cas", ...shop.toMap(10, -3), {}, one);
    const [dx, dy] = shop.wayOnMap(0, -1);
    const way = Math.atan2(dy, dx);
    for (const who of [one, other]) on.holds("smg", 20, who);
    expect([one.fight.sight(way).friend?.id, other.fight.sight(way).friend]).toEqual([
      ...["cas", undefined],
    ]);
  });

  both("who is in the shop that one of them is in", (on, one, other) => {
    const shop = on.shop({ guests: 1 }, {}, one);
    Object.assign(shop.people[0] as object, { a: 31, b: 6.3, down: 0 });
    const [dx, dy] = shop.wayOnMap(1, 0);
    Object.assign(one.hero, { dx, dy });
    on.walker("on the street", other.hero.x + 1, 0.3);
    const [wx, wy] = shop.wayOnMap(1, 0.3);
    expect([fist(on, one), fist(on, other)]).toEqual([
      ...[near(Math.atan2(wy, wx)), near(Math.atan2(0.3, 1))],
    ]);
    expect(on.heard("brawl", "punch").map(([what, , , , , , who]) => [what, who])).toEqual([
      ["brawl", undefined],
      ["punch", false],
    ]);
  });

  both(
    "who drives alone shoots out of the window, and who has a friend does not",
    (on, one, other) => {
      on.friend("cas", 200, 0, {}, one);
      const ids: ArmId[] = ["smg", "rifle"];
      for (const [k, who] of [one, other].entries()) {
        on.holds(ids[k] ?? "smg", 20, who);
        on.sits("car", "car", {}, who);
      }
      expect([one.fight.fromCar, other.fight.fromCar]).toEqual([false, true]);
      expect([one.fight.ready, other.fight.ready]).toEqual([false, true]);
    },
  );

  both("a tank that only one of them drives", (on, one, other) => {
    on.sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0 }, one);
    for (const who of [one, other]) on.step({}, who);
    expect([one.fight.arm.id, other.fight.arm.id]).toEqual(["cannon", "fists"]);
    expect([one.fight.tank !== null, other.fight.tank]).toEqual([true, null]);
  });
});
