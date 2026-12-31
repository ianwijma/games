/**
 * What a view keeps from one picture to the next, line by line: see `teststeps.ts` for the stories. `frames.test.ts` and
 * `viewlife.test.ts` look at finished pictures. Many a mistake is not in those: a shop that is made again ten times a second, a patch that
 * is never thrown away, a camera that comes up too late.
 *
 * Code that only moved gives the same. When a change is meant, store them again as `map/testpins.ts` says, and read the difference:
 * `PINS=write npx vitest run src/draw/viewsteps.test.ts`.
 */
import { afterAll, beforeAll, describe, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { PLAIN } from "../play/testspot";
import { STORIES } from "./teststeps";
import { Studio } from "./testview";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const holds = pinsIn(new URL("./viewsteps.json", import.meta.url));

/** One small island with everything on its lines, as in `viewlife.test.ts`. */
const SMALL = {
  ...{ "island-count": 1, "hub-size": 2.5, hilliness: "hilly" },
  "transit-mix": "tram-and-express-and-metro",
};
let city: City;
let studio: Studio;
beforeAll(() => {
  city = makeCity({ ...defaults(), ...PLAIN, ...SMALL, seed: "h" });
  studio = new Studio(city);
});
afterAll(() => studio.close());

describe("a view, picture by picture", () => {
  // In this order: they are all in the same city.
  test.each(Object.keys(STORIES) as (keyof typeof STORIES)[])("%s", (name) => {
    holds(name, STORIES[name](studio, city));
  });
});
