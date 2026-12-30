import { describe, expect, it } from "vitest";
import { DICE_VOICES, heardOf } from "./sound";

const RATE = 48000;
/** How loud it is around this moment. */
const loudAt = (s: Float32Array, seconds: number) => {
  const from = Math.round(seconds * RATE);
  const part = s.subarray(from, from + 120);
  return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
};
/** How often it goes through zero, as a pitch: high for a clack, low for a thump. */
const pitchOf = (s: Float32Array) => {
  const part = s.subarray(0, Math.round(0.02 * RATE));
  let times = 0;
  for (let i = 1; i < part.length; i++) {
    if ((part[i] as number) > 0 !== (part[i - 1] as number) > 0) times++;
  }
  return times / 2 / (part.length / RATE);
};

describe("the sound of dice", () => {
  it("is a short hit that begins softly and dies out", () => {
    for (const [what, make] of Object.entries(DICE_VOICES)) {
      const s = make(RATE, 1);
      expect(s[0], what).toBeCloseTo(0, 5);
      expect(Math.max(...s.map(Math.abs))).toBeGreaterThan(0.6);
      expect(Math.max(...s.map(Math.abs))).toBeLessThanOrEqual(0.9);
      expect(loudAt(s, s.length / RATE - 0.004)).toBeLessThan(0.02);
    }
  });

  it("clacks on a die, and thumps on cloth and on rubber", () => {
    const [cloth, wall, die] = [DICE_VOICES.cloth, DICE_VOICES.wall, DICE_VOICES.die].map((make) =>
      pitchOf(make(RATE, 2)),
    ) as [number, number, number];
    expect(die).toBeGreaterThan(1800);
    expect(die).toBeLessThan(5000);
    expect(cloth).toBeLessThan(die / 2);
    expect(wall).toBeLessThan(die / 2);
    // 20 decibel softer after 22 milliseconds, as a real one.
    const s = DICE_VOICES.die(RATE, 3);
    expect(loudAt(s, 0.022)).toBeLessThan(loudAt(s, 0.001) * 0.16);
  });

  it("is another one for another seed, and the same for the same", () => {
    expect(DICE_VOICES.die(RATE, 4)).toEqual(DICE_VOICES.die(RATE, 4));
    expect(DICE_VOICES.die(RATE, 4)).not.toEqual(DICE_VOICES.die(RATE, 5));
  });

  it("is louder when it is harder, and the loudest comes first", () => {
    const hit = (hard: number) => ({ at: 0, hard, x: 3, against: "cloth" as const });
    const heard = heardOf([hit(20), hit(300), hit(90)]);
    expect(heard.map((h) => h.loud)).toEqual([...heard.map((h) => h.loud)].sort((a, b) => b - a));
    expect(heard[0]?.loud).toBeLessThanOrEqual(1);
    expect(heard[2]?.loud).toBeLessThan(0.2);
  });
});
