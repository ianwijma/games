/** The map size field (2C, d149, d260): a multiple of 16 from 64 to 65,536. */
import { describe, expect, it } from "vitest";
import { game } from "./game";
import { normaliseConfig, validConfig, validSide } from "./parse";

describe("map side", () => {
  it("accepts 64, 80, 1,024 and 65,536", () => {
    for (const side of [64, 80, 1_024, 65_536]) {
      expect(validSide(side), String(side)).toBe(true);
      expect(validConfig({ side }), String(side)).toBe(true);
      expect(normaliseConfig({ side }).side).toBe(side);
    }
  });

  it("refuses 63, 65, 65,552, 1,000,000, 1,024.5 and NaN, in the check and in the clean-up", () => {
    for (const side of [63, 65, 48, 0, -64, 65_552, 1_000_000, 131_072, 1_024.5, Number.NaN]) {
      expect(validSide(side), String(side)).toBe(false);
      expect(validConfig({ side }), String(side)).toBe(false);
      expect(normaliseConfig({ side }).side, String(side)).toBeUndefined();
    }
    expect(validConfig({ side: "128" })).toBe(false);
    expect(validConfig({ side: null })).toBe(false);
  });

  it("the room's validateConfig refuses a bad side instead of turning it into the default", () => {
    const check = game.validateConfig;
    if (!check) throw new Error("no validateConfig");
    for (const side of [63, 100, 131_072, 1_024.5, "128", null]) {
      expect(() => check({ side }), String(side)).toThrow();
    }
    expect(check({ side: 64, orePlenty: "huge" })).toEqual({ side: 64 });
    expect(check({})).toEqual({});
    expect(check(undefined)).toEqual({});
  });

  it("a config without a side is valid (the default applies)", () => {
    expect(validConfig({})).toBe(true);
    expect(validConfig(undefined)).toBe(true);
    expect(validConfig([])).toBe(false);
  });
});
