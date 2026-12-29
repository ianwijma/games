import { expect, test } from "vitest";
import type { Noise } from "./motion/move";
import { soundOf } from "./sound";

const ALL: Noise[] = ["pull", "land", "turn", "chip", "felt", "slide", "sweep", "cup", "lift"];
const RATE = 24000;

test.each(ALL)("%s: short, never too loud, and it begins and ends without a tick", (what) => {
  const all = soundOf(what, RATE);
  // Brass that goes up may ring a little longer.
  expect(all.length / RATE).toBeLessThan(what === "lift" ? 1 : 0.75);
  expect(Math.max(...all.map(Math.abs))).toBeCloseTo(0.9, 2);
  expect(all.every(Number.isFinite)).toBe(true);
  expect(Math.abs(all.at(-1) as number)).toBeLessThan(0.001);
  expect(Math.abs(all[0] as number)).toBeLessThan(0.5);
});

test("two cards do not sound exactly alike, and the same one always does", () => {
  expect(soundOf("land", RATE, 1)).toEqual(soundOf("land", RATE, 1));
  expect(soundOf("land", RATE, 1)).not.toEqual(soundOf("land", RATE, 2));
});
