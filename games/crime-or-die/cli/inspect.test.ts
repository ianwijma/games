/** What `inspect` finds in the city of every preset. Half of them: the others are in `inspect-more.test.ts`. */
import { expect, test } from "vitest";
import { defaults, makeCity, PRESETS } from "../src/map/index";
import { inspect } from "./inspect";

// In parts, because the machine that runs the checks is slow and one test may not take too long.
const PARTS = 5;
test.each([0, 1, 2])(
  "nothing stands in a wall, on a road or in a pond, whatever the preset: part %i",
  (part) => {
    for (const preset of PRESETS.filter((_, i) => i % PARTS === part)) {
      const city = makeCity({ ...defaults(), ...preset.settings, seed: `inspect ${preset.name}` });
      const wrong = inspect(city).filter((f) => !f.what.includes("lots are empty"));
      expect(wrong, preset.name).toEqual([]);
    }
  },
  120_000,
);
