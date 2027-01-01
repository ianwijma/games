/**
 * Small islands that together have every kind of block, pinned. `map.test.ts` has pins of whole cities, but those take long, are made once
 * for that file, and say nothing of what the code of a city does not eat. Here each test makes its own islands, so a mistake that somebody
 * plants in `lots/` shows. When one is red on purpose, `GENERATOR_VERSION` goes up: see `map.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { partCodesOf } from "./code";
import { DESIGNS } from "./designs";
import { makeCity } from "./generate";
import { openCasino } from "./lots/after";
import type { Works } from "./lots/works";
import { hashText } from "./num";
import { type Settings, ZONES } from "./settings";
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
  // Far from the middle of the map, lower than the main island, and with big lots downtown.
  [
    "a second island",
    {
      ...{ "island-count": 2, "hub-size": 1.5, "island-size-min": 2.4, "island-size-max": 2.4 },
      ...{ airports: 0, hilliness: "one-hill", "downtown-share": 30, "downtown-lot-width": 90 },
    },
    ...(["W3D4T4,NTE59D", 3574362219] as const),
  ],
  ["no variety", { "hub-size": 1.8, airports: 0, "building-variety": 0 }, "GB5NG6", 63864427],
])("%s", (seed, settings, built, more) => {
  const city = makeCity(withSettings({ ...ALONE, ...settings, seed }));
  // What the code of a city leaves out.
  const rest = city.islands.map(({ lotPaths, shorePaths, airfields, places }) => ({
    ...{ lotPaths: [...lotPaths], shorePaths, airfields, places },
  }));
  const codes = partCodesOf(city).filter(({ layer }) => layer === "built");
  const now = [
    codes.map(({ code }) => code).join(),
    hashText(rest.map((o) => JSON.stringify(o)).join()),
  ];
  expect(now).toEqual([built, more]);
});

// On paper, because hardly any city has a big building downtown on a slope that is just too steep.
test("a building becomes the grand casino where the ground under it climbs less than half a metre", () => {
  /** One building downtown of 50 by 40 metres, on ground that climbs so much from its left side to its right. */
  const becomes = (climb: number): boolean => {
    const buildings = [0, 0, 1, 0, 50, 40, 30, 0.5, 0];
    const kinds = [-1];
    const up = Float32Array.of(0, climb * 4, 0, climb * 4);
    openCasino(
      {
        ...{ kinds, buildings, variety: 1, plan: { x: 0, y: 0 } },
        terrain: { x: -100, y: -100, cell: 200, wide: 2, high: 2, up },
        candidates: [{ building: 0, x: 0, y: 0, zone: ZONES.indexOf("downtown"), main: true }],
        at: (_: number, k: number) => buildings[k],
      } as unknown as Works,
      new Set(),
    );
    return DESIGNS[kinds[0] as number]?.name === "casino";
  };
  expect([0, 0.45, 0.55, 3].map(becomes)).toEqual([true, true, false, false]);
});
