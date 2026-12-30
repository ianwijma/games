/** Draws everything that stands in the alleys, in the gardens and round the lots, without a screen. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { alleysOf } from "../traffic/alleys";
import { fencesOf } from "../traffic/fences";
import { drawAlleyItem, drawAlleyLife } from "./alleys";
import { bedsOf, drawBed } from "./beds";
import { drawFence } from "./fences";
import { Packer } from "./gl";
import { Life } from "./life";
import { Solids } from "./solids";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity(defaults());

describe("drawing the small things", () => {
  test("every thing in every alley, still and moving", () => {
    const [s, glows] = [new Solids(() => 0), new Packer()];
    const life = new Life(city.terrain);
    for (const i of alleysOf(city).items) {
      s.out.clear();
      drawAlleyItem(s, glows, i);
      expect(s.out.size, i.what).toBeGreaterThan(0);
      for (const clock of [0, 7.3, 991.7]) drawAlleyLife(life, i, clock);
    }
  });

  test("every fence and every flower bed", () => {
    const s = new Solids(() => 0);
    for (const f of fencesOf(city).all) {
      s.out.clear();
      drawFence(s, f, new Set(), undefined);
      expect(s.out.size, f.kind.name).toBeGreaterThan(0);
    }
    for (const b of bedsOf(city)) {
      s.out.clear();
      drawBed(s, b);
      expect(s.out.size).toBeGreaterThan(0);
    }
  });
});
