/** What a view keeps from one picture to the next: all stories after the first five of `viewsteps.test.ts`. What they are is explained there. */
import { afterEach, beforeAll, describe, test, vi } from "vitest";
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
/** One view for each story, or it begins with what the one before it left there, such as the size of the screen. */
let studio: Studio | null = null;
beforeAll(() => {
  city = makeCity({ ...defaults(), ...PLAIN, ...SMALL, seed: "h" });
});
// Also after a story that stopped halfway.
afterEach(() => {
  studio?.close();
  studio = null;
});

describe("a view, picture by picture", () => {
  const names = Object.keys(STORIES) as (keyof typeof STORIES)[];
  test.each(names.slice(5))("%s", (name) => {
    studio = new Studio(city);
    holds(name, STORIES[name](studio, city));
  });
});
