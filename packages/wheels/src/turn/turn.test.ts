import { describe, expect, it } from "vitest";
import { aimed, endOf, isStill, nudged, SETTLED, spin, still, tapped, turnedAt } from "./turn";

/** The same numbers in every run. */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}
/** The furthest it goes in 4 ms, over its whole way. */
function biggestStep(it: Parameters<typeof turnedAt>[0], until: number) {
  let [before, most] = [turnedAt(it, 0), 0];
  for (let t = 0; t < until; t += 0.004) {
    const now = turnedAt(it, t);
    most = Math.max(most, Math.abs(now - before));
    before = now;
  }
  return most;
}

describe("a thing that stops on a drawn place", () => {
  const luck = dice(7);
  const all = Array.from({ length: 300 }, (_, n) => {
    const size = n % 2 ? 16 : 12;
    const [from, place] = [Math.floor(luck() * 90), Math.floor(luck() * size)];
    const at = 0.8 + luck() * 1.4;
    return { size, place, at, it: aimed(from, { since: 0, at, place, size, speed: size * 1.65 }) };
  });

  it("ends there, exactly", () => {
    for (const { it, at, size, place } of all) {
      expect(turnedAt(it, at + 5) % size).toBe(place);
      expect(endOf(it)).toBe(turnedAt(it, at + 5));
    }
  });
  it("is on its place at the moment that it locks, so it clicks in and does not jump", () => {
    for (const { it, at } of all) {
      expect(turnedAt(it, at - 1e-6)).toBeCloseTo(endOf(it) as number, 3);
      expect(biggestStep(it, at + 1)).toBeLessThan((it.speed + 14) * 0.004 + 0.02);
    }
  });
  it("bounces less than a quarter of a place, and then stands still", () => {
    for (const { it, at } of all) {
      const end = endOf(it) as number;
      for (let t = at; t < at + SETTLED; t += 0.01) {
        expect(Math.abs(turnedAt(it, t) - end)).toBeLessThan(0.25);
      }
      expect(Math.abs(turnedAt(it, at + SETTLED) - end)).toBeLessThan(0.02);
      expect(isStill(it, at + SETTLED - 0.01)).toBe(false);
      expect(isStill(it, at + SETTLED + 0.01)).toBe(true);
    }
  });
});

describe("a thing that the player stops", () => {
  it("locks on the place that they saw on the line", () => {
    const luck = dice(3);
    for (let n = 0; n < 300; n++) {
      const free = spin(3, 0, 4 + luck() * 16);
      const seen = 0.5 + luck() * 3;
      const now = seen + 0.03 + luck() * 0.05;
      const it = tapped(free, now, seen);
      expect(Number.isInteger(endOf(it))).toBe(true);
      expect(Math.abs((endOf(it) as number) - turnedAt(free, seen))).toBeLessThanOrEqual(0.5);
      expect(turnedAt(it, now)).toBeCloseTo(turnedAt(free, now), 9);
    }
  });
  it("has no end before that", () => {
    expect(endOf(spin(3, 0, 5))).toBeNull();
    expect(endOf(still(4))).toBe(4);
  });
});

it("a nudge is one place, and back is one back", () => {
  for (const way of [1, -1]) {
    const it = nudged(7, way, 1);
    expect(turnedAt(it, 1)).toBe(7);
    expect(turnedAt(it, 3)).toBe(7 + way);
  }
});
