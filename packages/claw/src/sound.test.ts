import { ring } from "@games/stage";
import { expect, it } from "vitest";
import type { Knock } from "./engine";
import { pickHits, VOICE } from "./sound";

const knock = (speed: number, on: Knock["on"] = "toy", kind: number | null = 0): Knock => ({
  ...{ speed, on, kind },
  ...{ x: 0, y: 0, z: 0 },
});
const hard = (kind: number) => kind === 1;

it("hears the loudest few, and knows what was hit", () => {
  const all = [knock(15), knock(60), knock(300), knock(150), knock(200)];
  const heard = pickHits(all, 99, hard);
  expect(heard).toHaveLength(3);
  expect(heard[0]?.loud).toBeGreaterThan(heard[1]?.loud as number);
  expect(pickHits(all, 0, hard)).toEqual([]);
  const what = (k: Knock) => pickHits([k], 9, hard)[0]?.what;
  expect(what(knock(200))).toBe("plush");
  expect(what(knock(200, "floor", 1))).toBe("hard");
  expect(what(knock(200, "glass"))).toBe("glass");
  expect(what(knock(40, "claw"))).toBe("claw");
  expect(what(knock(40, "glass", null))).toBe("claw");
});

it("is more tone than noise: the owner heard static in other sounds", () => {
  for (const tones of Object.values(VOICE)) {
    const all = ring(tones, 44_100);
    const without = ring({ ...tones, tick: [0, 0.001, 1] }, 44_100);
    const noise = all.reduce((sum, v, i) => sum + (v - (without[i] as number)) ** 2, 0);
    expect(noise / all.reduce((sum, v) => sum + v * v, 0)).toBeLessThan(0.05);
  }
});
