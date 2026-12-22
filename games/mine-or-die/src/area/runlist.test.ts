/**
 * The places of a thin run's items on the wire (2C, "Belts on guests"): a guest refuses a bad list,
 * and the owner sends a new serial for every new list, even one that looks like the one before.
 */
import { describe, expect, it } from "vitest";
import { createRig } from "../testing";
import { applyPart, encodeContent } from "./chunk";
import type { ChunkPart } from "./wire";

const base = { b: { "0": ["belt", 0, 1, "p0"], "1": ["belt", 0, 2, "p0"] } };
const part = (rn: unknown): ChunkPart =>
  ({ set: { ...base, rn: { "0": rn } }, bl: "0".repeat(64) }) as unknown as ChunkPart;

describe("a run's list on the wire", () => {
  it("takes a good list and refuses a bad one", () => {
    expect(applyPart(null, part([2, 0, 2, 0, [30, 10], 5]))).not.toBeNull();
    expect(applyPart(null, part([2, 0, 2, 0]))).not.toBeNull();
    for (const bad of [
      [2, 0, 2, 0, [30, 10]], // no serial
      [2, 0, 2, 0, [30, 10], 1024], // serial out of range
      [2, 0, 3, 0, [30, 10], 1], // not as many places as items
      [2, 0, 2, 0, [10, 30], 1], // not front first
      [2, 0, 2, 0, [33, 10], 1], // past the end of two belts (32 ticks)
      [2, 0, 2, 0, [30, -1], 1],
      [2, 0, 2, 0, [30, 10.5], 1],
      [2, 0, 17, 0, Array.from({ length: 17 }, (_, i) => 32 - i), 1], // more than a list may hold
    ]) {
      expect(applyPart(null, part(bad)), JSON.stringify(bad)).toBeNull();
    }
  });

  it("sends a new serial for a new list, and the same chunk while nothing moved", () => {
    const rig = createRig(1);
    for (let x = 48; x < 56; x++) rig.put("belt", x, 70, 0);
    rig.fill(53, 70, [["coal", 1]], 8);
    const streak: Record<string, number> = {};
    const run = () => encodeContent(rig.world, 3, 4, streak).rn[String(6 * 16)];
    const first = run();
    expect(first).toHaveLength(6);
    expect(run()).toEqual(first); // nothing changed: the same list, the same serial
    // The item goes on and another one comes in: the count is the same, the list is news.
    const belt = rig.world.chunks["3,4"]?.belt;
    if (belt) delete belt[String(6 * 16 + 5)];
    rig.fill(50, 70, [["coal", 1]], 4);
    const again = run();
    expect(again?.[2]).toBe(first?.[2]);
    expect(again?.[5]).not.toBe(first?.[5]);
  });
});
