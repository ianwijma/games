/** The kinds of beach in the city of every preset. That takes long, so it has a file of its own. The rest: `beaches.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { baysOf } from "../map/beaches";
import { makeCity } from "../map/generate";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import type { City } from "../map/types";


// One of them makes the city of every preset, and that takes long on a busy machine.
vi.setConfig({ testTimeout: 180_000 });
const cityOf = (name: string): City =>
  makeCity({ ...defaults(), ...PRESETS.find((p) => p.name === name)?.settings });

describe("which beach lies where", () => {
  test("a city with five beaches has every kind, and any city with a beach has one with towels", () => {
    for (const { name } of PRESETS) {
      const made = cityOf(name);
      // Those of an island without a bridge do not count.
      const own = baysOf(made).filter((b) => !made.islands[b.island]?.far);
      const kinds = new Set(own.map((b) => b.kind));
      if (own.length > 0) expect(kinds.has("towels"), name).toBe(true);
      if (own.length >= 5) expect(kinds.size, name).toBe(4);
    }
  });
});
