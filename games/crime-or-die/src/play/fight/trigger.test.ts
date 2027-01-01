/**
 * The button: when a blow or a shot begins that somebody asks for, and which way it goes. A tap, holding it, barrels that first have to turn,
 * something that goes when they let go, and the cannon of a tank. On paper: `testfight.ts`. What it does where it lands: the files beside this.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { type ArmId, numberOfArm } from "../../people/arms";
import { only, paperFighter } from "../testfight";
import type { Wish } from "../world";

const near = (n: number) => expect.closeTo(n, 6);
type On = ReturnType<typeof paperFighter>;
/** In which of so many steps a blow begins, when they ask this in each of them. */
const begins = ({ fight, step }: On, many: number, wish: (k: number) => Partial<Wish>) => {
  const all: number[] = [];
  for (let k = 1; k <= many; k++) {
    const { blows } = fight;
    step(wish(k));
    if (fight.blows !== blows) all.push(k);
  }
  return all;
};

describe("hitting and shooting", () => {
  test("as long as they hold it, one after the other", () => {
    const on = paperFighter();
    on.holds("smg");
    expect(begins(on, 20, () => ({ fire: true }))).toEqual([1, 7, 13, 19]);
    on.fight.take(0);
    Object.assign(on.fight, { rests: 0 });
    expect(begins(on, 50, () => ({ fire: true }))).toEqual([1, 23, 45]);
    expect(begins(on, 50, () => ({}))).toEqual([]);
  });

  test("a tap is one, also when it came a bit too soon. When it came much too soon it is none", () => {
    const on = paperFighter();
    on.holds("pistol");
    expect(begins(on, 60, (k) => ({ tap: k === 1 }))).toEqual([1]);
    // While the first one still has to end: then it waits for that.
    expect(begins(on, 60, (k) => ({ tap: k === 1 || k === 2 }))).toEqual([1, 18]);
    on.holds("sniper");
    expect(begins(on, 120, (k) => ({ tap: k === 1 || k === 2 }))).toEqual([1]);
    // It counts for 0.35 seconds: 21 steps with the one in which it came.
    const waits = (rests: number) => {
      Object.assign(on.fight, { rests });
      return begins(on, 60, (k) => ({ tap: k === 1 })).length;
    };
    expect([waits(20.5 * STEP), waits(23.5 * STEP)]).toEqual([1, 0]);
  });

  test("a tap goes where they aimed then, and what they hold where they aim now", () => {
    const on = paperFighter();
    on.holds("pistol");
    on.step({ tap: true, aim: 1, exact: true });
    expect(on.fight.blow?.dir).toBe(1);
    on.step({ tap: true, aim: 2, exact: true });
    begins(on, 20, () => ({}));
    expect([on.fight.blows, on.fight.blow?.dir]).toEqual([2, 2]);
    on.holds("pistol");
    on.step({ fire: true, aim: -1, exact: true });
    expect(on.fight.blow?.dir).toBe(-1);
  });

  test("with nothing left in it, it clicks, and not in every step. That is no blow", () => {
    const on = paperFighter();
    const { fight } = on;
    on.holds("smg", 0);
    const clicks: number[] = [];
    for (let k = 1; k <= 45; k++) {
      const was = fight.clicks;
      on.step({ fire: true });
      if (fight.clicks !== was) clicks.push(k);
    }
    expect([clicks, fight.blows, fight.left]).toEqual([[1, 23, 45], 0, 0]);
  });

  test("the barrels of a minigun turn for half a second first, and slow down faster than that", () => {
    const on = paperFighter();
    const { fight } = on;
    on.holds("minigun");
    const [first = 0, second = 0] = begins(on, 60, () => ({ fire: true }));
    expect(first).toBeGreaterThanOrEqual(33);
    expect(first).toBeLessThanOrEqual(34);
    expect([second - first, fight.spun]).toEqual([4, 0.55]);
    on.step();
    expect(fight.spun).toBeCloseTo(0.55 - STEP * 1.5, 9);
    begins(on, 30, () => ({}));
    expect(fight.spun).toBe(0);
    // A tap turns them just long enough for one.
    expect(begins(on, 90, (k) => ({ tap: k === 1 }))).toHaveLength(1);
    // Nothing in it: it does not have to turn for that.
    on.holds("minigun", 0);
    const { clicks } = fight;
    on.step({ fire: true });
    expect(fight.clicks).toBe(clicks + 1);
  });

  test("whoever drives does not shoot with the handbrake on. Whoever rides along does", () => {
    const shoots = (as: "car" | "rides", hand: boolean) => {
      const on = paperFighter();
      on.holds("smg");
      on.sits("own", as);
      return begins(on, 3, () => ({ fire: true, aim: 1, exact: true, hand })).length;
    };
    expect([shoots("car", false), shoots("car", true), shoots("rides", true)]).toEqual([1, 0, 1]);
  });

  test("one hand after the other, and after 255 blows it begins at 0 again", () => {
    const on = paperFighter();
    const { fight } = on;
    const sides = Array.from({ length: 3 }, () => {
      Object.assign(fight, { rests: 0 });
      on.step({ fire: true });
      return [fight.blows, fight.blow?.side];
    });
    expect(sides).toEqual([
      [1, 1],
      [2, -1],
      [3, 1],
    ]);
    Object.assign(fight, { rests: 0, blows: 255 });
    on.step({ fire: true });
    expect([fight.blows, fight.blow?.side]).toEqual([0, -1]);
  });

  test("a blow lands once, a moment after it began, and where they aim by then", () => {
    const on = paperFighter();
    const { fight, walker, heard } = on;
    fight.take(1);
    Object.assign(fight, { rests: 0 });
    walker("east", 1.2, 0);
    walker("north", 0, 1.2);
    on.step({ fire: true, aim: 0, exact: true });
    const landed = (many: number, aim: number) => {
      for (let k = 0; k < many; k++) on.step({ aim, exact: true });
      return heard("punch").map(([, who]) => who);
    };
    // A bat takes 0.2 seconds.
    expect([landed(12, Math.PI / 2), landed(1, Math.PI / 2), landed(20, 0)]).toEqual([
      ...[[], ["north"], []],
    ]);
    // After 0.6 seconds there is nothing of it any more.
    expect([fight.blow !== null, landed(5, 0), fight.blow]).toEqual([true, [], null]);
  });

  test("they look that way while they hit, and while they aim a gun", () => {
    const on = paperFighter();
    const { hero, fight } = on;
    on.step({ fire: true, aim: 2, exact: true });
    expect([hero.dx, hero.dy]).toEqual([near(Math.cos(2)), near(Math.sin(2))]);
    // With fists they aim at nothing.
    expect([fight.aims, fight.watch]).toEqual([null, null]);
    on.holds("smg");
    on.step({ aim: -1, exact: true });
    expect([hero.dx, hero.dy, fight.aims]).toEqual([near(Math.cos(1)), near(-Math.sin(1)), -1]);
    on.step();
    expect([fight.aims, hero.dy]).toEqual([null, near(-Math.sin(1))]);
  });

  test("the camera looks that way for a moment longer: 0.35 seconds", () => {
    const on = paperFighter();
    on.holds("smg");
    on.step({ aim: 1, exact: true });
    expect(on.fight.watch).toEqual({ dir: 1, reach: 22 });
    begins(on, 20, () => ({}));
    expect(on.fight.watch).toEqual({ dir: 1, reach: 22 });
    begins(on, 2, () => ({}));
    expect(on.fight.watch).toBeNull();
  });

  test("out of a car they lean that way as long as they look there, and without a gun never", () => {
    const on = paperFighter();
    const { fight, hero } = on;
    on.holds("smg");
    on.step({ aim: 1, exact: true });
    expect(fight.leans).toBeNull();
    on.sits("own");
    expect(fight.leans).toBe(1);
    on.step({ aim: 2, exact: true });
    on.step();
    expect([fight.leans, hero.dx]).toEqual([2, near(Math.cos(2))]);
    on.step({ fire: true, aim: 3, exact: true });
    on.step({ aim: null });
    // What they shoot goes before where they look.
    expect(fight.leans).toBe(3);
    begins(on, 40, () => ({}));
    expect(fight.leans).toBeNull();
    fight.wear(only({}));
    on.step({ aim: 1 });
    expect(fight.leans).toBeNull();
  });
});

describe("something to throw", () => {
  const start = (id: ArmId = "grenade") => {
    const on = paperFighter();
    on.holds(id);
    /** How far each one went that they threw since the last time, and which way. */
    const thrown = () =>
      on.heard("launch").map(([, , arm, from, far]) => {
        return [arm, (from as { dir: number }).dir, far];
      });
    return { ...on, thrown };
  };

  test("goes when they let go, and not before. Until then they can aim elsewhere", () => {
    const { fight, step, thrown, heard } = start();
    for (const aim of [1, 2]) step({ fire: true, aim, exact: true, far: 5 + aim });
    for (let k = 0; k < 90; k++) step({ fire: true, aim: 2, exact: true, far: 7 });
    expect([fight.winds, fight.aims, fight.blow, fight.blows]).toEqual([
      ...[{ dir: 2, far: 7 }, 2, null, 0],
    ]);
    step({ aim: 0.5, exact: true, far: 9 });
    expect([fight.winds, fight.blows, fight.blow?.far]).toEqual([null, 1, 7]);
    expect(heard("launch")).toEqual([]);
    // It leaves their hand 0.14 seconds later, and does not turn with them any more.
    for (let k = 0; k < 9; k++) step({ aim: 0.5, exact: true, far: 9 });
    expect(thrown()).toEqual([[numberOfArm("grenade"), 2, 7]]);
    for (let k = 0; k < 90; k++) step();
    expect([thrown(), fight.blows, fight.left]).toEqual([[], 1, 19]);
  });

  test("they can change their mind", () => {
    const { fight, step } = start();
    step({ fire: true, aim: 1, exact: true, far: 5 });
    step({ off: true, fire: true });
    expect([fight.winds, fight.aims]).toEqual([null, null]);
    for (let k = 0; k < 60; k++) step();
    expect(fight.blows).toBe(0);
  });

  test("whoever lets go too soon does not have to do that again", () => {
    const { fight, step } = start();
    Object.assign(fight, { rests: 10.5 * STEP });
    step({ fire: true, aim: 1, exact: true, far: 5 });
    for (let k = 0; k < 9; k++) step();
    expect([fight.blows, fight.winds]).toEqual([0, { dir: 1, far: 5 }]);
    step();
    expect([fight.blows, fight.winds, fight.blow?.far]).toEqual([1, null, 5]);
  });

  test("how far: as the mouse says, as far as the thumb is out, or to who is in front of them", () => {
    const far = (wish: Partial<Wish>, puts: (on: On) => void = () => {}) => {
      const on = start();
      puts(on);
      on.step({ fire: true, ...wish });
      return on.fight.winds?.far;
    };
    expect(far({ aim: 1, exact: true, far: 4 })).toBe(4);
    // Without a distance it goes as far as it goes.
    expect(far({ aim: 1, exact: true })).toBe(16);
    expect([far({ aim: 1, out: 0 }), far({ aim: 1, out: 0.5 }), far({ aim: 1, out: 1 })]).toEqual([
      ...[2, 9, 16],
    ]);
    // Nobody there: a bit more than half.
    expect(far({ aim: 0 })).toBeCloseTo(9.6, 9);
    const two = ({ walker }: On) => [walker("far", 12, 0), walker("close", 5, 0)];
    expect(far({ aim: 0 }, two)).toBe(5);
    expect(far({ aim: 0 }, ({ walker }) => walker("w", 1.9, 0))).toBeCloseTo(9.6, 9);
    const aside = (off: number) => (on: On) => on.walker("w", 8 * Math.cos(off), 8 * Math.sin(off));
    expect([far({ aim: 0 }, aside(0.29)), far({ aim: 0 }, aside(0.31))]).toEqual([
      ...[near(8), near(9.6)],
    ]);
    expect(far({ aim: 0, out: 1 }, two)).toBe(16);
  });

  test("without aiming it goes to who is in front of them, or straight on", () => {
    const { fight, step, hero } = start();
    Object.assign(hero, { dx: 0, dy: -1 });
    step({ fire: true });
    expect(fight.winds).toEqual({ dir: near(-Math.PI / 2), far: near(9.6) });
  });

  test("with nothing left to throw it clicks, and they hold nothing back", () => {
    const on = paperFighter();
    on.holds("grenade", 0);
    for (let k = 0; k < 24; k++) on.step({ fire: true, aim: 1 });
    expect([on.fight.clicks, on.fight.winds, on.fight.blows]).toEqual([2, null, 0]);
  });

  test("at the wheel with the handbrake on they let go of it without throwing", () => {
    const { fight, step, sits } = start();
    sits("own");
    step({ fire: true, aim: 1, exact: true, far: 5 });
    expect(fight.winds).not.toBeNull();
    step({ fire: true, aim: 1, exact: true, far: 5, hand: true });
    step();
    expect([fight.winds, fight.blows]).toEqual([null, 0]);
  });
});

describe("the cannon of a tank", () => {
  const start = (arm = 0) => {
    const on = paperFighter();
    const tank = on.sits("tank", "car", { vehicle: { name: "army-tank" }, dir: 0.5, arm });
    on.step();
    on.heard();
    return { ...on, tank };
  };

  test("its turret turns to where they aim, 2.4 radians a second, and it only fires once it points there", () => {
    const on = start();
    const { fight, tank } = on;
    on.step({ aim: 1.5, exact: true, fire: true });
    expect([tank.arm, fight.aims]).toEqual([near(0.04), near(0.54)]);
    // Within 0.05 of that it is close enough: 24 steps of 0.04, with the one before.
    expect(begins(on, 40, () => ({ aim: 1.5, exact: true, fire: true }))).toEqual([23]);
    expect(tank.arm).toBeCloseTo(1, 6);
    expect(on.heard("launch").map(([, who, arm, from]) => [who, arm, from])).toEqual([
      ["me", numberOfArm("cannon"), expect.objectContaining({ dir: near(0.5 + 0.96) })],
    ]);
  });

  test("without aiming the turret stays, and a shell goes where it points", () => {
    const on = start(0.3);
    on.step({ fire: true });
    expect([on.fight.blow?.dir, on.fight.aims, on.tank.arm]).toEqual([near(0.8), null, near(0.3)]);
    expect(on.heard("launch")).toHaveLength(1);
    // Once, and the next one after 2.4 seconds.
    expect(begins(on, 200, () => ({ fire: true }))).toEqual([145]);
  });

  test("a tap waits until it points there: 1.6 seconds, and then it is forgotten", () => {
    const taps = (aim: number) => {
      const on = start();
      const all = begins(on, 200, (k) => ({ ...(k === 1 && { tap: true, aim, exact: true }) }));
      return [all.length, on.tank.arm];
    };
    expect(taps(1.5)).toEqual([1, near(0.96)]);
    const [many, arm = 0] = taps(0.5 + Math.PI);
    expect(many).toBe(1);
    expect(Math.abs(arm)).toBeGreaterThan(3);
    const late = start();
    Object.assign(late.fight, { rests: 1.7 });
    expect(begins(late, 200, (k) => ({ tap: k === 1 }))).toEqual([]);
    Object.assign(late.fight, { rests: 1.5 });
    expect(begins(late, 200, (k) => ({ tap: k === 1 }))).toHaveLength(1);
  });

  test("not with the handbrake on, and the camera looks along the barrel", () => {
    const on = start();
    expect(begins(on, 10, () => ({ fire: true, aim: 0.5, exact: true, hand: true }))).toEqual([]);
    expect(on.fight.watch).toEqual({ dir: near(0.5), reach: 46 });
  });

  test("a thumb that is a bit off is helped to somebody, and a mouse is not", () => {
    const aims = (exact: boolean) => {
      const on = start(-0.5);
      on.walker("w", 20, 1);
      on.step({ aim: 0, exact });
      return on.fight.aims;
    };
    expect([aims(false), aims(true)]).toEqual([near(0.04), near(0)]);
  });
});

describe("where it goes, when they do not say so any more", () => {
  /** They cannot shoot yet, so the tap has to wait. Meanwhile they look to the east again. */
  const waits = (wish: Partial<Wish>) => {
    const on = paperFighter();
    on.holds("pistol");
    Object.assign(on.fight, { rests: 3.5 * STEP });
    on.step({ tap: true, aim: 2, exact: true });
    for (let k = 0; k < 5 && !on.fight.blow; k++) {
      Object.assign(on.hero, { dx: 1, dy: 0 });
      on.step(wish);
    }
    return on.fight.blow?.dir;
  };

  test("a tap goes where they aimed when it came. Whoever holds it by then shoots straight on", () => {
    expect([waits({}), waits({ fire: true })]).toEqual([2, 0]);
  });

  test("who does not aim is not helped to aim, and neither is a fist", () => {
    const on = paperFighter();
    on.walker("w", 9, 0.5);
    on.holds("smg");
    on.step();
    expect(on.fight.aims).toBeNull();
    const fist = paperFighter();
    fist.walker("w", Math.cos(0.5), Math.sin(0.5));
    fist.step({ fire: true, aim: 0 });
    expect(fist.fight.blow?.dir).toBe(0);
    const tank = paperFighter();
    tank.sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0.1 });
    tank.walker("w", 20, 1);
    tank.step();
    tank.step();
    expect(tank.fight.aims).toBeNull();
  });

  test("only a mouse says how far: a thumb does not", () => {
    const far = (wish: Partial<Wish>) => {
      const on = paperFighter();
      on.holds("grenade");
      on.step({ aim: 1, ...wish });
      return on.fight.sight(1).far;
    };
    expect([far({ exact: true, far: 5 }), far({ far: 5 }), far({ exact: true })]).toEqual([
      5, 16, 16,
    ]);
  });
});

test("a blow is there to see for a moment, also of a gun that is quicker than that", () => {
  const on = paperFighter();
  on.holds("smg");
  on.step({ tap: true });
  let many = 1;
  for (; on.fight.blow && many < 99; many++) on.step();
  // 0.12 seconds, and not the 0.09 from one shot to the next.
  expect(many).toBe(8);
});

test("whoever holds it again before their arm was ready throws nothing yet", () => {
  const on = paperFighter();
  on.holds("grenade");
  Object.assign(on.fight, { rests: 5.5 * STEP });
  const wish = { aim: 1, exact: true, far: 5 };
  on.step({ fire: true, ...wish });
  on.step();
  // They still aim there.
  expect([on.fight.aims, on.fight.sight(1).far]).toEqual([1, 5]);
  for (let k = 0; k < 20; k++) on.step({ fire: true, ...wish });
  expect(on.fight.blows).toBe(0);
  on.step();
  expect(on.fight.blows).toBe(1);
});

test("an empty hand clicks only when they pull", () => {
  const on = paperFighter();
  on.holds("grenade", 0);
  on.step({ aim: 1 });
  expect(on.fight.clicks).toBe(0);
  on.step({ fire: true });
  expect(on.fight.clicks).toBe(1);
});

test("a shell waits for the last bit of the turn, and after 2.4 seconds there is nothing of it any more", () => {
  const on = paperFighter();
  on.sits("tank", "car", { vehicle: { name: "army-tank" }, dir: 0.5, arm: 0 });
  on.step();
  // After eleven steps of 0.04 it is 0.06 off.
  expect(begins(on, 20, () => ({ aim: 1, exact: true, fire: true }))).toEqual([12]);
  begins(on, 130, () => ({}));
  expect(on.fight.blow).not.toBeNull();
  begins(on, 8, () => ({}));
  expect(on.fight.blow).toBeNull();
});

test("out of a car that is a wreck nobody leans", () => {
  const on = paperFighter();
  on.holds("smg");
  const own = on.sits("own");
  on.step({ aim: 1, exact: true });
  expect(on.fight.leans).toBe(1);
  own.damage = 100;
  expect(on.fight.leans).toBeNull();
});

describe("what comes first in a step", () => {
  const tank = () => {
    const on = paperFighter();
    const own = on.sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0 });
    on.step();
    return { ...on, own };
  };

  test("the time to the next shot goes on, also while they can do nothing", () => {
    const on = paperFighter();
    on.holds("smg");
    Object.assign(on.fight, { rests: 0.3 });
    on.hero.swims = true;
    expect(begins(on, 20, () => ({ fire: true }))).toEqual([]);
    on.hero.swims = false;
    expect(begins(on, 1, () => ({ fire: true }))).toEqual([1]);
  });

  test("the turret of a wreck stands still, and its cannon fires nothing", () => {
    const on = tank();
    const wish = { fire: true, aim: 2, exact: true };
    expect(begins(on, 5, () => wish)).toEqual([]);
    on.own.damage = 100;
    const { arm } = on.own;
    expect(begins(on, 100, () => wish)).toEqual([]);
    expect([on.own.arm, arm]).toEqual([arm, near(0.2)]);
  });

  test("a tap in a tank without aiming fires in that same step", () => {
    expect(begins(tank(), 30, (k) => ({ tap: k === 1 }))).toEqual([1]);
  });

  test("a mouse that is not there any more does not say how far any more", () => {
    const on = paperFighter();
    on.holds("grenade");
    on.step({ aim: 1, exact: true, far: 5 });
    expect(on.fight.sight(1).far).toBe(5);
    on.step({ aim: 1 });
    expect(on.fight.sight(1).far).toBe(16);
  });

  test("a tap waits for the weapon that they take meanwhile", () => {
    const on = paperFighter();
    on.holds("pistol");
    Object.assign(on.fight, { rests: 0.1 });
    on.step({ tap: true });
    on.fight.take(numberOfArm("rifle"));
    expect(begins(on, 40, () => ({}))).toHaveLength(1);
    expect(on.fight.arm.id).toBe("rifle");
  });
});

test("two who shoot in the same step each have their own button, bullets and barrels", () => {
  const on = paperFighter();
  const bob = on.fighter("bob", 50, 0);
  on.holds("smg");
  on.holds("minigun", 20, bob);
  for (let k = 0; k < 12; k++) {
    on.step({ fire: true });
    on.step({ fire: k < 2 }, bob);
  }
  expect([on.fight.blows, bob.fight.blows, on.fight.spun, bob.fight.spun]).toEqual([2, 0, 0, 0]);
  expect([on.fight.left, bob.fight.left]).toEqual([18, 20]);
});
