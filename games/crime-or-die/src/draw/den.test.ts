/** Safehouses: on a page without a town, as that of the map maker, and the cars in there. */
import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Stands } from "../play/garage";
import { asksSide, densOf } from "../shops/den";
import { drawGarage } from "./den";
import { Solids } from "./solids";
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

test("a car of theirs stands in there, also as a wreck, but not while somebody drives it around", () => {
  const unit = { x: 0, y: 0, ux: 1, uy: 0, wide: 20, deep: 20, mall: { den: {} } } as never;
  const sizeOf = (stands: Stands) => {
    const s = new Solids();
    const own = { name: "merrow", colour: [200, 60, 60], stands } as const;
    drawGarage(s, unit, [null, own, null]);
    return s.out.size + s.tips.size;
  };
  expect(sizeOf("in")).toBeGreaterThan(0);
  expect(sizeOf("wreck")).toBeGreaterThan(0);
  expect(sizeOf("out")).toBe(0);
});
