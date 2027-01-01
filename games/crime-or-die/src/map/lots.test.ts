/**
 * Small islands that together have every kind of block, pinned. `map.test.ts` has pins of whole cities, but those take long, are made once
 * for that file, and say nothing of what the code of a city does not eat. Here each test makes its own island, so a mistake that somebody
 * plants in `lots/` shows. When one is red on purpose, `GENERATOR_VERSION` goes up: see `map.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { partCodesOf } from "./code";
import { makeCity } from "./generate";
import { hashText } from "./num";
import type { Settings } from "./settings";
import { withSettings } from "./testing/testmap";

vi.setConfig({ testTimeout: 30_000 });

const ALONE = {
  ...{ "island-count": 1, "islet-count": 0, "boat-islands": "none", railway: false },
  ...{ "nature-island": false, "prison-island": false, "transit-mix": "none", "bus-lines": 1 },
};

test.each<[string, Settings, built: string, more: number]>([
  [
    "a town with an airport",
    { "hub-size": 3, "airport-layout": "airfield" },
    ...(["Z82HC7", 197265954] as const),
  ],
  [
    "hills, with villas and woods",
    { "hub-size": 2.4, airports: 0, hilliness: "hilly", "countryside-share": 40, "wild-share": 20 },
    ...(["C7H5SX", 1782180496] as const),
  ],
  [
    "farms and nature",
    { "hub-size": 2.4, airports: 0, hilliness: "none", "countryside-share": 40, "hill-woods": 0 },
    ...(["377PS9", 2378900097] as const),
  ],
  [
    "malls, schools and hospitals",
    { "hub-size": 2.6, airports: 0, malls: 500, schools: 500, "hospital-plots": 500 },
    ...(["DCZBRB", 339139862] as const),
  ],
])("%s", (seed, settings, built, more) => {
  const city = makeCity(withSettings({ ...ALONE, ...settings, seed }));
  const [island] = city.islands;
  const { lotPaths, shorePaths, airfields, places } = island ?? {};
  // What the code of a city leaves out.
  const rest = { lotPaths: [...(lotPaths ?? [])], shorePaths, airfields, places };
  const code = partCodesOf(city).find(({ layer }) => layer === "built")?.code;
  expect([code, hashText(JSON.stringify(rest))]).toEqual([built, more]);
});
