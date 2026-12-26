/** Floors drawn as text: reading them, and making them fit. */
import { describe, expect, test } from "vitest";
import { patchesOf, reachable, spotOf, stretch, turned } from "./plan";

const PLAN = [
  "##########",
  "#S..#....#",
  "#S..#....#",
  "#...d....#",
  "#GTGGTGG##",
  "#........#",
  "#........#",
  "###DD#####",
];
const AS_IS = { wide: 10, deep: 8, mirror: true };

describe("a plan", () => {
  test("gets wider and narrower without losing anything", () => {
    for (const wide of [8, 9, 10, 13, 20]) {
      const own = stretch(PLAN, wide, 8, 4);
      expect(own, `${wide} wide`).not.toBeNull();
      if (!own) continue;
      expect(new Set(own.map((line) => line.length))).toEqual(new Set([wide]));
      const all = own.join("");
      for (const c of "TTSSdDD") expect(all).toContain(c);
      expect(all.split("T").length - 1, `${wide} wide`).toBe(2);
      expect(all.split("D").length - 1, `${wide} wide`).toBe(2);
      // The walls round it stay whole.
      expect(own[0]).toBe("#".repeat(wide));
      for (const line of own) expect([line[0], line[wide - 1]]).toEqual(["#", "#"]);
    }
  });

  test("gets deeper at the back only, so the door stays as close to the counter", () => {
    const own = stretch(PLAN, 10, 12, 4) as string[];
    expect(own).toHaveLength(12);
    expect(own.slice(-4)).toEqual(PLAN.slice(-4));
  });

  test("says so when it cannot get that small", () => {
    expect(stretch(PLAN, 4, 8, 4)).toBeNull();
    expect(stretch(PLAN, 10, 3, 4)).toBeNull();
  });

  test("turned twice is the same again", () => {
    expect(turned(turned(PLAN))).toEqual(PLAN);
  });

  test("becomes rectangles in metres, with the street at 0", () => {
    const [box] = patchesOf(PLAN, AS_IS, "S");
    expect(box).toMatchObject({ a0: 1, a1: 2, b0: 5, b1: 7 });
    const [door] = patchesOf(PLAN, AS_IS, "D");
    expect(door).toMatchObject({ a0: 3, a1: 5, b0: 0, b1: 1 });
    // The other way round it is the same room in a mirror.
    const [other] = patchesOf(PLAN, { ...AS_IS, mirror: false }, "D");
    expect(other).toMatchObject({ a0: 5, a1: 7, b0: 0, b1: 1 });
    // In a building that is a bit wider everything is.
    const [wide] = patchesOf(PLAN, { ...AS_IS, wide: 11 }, "D");
    expect(wide?.a0).toBeCloseTo(3.3, 6);
    expect(spotOf(PLAN, AS_IS, 7, 3)).toEqual({ a: 3.5, b: 0.5 });
  });

  test("knows where a customer can come", () => {
    const seen = reachable(PLAN, "D", (c) => c === ".");
    expect(seen.has("5,1")).toBe(true);
    // Behind the counter, and in the vault.
    expect(seen.has("3,6")).toBe(false);
    expect(seen.has("1,2")).toBe(false);
  });
});
