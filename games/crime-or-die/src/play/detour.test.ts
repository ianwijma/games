/** Somebody on foot walks round the cars in between, and does not stand against the door. */
import { describe, expect, test } from "vitest";
import { crosses, detour } from "./detour";

const R = 0.35;
const car = (x: number, y: number, dir = 0, long = 4.6) => ({ x, y, dir, long, wide: 1.9 });
type Car = ReturnType<typeof car>;
/** Walks there corner by corner, and gives back how far that was. Never through a car. */
function walks(from: { x: number; y: number }, to: { x: number; y: number }, cars: Car[]): number {
  let [at, far] = [from, 0];
  for (let k = 0; k < 12; k++) {
    const next = detour(at, to, cars, R);
    const goal = next ?? to;
    if (!next && cars.some((c) => crosses(c, at, to, R - 0.05))) return Number.POSITIVE_INFINITY;
    for (const c of cars) expect(crosses(c, at, goal, R - 0.06)).toBe(false);
    far += Math.hypot(goal.x - at.x, goal.y - at.y);
    at = goal;
    if (!next) return far;
  }
  return Number.POSITIVE_INFINITY;
}

describe("round the cars", () => {
  test("nothing in between: straight on", () => {
    expect(detour({ x: 0, y: 0 }, { x: 0, y: 9 }, [car(6, 4)], R)).toBeNull();
    // Along the side of a car is not through it.
    expect(detour({ x: -4, y: 1.3 }, { x: 4, y: 1.3 }, [car(0, 0)], R)).toBeNull();
  });
  test("to the other side of one car, the shortest way", () => {
    const [from, to] = [
      { x: 1, y: -1.3 },
      { x: 1, y: 1.3 },
    ];
    // Round the end that is closest: 1.7 there, 2.7 across and 1.7 back.
    expect(detour(from, to, [car(0, 0)], R)?.x).toBeGreaterThan(2.3);
    const far = walks(from, to, [car(0, 0)]);
    expect(far).toBeGreaterThan(5.5);
    expect(far).toBeLessThan(6.8);
  });
  test("a row of cars against each other is one long wall", () => {
    const row = [car(0, 0), car(4.6, 0), car(9.2, 0)];
    const far = walks({ x: 3.4, y: -1.3 }, { x: 3.4, y: 1.3 }, row);
    expect(far).toBeGreaterThan(12);
    expect(far).toBeLessThan(18);
  });
  test("cars that stand slanted", () => {
    const some = [car(0, 0, 0.7), car(5, 1, 2.1), car(1, 5, -0.4)];
    const spots = [
      { x: -3, y: -3 },
      { x: 7, y: 6 },
      { x: 3, y: 3 },
    ];
    for (const from of spots) {
      for (const to of spots) expect(walks(from, to, some)).toBeLessThan(25);
    }
  });
  test("a corner where they cannot stand is no way", () => {
    const [from, to] = [
      { x: 1, y: -1.3 },
      { x: 1, y: 1.3 },
    ];
    // A wall stands at the front of it, so round the back.
    const next = detour(from, to, [car(0, 0)], R, (x) => x < 2);
    expect(next?.x).toBeLessThan(-2.3);
    expect(detour(from, to, [car(0, 0)], R, () => false)).toBeNull();
  });
});
