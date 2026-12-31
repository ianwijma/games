/** The ferry quarter of the rich island (rows 498 and 502): a casino and a hotel that open, and only shops for who has too much money. */
import { describe, expect, test, vi } from "vitest";
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { siteOf } from "./hotelsite";
import { unitsOf } from "./units";

vi.setConfig({ testTimeout: 90_000 });

describe.each(["b", "dusk-4821", "g", "z", "7", "e"])("the ferry quarter of city %s", (seed) => {
  const city = makeCity({ ...defaults(), seed });
  const n = city.islands.findIndex((i) => i.far?.parts.includes("mansions"));
  const houses = [...finderOf(city).everyHouse()].filter((h) => h.island === n);
  const named = (name: string): House[] =>
    houses.filter((h) => DESIGNS[city.islands[n]?.buildingKind[h.index] ?? -1]?.name === name);

  test("there is one casino that opens, and one grand hotel", () => {
    const [casino] = named("casino");
    expect(named("casino")).toHaveLength(1);
    expect(unitsOf(city, casino as House)).toHaveLength(1);
    const [hotel] = named("grand-hotel");
    expect(named("grand-hotel")).toHaveLength(1);
    expect(siteOf(city, hotel as House)?.style).toBe("grand");
  });

  test("there are a few rows of shops, and every one of them sells something dear", () => {
    const rows = named("boutiques");
    expect(rows.length).toBeGreaterThan(2);
    const shops = [...rows, ...named("grand-hotel")].flatMap((h) => unitsOf(city, h));
    expect(shops.length).toBeGreaterThan(8);
    for (const { kind } of shops) expect(kind.zones["ultra-rich"], kind.id).toBeGreaterThan(0);
    // Not one kind over and over.
    expect(new Set(shops.map((u) => u.kind.id)).size).toBeGreaterThan(6);
  });
});
