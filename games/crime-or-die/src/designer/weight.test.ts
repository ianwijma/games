import { expect, test } from "vitest";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import { landOf, warningFor } from "./weight";

test("the land of the normal map is about right", () => {
  expect(landOf(defaults())).toBeGreaterThan(30);
  expect(landOf(defaults())).toBeLessThan(50);
});

test("every built-in preset can be made on a phone without a question", () => {
  for (const p of PRESETS) {
    expect(warningFor({ ...defaults(), ...p.settings }, true), p.name).toBeNull();
  }
});

test("a phone gets a question at 20 km, a computer much later", () => {
  const big = { ...defaults(), "island-count": 1, "hub-size": 20 };
  expect(warningFor(big, true)).toContain("km²");
  expect(warningFor(big, false)).toBeNull();
  expect(warningFor({ ...big, "hub-size": 60 }, false)).toContain("km²");
  expect(warningFor({ ...defaults(), "island-count": 200 }, true)).toContain("km²");
});
