import { describe, expect, test } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import type { Terrain } from "../map/index";
import { BOX, SHIP } from "../play/vessel";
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

  /** In a saloon that is turned over its long side, so many radians. It looks at `dir` on the map. */
  function rolled(roll: number, dir = 0, pitch = 0): Eyes {
    const [y, r] = [dir / 2, roll / 2];
    const q = [
      ...[Math.cos(y) * Math.cos(r), Math.cos(y) * Math.sin(r)],
      ...[Math.sin(y) * Math.sin(r), Math.sin(y) * Math.cos(r)],
    ];
    const car = { x: 10, y: 20, h: 0, dir, vehicle: vehicleOf("merrow"), heft: { q, z: 1.2 } };
    const eyes = new Eyes();
    eyes.follow(world({ car }), flat, 2, 1 / 60, true);
    eyes.turn(0, pitch);
    eyes.follow(world({ car }), flat, 2, 1 / 60, true);
    return eyes;
  }

  test("goes over with their car: on its roof the street is above them", () => {
    const up = rolled(0);
    const over = rolled(Math.PI);
    const street = (eyes: Eyes) => eyes.project(40, 20, 0)?.[1] ?? Number.NaN;
    expect(street(up)).toBeGreaterThan(0.5);
    expect(street(over)).toBeLessThan(0.5);
    expect(over.z).toBeLessThan(up.z);
  });

  test("leaves out nothing that is in the picture of a car that leans, or lies on its side", () => {
    let shown = 0;
    for (let k = 0; k < 600; k++) {
      const eyes = rolled(k * 0.37, k * 0.7, Math.sin(k) * 0.9);
      const [x, y] = [10 + Math.cos(k * 2.3) * (k % 90), 20 + Math.sin(k * 2.3) * (k % 90)];
      const at = eyes.project(x, y, (k % 7) * 2);
      if (!at?.every((v) => v >= 0 && v <= 1)) continue;
      shown++;
      expect(eyes.sees(box(x, y, 0.5))).toBe(true);
    }
    expect(shown).toBeGreaterThan(50);
  });

  test("looks over the side of a boat, and from high up on a container ship", () => {
    const sits = (name: string) => {
      const car = { x: 10, y: 20, h: -2, dir: 0, vehicle: vehicleOf(name), heft: null };
      const eyes = new Eyes();
      eyes.follow(world({ car }), flat, 2, 1 / 60, true);
      return eyes.z;
    };
    expect(sits("splashback")).toBeGreaterThan(1.5);
    expect(sits(SHIP.name)).toBeGreaterThan(SHIP.deck + BOX.high * BOX.most);
  });
});
