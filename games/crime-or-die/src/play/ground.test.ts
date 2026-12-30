/** Where the rules say that there is water: from bank to bank, also halfway between two points of the line of a river. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Stream } from "../map/stream";
import type { City } from "../map/types";
import { Flow } from "../traffic/flow";
import { Ground } from "./ground";

vi.setConfig({ testTimeout: 60_000 });

describe("a river", () => {
  test("is water from bank to bank, apart from what is built in it, and ends at its banks", () => {
    for (const seed of ["dusk-4821", "a"]) {
      const city: City = makeCity({ ...defaults(), seed });
      const ground = new Ground(new Flow(city));
      let [all, dry, beside] = [0, 0, 0];
      for (const water of city.islands.flatMap((i) => i.waters)) {
        if (water.kind !== "river") continue;
        const s = new Stream(water);
        // The bends are where it goes wrong first, so right in between two points.
        for (let k = 1; k < s.count - 2; k++) {
          for (const part of [-0.95, -0.6, 0, 0.6, 0.95]) {
            const at = k + 0.5;
            all++;
            // Below the bridges, as for who swims.
            if (!ground.at(...s.spot(at, part * s.half(at)), true).water) dry++;
          }
          for (const side of [-1, 1]) {
            const [x, y] = s.spot(k + 0.5, side * (s.half(k + 0.5) + 1.5));
            if (k < water.town[1] - 2 && ground.at(x, y).water) beside++;
          }
        }
      }
      expect(all, seed).toBeGreaterThan(500);
      // Only piers. Before, more than a quarter of these spots was dry.
      expect(dry / all, seed).toBeLessThan(0.03);
      expect(beside / all, seed).toBeLessThan(0.03);
    }
  });
});
