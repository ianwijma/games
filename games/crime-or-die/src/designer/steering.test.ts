/** Which way somebody steers: with their thumb as a wheel, and with keys that point the way (rows 21 and 52). */
import { describe, expect, test } from "vitest";
import {
  type Car,
  drive,
  forwards,
  HANDS_OFF,
  parked,
  STEP,
  type Steering,
  speedOf,
} from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import type { Does } from "../play/keys";
import { DEAD, FULL } from "./pad";
import { pointedAt, steersNow, wheelOf } from "./steering";

describe("a thumb as a wheel with two pedals", () => {
  const at = (dx: number, dy: number) => wheelOf({ dx, dy });

  test("a thumb that rests does nothing, and further out is more", () => {
    expect(at(0, 0)).toEqual({ turn: 0, gas: 0, brake: 0 });
    expect(at(DEAD, -DEAD)).toEqual({ turn: 0, gas: 0, brake: 0 });
    expect(at(FULL * 2, 0)).toMatchObject({ turn: 1, gas: 0, brake: 0 });
    expect(at(-FULL, 0).turn).toBe(-1);
    // A little is very little, or no car goes straight on.
    expect(at(DEAD + (FULL - DEAD) / 4, 0).turn).toBeLessThan(0.15);
  });

  test("up is the gas, down is the brake, and never both", () => {
    expect(at(0, -FULL)).toEqual({ turn: 0, gas: 1, brake: 0 });
    expect(at(0, FULL)).toEqual({ turn: 0, gas: 0, brake: 1 });
    // On its way to a corner it turns, and still has all the gas.
    const corner = at(FULL * 0.75, -FULL * 0.75);
    expect(corner.gas).toBe(1);
    expect(corner.turn).toBeGreaterThan(0.5);
  });
});

describe("keys that point where the car should go", () => {
  const down = (...all: Does[]) => pointedAt(new Set<Does>(all));

  test("eight ways, and none when they say the opposite", () => {
    expect(down()).toBeNull();
    expect(down("up", "down")).toBeNull();
    expect(down("hand", "horn")).toBeNull();
    expect(down("right")).toBe(0);
    // On the map down is further along y, as on the screen.
    expect(down("down")).toBeCloseTo(Math.PI / 2);
    expect(down("up", "left")).toBeCloseTo((-3 * Math.PI) / 4);
    expect(down("up", "left", "right")).toBeCloseTo(-Math.PI / 2);
  });
});

test("as long as nobody chose, it is as it was: a thumb points the way, and keys turn the wheel", () => {
  expect(steersNow("thumb")).toBe("points");
  expect(steersNow("keys")).toBe("turns");
  expect(steersNow("stick")).toBe("turns");
});

test("both ways take a car round a corner, and make it stop and go back", () => {
  const go = (car: Car, seconds: number, wish: Partial<Steering>) => {
    for (let t = 0; t < seconds; t += STEP) drive(car, { ...HANDS_OFF, ...wish }, 1);
  };
  const south = pointedAt(new Set<Does>(["down"])) as number;
  const wheel = parked(vehicleOf("merrow"), 0, 0, 0);
  const points = parked(vehicleOf("merrow"), 0, 0, 0);
  go(wheel, 2, wheelOf({ dx: 0, dy: -FULL }));
  go(points, 2, { push: 1, toward: 0 });
  expect(speedOf(wheel)).toBeCloseTo(speedOf(points), 0);
  // With the wheel it turns for as long as they hold it, and with an arrow until it looks that way.
  for (let t = 0; wheel.dir < Math.PI / 2 && t < 6; t += STEP) {
    go(wheel, STEP / 2, wheelOf({ dx: FULL * 0.7, dy: -FULL * 0.5 }));
  }
  go(points, 6, { push: 1, toward: south });
  expect(wheel.dir).toBeCloseTo(Math.PI / 2, 0);
  expect(points.dir).toBeCloseTo(Math.PI / 2, 1);
  go(wheel, 6, wheelOf({ dx: 0, dy: FULL }));
  expect(forwards(wheel)).toBeLessThan(-1);
});
