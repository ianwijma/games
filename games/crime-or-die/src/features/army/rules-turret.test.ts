/**
 * The gun of a tank of the army, one look at a time: how it turns, when it holds still, and where its shell goes. It asks three things of the
 * police: what time it is, a throw of the dice, and to fire. So there is no city here, and somebody can stand exactly where it just counts.
 */
import { expect, test } from "vitest";
import { CANNON } from "../../play/army";
import type { Guest } from "../../play/guest";
import type { Headquarters } from "../../play/headquarters";
import type { Loose } from "../../play/loose";
import { TICK } from "../../play/patroltick";
import { HOLDS, RELOADS, Turret } from "./rules-turret";

type Spot = { x: number; y: number };
const WHO = { name: "who they are after" } as unknown as Guest;
const OTHER = { name: "somebody else" } as unknown as Guest;

/** A tank at 500, 300 that looks to the east, and what it fired. `throws`: what the dice say. */
function tank({ dir = 0, h = 0, throws = 0.5 } = {}) {
  const fired: unknown[][] = [];
  let asked = 0;
  const police = {
    now: 100,
    dice: () => {
      asked++;
      return throws;
    },
    town: { bombards: (...all: unknown[]) => void fired.push(all) },
  };
  const turret = new Turret(police as unknown as Headquarters);
  const car = { x: 500, y: 300, h, dir } as Loose;
  /** So many looks. The clock goes first, as in the game. */
  const looks = (many: number, who: Guest | null, goal: Spot | null, last?: Spot | null) => {
    for (let k = 0; k < many; k++) {
      police.now += TICK;
      turret.tick(car, who, goal, last);
    }
  };
  /** After how many looks something is so. */
  const until = (isSo: () => boolean, goal: Spot, who = WHO) => {
    for (let k = 0; k < 200; k++) {
      if (isSo()) return k;
      looks(1, who, goal);
    }
    return Number.POSITIVE_INFINITY;
  };
  return { car, fired, looks, until, dice: () => asked };
}
/** So many metres from the tank, in a direction. */
const away = (far: number, dir = 0): Spot => ({
  x: 500 + Math.cos(dir) * far,
  y: 300 + Math.sin(dir) * far,
});
const LOADED = 2;

test("it turns a tenth of a radian in every look, the short way round, and stops where they are", () => {
  const { car, looks } = tank();
  looks(1, WHO, away(20, 1));
  expect(car.arm).toBeCloseTo(0.1, 9);
  looks(4, WHO, away(20, 1));
  expect(car.arm).toBeCloseTo(0.5, 9);
  looks(6, WHO, away(20, 1));
  expect(car.arm).toBeCloseTo(1, 9);
  const other = tank({ dir: 3 });
  other.looks(2, WHO, away(20, -3));
  expect(other.car.arm).toBeCloseTo(0.2, 9);
  const left = tank();
  left.looks(3, WHO, away(20, -1));
  expect(left.car.arm).toBeCloseTo(-0.3, 9);
});

test("who it does not see it waits for where they were last, and with nobody to wait for it goes back to the front", () => {
  const { car, looks, fired } = tank({ dir: 0.4 });
  looks(30, null, null, away(20, 1.4));
  expect(car.arm).toBeCloseTo(1, 9);
  expect([car.locks, fired]).toEqual([false, []]);
  // Where they are goes before where they were.
  looks(3, WHO, away(20, 0.4), away(20, 3));
  expect(car.arm).toBeCloseTo(0.7, 9);
  looks(20, null, null, null);
  expect(car.arm).toBeCloseTo(0, 9);
  looks(5, null, null, away(20, 0.7));
  looks(20, null, null);
  expect(car.arm).toBeCloseTo(0, 9);
});

test("a new one is loaded after a third of the time, and then it holds still before it fires", () => {
  const { car, fired, until } = tank();
  const goal = away(20);
  const locked = until(() => car.locks === true, goal) * TICK;
  expect(locked).toBeGreaterThanOrEqual(RELOADS / 3 - 1e-9);
  expect(locked).toBeLessThan(RELOADS / 3 + 2 * TICK);
  const shot = until(() => fired.length > 0, goal) * TICK;
  expect(shot).toBeGreaterThanOrEqual(HOLDS - 1e-9);
  expect(shot).toBeLessThan(HOLDS + 2 * TICK);
  expect(car.locks).toBe(false);
});

test("the shell goes to where they were when it held still, out of the end of the barrel, for the one it was for", () => {
  const { car, fired, looks, until } = tank({ dir: 0.3, h: 2 });
  const goal = away(24, 1.1);
  until(() => car.locks === true, goal);
  const { arm } = car;
  // They run, and somebody else comes closer. It is too late for that.
  looks(12, OTHER, away(12, -1));
  const [who, number, from, far, own] = fired[0] as [
    Guest,
    number,
    Spot & { dir: number },
    number,
    Loose,
  ];
  expect([who === WHO, number, own === car]).toEqual([true, CANNON, true]);
  expect(from.dir).toBeCloseTo(0.3 + (arm ?? 0), 9);
  expect(from.dir).toBeCloseTo(1.1, 1);
  expect(from).toMatchObject({ h: 2 });
  expect(Math.hypot(from.x - 500, from.y - 300)).toBeCloseTo(5, 9);
  expect(Math.atan2(from.y - 300, from.x - 500)).toBeCloseTo(from.dir, 9);
  // One metre past the spot where they were.
  expect(far).toBeCloseTo(24 + 1 - 5, 9);
  expect(fired).toHaveLength(1);
});

test("while it holds still its turret does not turn, whoever it sees", () => {
  const { car, looks, until } = tank();
  until(() => car.locks === true, away(20));
  const { arm } = car;
  looks(5, WHO, away(20, 2));
  expect([car.arm, car.locks]).toEqual([arm, true]);
  // Nor when it sees nobody any more: the shell comes all the same.
  looks(1, null, null);
  expect([car.arm, car.locks]).toEqual([arm, true]);
});

test("nobody who is right beside it, or too far away", () => {
  const holds = (far: number) => {
    const { car, looks } = tank();
    looks(LOADED / TICK, WHO, away(far));
    return car.locks;
  };
  expect([7.9, 8.1, 39.9, 40.1].map(holds)).toEqual([false, true, true, false]);
  // Close by, the shell still goes a few metres.
  const { fired, until } = tank();
  until(() => fired.length > 0, away(8.1));
  expect(fired[0]?.[3]).toBeCloseTo(4.1, 9);
});

test("it holds still only when the barrel points at them, and when there is somebody to shoot at", () => {
  /** Loaded, with its barrel to the front. Then they are so many radians to the side of where it can turn to in one look. */
  const holds = (off: number, who: Guest | null = WHO) => {
    const { car, looks } = tank();
    looks(LOADED / TICK, null, null);
    looks(1, who, away(20, 0.1 + off));
    return car.locks;
  };
  expect([0, 0.039, 0.041].map((off) => holds(off))).toEqual([true, true, false]);
  expect([0, 0.039, 0.041].map((off) => holds(-0.2 - off))).toEqual([true, true, false]);
  expect(holds(0, null)).toBe(false);
  // It knows who they are after, and only where that one was.
  const { car, looks } = tank();
  looks(LOADED / TICK + 5, WHO, null, away(20));
  expect(car.locks).toBe(false);
});

test("the next shell comes after the dice say so, and that is one throw", () => {
  const gap = (throws: number) => {
    const { fired, until, dice } = tank({ throws });
    const goal = away(20);
    until(() => fired.length > 0, goal);
    const between = until(() => fired.length > 1, goal) * TICK;
    expect(dice()).toBe(2);
    return between;
  };
  const near = (at: number, seconds: number) => {
    expect(at).toBeGreaterThanOrEqual(seconds - 1e-9);
    expect(at).toBeLessThan(seconds + 3 * TICK);
  };
  near(gap(0), RELOADS * 0.9 + HOLDS);
  near(gap(1), RELOADS * 1.2 + HOLDS);
});
