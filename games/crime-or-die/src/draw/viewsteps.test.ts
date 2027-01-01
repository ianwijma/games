/**
 * What a view keeps from one picture to the next, line by line: see `teststeps.ts` for the stories. `frames.test.ts` and
 * `viewlife.test.ts` look at finished pictures. Many a mistake is not in those: a shop that is made again ten times a second, a patch that
 * is never thrown away, a camera that comes up too late.
 *
 * They take long, so the first five stories are here and all after those in `viewsteps-more.test.ts`. A new one at the end goes there by itself.
 *
 * Code that only moved gives the same. When a change is meant, store them again as `map/testpins.ts` says, and read the difference:
 * `PINS=write npx vitest run src/draw/viewsteps`, that takes both files. Storing never takes a name away. So when a story goes or gets another
 * name, make `viewsteps.json` an empty `{}` first.
 */
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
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
  test.each(names.slice(0, 5))("%s", (name) => {
    studio = new Studio(city);
    holds(name, STORIES[name](studio, city));
  });
  test("nothing is stored of a story that is not there any more", async () => {
    const { default: stored } = await import("./viewsteps.json");
    expect(Object.keys(stored).sort()).toEqual(Object.keys(STORIES).sort());
  });
});
