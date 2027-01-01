/** Safehouses on a page without a town, as that of the map maker. The cars in there: `features/garages/draw.test.ts`. */
import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { asksSide, densOf } from "../shops/den";
import { Studio } from "./testview";

vi.setConfig({ testTimeout: 60_000 });

test("a view that gets a city says on which side their garage doors are, whatever was loaded before it", () => {
  asksSide(() => false);
  // The city with the usual settings has all of them on the left.
  const studio = new Studio(makeCity({ ...defaults(), seed: "one" }));
  try {
    const sides = densOf(studio.view.city as City).map((u) => u.mall?.den?.flip);
    expect(sides).toEqual([false, false, true, false]);
  } finally {
    studio.close();
  }
});
