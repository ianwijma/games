/** A lost container ship on the screen: its halves are the whole ship, and nothing of it is too much for a phone. */
import { describe, expect, test } from "vitest";
import { SOLID_BYTES, Solids } from "../../draw/solids";
import { vehicleOf } from "../../drive/vehicles";
import type { Loose } from "../../play/loose";
import { BREAKS, halfDown } from "../../play/shipwreck";
import { sinksFor } from "../../play/sinking";
import { SHIP } from "../../play/vessel";
import { drawHalf, drawShip, HALVES } from "./draw-hull";

const RED = [200, 60, 50] as const;
/** Every box of what is drawn: its two ends, its heights and how wide it is. */
function boxesOf(draw: (o: Solids) => void) {
  const solids = new Solids();
  draw(solids.at(0, 0));
  const bytes = solids.out.done();
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const step = SOLID_BYTES / 4;
  return Array.from({ length: bytes.byteLength / SOLID_BYTES }, (_, i) =>
    all.slice(i * step, i * step + 10),
  );
}
/** From where to where they are, along the ship. */
const reach = (boxes: Float32Array[]) => {
  const x = boxes.flatMap(([x0 = 0, y0 = 0, x1 = 0, y1 = 0, , , , , wide = 0]) => {
    const side = (wide / 2) * (Math.abs(y1 - y0) / (Math.hypot(x1 - x0, y1 - y0) || 1));
    return [Math.min(x0, x1) - side, Math.max(x0, x1) + side];
  });
  return [Math.min(...x), Math.max(...x)] as const;
};
const wreck = (seconds: number): Loose => {
  const vehicle = vehicleOf(SHIP.name);
  const c = { vehicle, long: vehicle.long, wide: vehicle.wide, damage: 100, fuse: -2, dice: 0.4 };
  return { ...c, sunk: seconds / sinksFor(c) } as Loose;
};

describe("a ship in two parts", () => {
  test("together they are as long as the whole one, and each stays on its own side", () => {
    const dress = { colour: RED, dice: 0.4 };
    const [lo, hi] = reach(boxesOf((o) => drawShip(o, dress)));
    for (const n of [0, 1] as const) {
      const { from, to, middle } = HALVES[n];
      const [a, b] = reach(boxesOf((o) => drawHalf(o, n, dress)));
      // Only what is torn sticks out, a few metres at most.
      expect(a + middle).toBeGreaterThan(from - (n === 0 ? 1 : 4));
      expect(b + middle).toBeLessThan(to + (n === 0 ? 4 : 1));
      if (n === 0) expect(a + middle).toBeCloseTo(lo, 0);
      else expect(b + middle).toBeCloseTo(hi, 0);
    }
  });

  test("the broken ends go down first, and in the end nothing is left above the water", () => {
    const all = sinksFor(wreck(0));
    for (const n of [0, 1] as const) {
      const first = halfDown(wreck(BREAKS), n);
      expect(first.z).toBeCloseTo(0);
      expect(first.pitch).toBeCloseTo(0);
      const later = halfDown(wreck(all * 0.4), n);
      // Up at the bow means a positive one: see `lay`.
      expect(Math.sign(later.pitch)).toBe(n === 0 ? -1 : 1);
      const end = halfDown(wreck(all), n);
      expect(end.gone).toBe(1);
      const top = Math.sin(Math.abs(end.pitch)) * (SHIP.long / 4) + SHIP.deck + 12;
      expect(end.z + top).toBeLessThan(0);
    }
  });
});
