import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { animalsAt, herdsOf } from "./herds";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({
  ...defaults(),
  "island-count": 1,
  "countryside-share": 45,
  "wild-share": 100,
  "wild-climate": "all",
});
const ALL = [-1e6, -1e6, 1e6, 1e6] as const;

describe("herds", () => {
  test("many kinds live in the wild, and none in a city without it", () => {
    expect(new Set(herdsOf(city).map((h) => h.what)).size).toBeGreaterThan(5);
    const plain = makeCity({
      ...{ ...defaults(), "island-count": 1, "wild-share": 0 },
      // That one is wild all over, so they live there too.
      "nature-island": false,
    });
    expect(animalsAt(plain, 10, ALL, null)).toHaveLength(0);
  });

  test("they wander without a jump, and slowly", () => {
    const step = 0.1;
    let before = animalsAt(city, 500, ALL, null);
    expect(before.length).toBeGreaterThan(50);
    for (let t = 1; t < 900; t++) {
      const now = animalsAt(city, 500 + t * step, ALL, null);
      now.forEach((a, k) => {
        const b = before[k] as (typeof now)[number];
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.5);
      });
      before = now;
    }
  });

  test("whoever walks up to one never gets to it", () => {
    for (const a of animalsAt(city, 500, ALL, null).slice(0, 40)) {
      const near = animalsAt(city, 500, [a.x - 80, a.y - 80, a.x + 80, a.y + 80], {
        x: a.x + 0.5,
        y: a.y,
      });
      for (const o of near) expect(Math.hypot(o.x - a.x - 0.5, o.y - a.y)).toBeGreaterThan(8);
    }
  });
});
