import { describe, expect, test } from "vitest";
import type { Terrain } from "../map/index";
import type { World } from "../play/world";
import { Eyes, SIGHT } from "./eyes";

const flat: Terrain = { x: 0, y: 0, cell: 1, wide: 0, high: 0, up: new Float32Array(0) };
const hero = {
  ...{ x: 10, y: 20, h: 0, z: 0, v: 0, steps: 0, down: 0 },
  ...{ swims: false, car: null, rides: null },
};
const world = (more: object = {}) =>
  ({
    ...{ hero: { ...hero, ...more }, travels: null, above: 0, between: null },
    vitals: { condition: "up" },
  }) as unknown as World;
/** Somebody at (10, 20) who looks that way on the map, on a screen twice as wide as high. */
function looking(yaw: number, pitch = 0): Eyes {
  const eyes = new Eyes();
  Object.assign(eyes, { yaw, pitch });
  for (let k = 0; k < 60; k++) eyes.follow(world(), flat, 2, 1 / 60, true);
  return eyes;
}
const box = (x: number, y: number, r = 1) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

describe("somebody's own eyes", () => {
  test("what is straight ahead is in the middle, and right of who looks east is south", () => {
    const eyes = looking(0);
    const ahead = eyes.project(30, 20, eyes.z);
    expect(ahead?.[0]).toBeCloseTo(0.5);
    expect(ahead?.[1]).toBeCloseTo(0.5);
    expect(eyes.project(30, 25, eyes.z)?.[0]).toBeGreaterThan(0.5);
    // Higher is further up on the screen.
    expect(eyes.project(30, 20, eyes.z + 2)?.[1]).toBeLessThan(0.5);
    expect(eyes.project(-10, 20, eyes.z)).toBeNull();
  });

  test("leaves out what is behind them, beside them or too far away, and never what they stand in", () => {
    const eyes = looking(0);
    expect(eyes.sees(box(60, 20))).toBe(true);
    expect(eyes.sees(box(-40, 20))).toBe(false);
    expect(eyes.sees(box(12, 90))).toBe(false);
    expect(eyes.sees(box(10 + SIGHT + 5, 20))).toBe(false);
    expect(eyes.sees(box(10, 20, 3))).toBe(true);
    const all = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity };
    expect(eyes.sees(all)).toBe(true);
  });

  test("never leaves out something that is in the picture", () => {
    for (let k = 0; k < 400; k++) {
      const eyes = looking(k * 0.7, Math.sin(k) * 1.3);
      const [x, y] = [10 + Math.cos(k * 2.3) * (k % 90), 20 + Math.sin(k * 2.3) * (k % 90)];
      const at = eyes.project(x, y, 0);
      const shown = at !== null && at.every((v) => v >= 0 && v <= 1);
      if (shown) expect(eyes.sees(box(x, y, 0.5))).toBe(true);
    }
  });

  test("their head turns along with their car, and looks at the road again after a while", () => {
    const vehicle = { family: "saloon", long: 4.5, wide: 1.8, high: 1.5 };
    const car = { x: 10, y: 20, h: 0, dir: 0, vehicle };
    const eyes = new Eyes();
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        eyes.follow(world({ car }), flat, 2, 1 / 60, true);
      }
    };
    go(0.1);
    eyes.turn(1, 0);
    car.dir = 0.5;
    go(0.1);
    expect(eyes.yaw).toBeCloseTo(1.5);
    go(5);
    expect(eyes.yaw).toBeCloseTo(0.5, 1);
  });
});
