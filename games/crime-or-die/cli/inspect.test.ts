import { expect, test } from "vitest";
import { defaults, makeCity, PRESETS } from "../src/map/index";
import { inspect } from "./inspect";

test("nothing stands in a wall, on a road or in a pond, whatever the preset", () => {
  for (const preset of PRESETS) {
    const city = makeCity({ ...defaults(), ...preset.settings, seed: `inspect ${preset.name}` });
    const wrong = inspect(city).filter((f) => !f.what.includes("lots are empty"));
    expect(wrong, preset.name).toEqual([]);
  }
}, 120_000);
