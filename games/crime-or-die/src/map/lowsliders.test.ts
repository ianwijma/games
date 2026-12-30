/** The map with every slider at its lowest. At its highest: `highsliders.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { MAP_SETTINGS, type NumberSetting } from "./settings";
import { small } from "./testing/testmap";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

describe("the city", () => {
  test("the lowest slider values work", () => {
    const sliders = MAP_SETTINGS.filter((s): s is NumberSetting => s.kind === "number" && !s.curve);
    // Five at a time, taken from all over the list, or this takes very long.
    const rounds = Math.ceil(sliders.length / 5);
    const size = { "hub-size": 1.5, "island-size-min": 0.8, "island-size-max": 1 };
    for (let r = 0; r < rounds; r++) {
      const some = sliders.filter((_, i) => i % rounds === r);
      for (const end of ["low"] as const) {
        const values = Object.fromEntries(some.map((s) => [s.name, s[end]]));
        const city = makeCity({ ...small, ...size, ...values });
        const sound = city.islands.every((i) => i.buildings.every(Number.isFinite));
        expect(sound, JSON.stringify(values)).toBe(true);
      }
    }
    // Takes about 95 s on CI, and its twin went over 120 s on a full machine. Can come down again when the machines are even.
  }, 240_000);
});
