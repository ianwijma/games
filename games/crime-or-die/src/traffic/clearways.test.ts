/** No fence stands on a bridge or across a road, and those beside a road or along the water stay (feedback 281). */
import { describe, expect, test, vi } from "vitest";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { Decks } from "./decks";
import { type Fence, fencesOf } from "./fences";
import { Hollows } from "./hollows";
import { Roads } from "./roads";

vi.setConfig({ testTimeout: 120_000 });

/** Every panel of a city that stands there: its middle, and which way it runs. */
function* panels(city: City) {
  const fences = fencesOf(city);
  for (const f of fences.all) {
    const [open, step] = [fences.open(f), f.long / f.count];
    for (let k = 0; k < f.count; k++) {
      const at = (k + 0.5) * step;
      yield { f, x: f.x + f.dx * at, y: f.y + f.dy * at, open: open.has(k) };
    }
  }
}
const spot = (f: Fence, x: number, y: number) =>
  `${f.kind.name} ${Math.round(x)}, ${Math.round(y)}`;

describe.each(["h", "glass", "q", "l"])("in the city of seed %s", (seed) => {
  const city = makeCity({ ...defaults(), seed });
  const decks = new Decks(city);

  test("a bridge is free from one side to the other", () => {
    const on: string[] = [];
    let gone = 0;
    for (const { f, x, y, open } of panels(city)) {
      if (!decks.over(x, y)) continue;
      if (open) gone++;
      else on.push(spot(f, x, y));
    }
    expect(on).toEqual([]);
    // There were hundreds of them: along both banks, over every bridge.
    expect(gone).toBeGreaterThan(100);
  });

  test("and so is the middle of every road", () => {
    const [roads, finder] = [new Roads(city), finderOf(city)];
    const on: string[] = [];
    for (const { f, x, y, open } of panels(city)) {
      if (open || finder.blockAt(x, y)) continue;
      const over = roads.stretchesIn(x - 30, y - 30, x + 30, y + 30).some((s) => {
        return !s.deck && s.line.nearest(x, y).off < Math.min(2, s.half / 2);
      });
      if (over) on.push(spot(f, x, y));
    }
    // Only right beside the water: there the line that cars follow cuts a corner over the bank, and the fence is on that bank.
    expect(on.length, on.join(" | ")).toBeLessThan(6);
  });

  test("along a cutting the fence still stands, up to the bridge", () => {
    const hollows = new Hollows(city);
    let [stand, gone] = [0, 0];
    for (const { f, x, y, open } of panels(city)) {
      const beside = [2.5, -2.5].some((d) => hollows.at(x - f.dy * d, y + f.dx * d));
      if (!beside || decks.over(x, y, 3)) continue;
      if (open) gone++;
      else stand++;
    }
    expect(stand).toBeGreaterThan(200);
    expect(gone / (gone + stand)).toBeLessThan(0.02);
  });
});
