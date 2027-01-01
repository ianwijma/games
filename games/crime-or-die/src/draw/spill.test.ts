/** A lost container ship on the screen: its halves are the whole ship, and nothing of it is too much for a phone. */
import { describe, expect, test } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import type { Loose } from "../play/loose";
import { MOST_PATCHES } from "../play/oil";
import { BREAKS, halfDown } from "../play/shipwreck";
import { sinksFor } from "../play/sinking";
import type { Spills } from "../play/spills";
import { paperSea } from "../play/testoil";
import { SHIP } from "../play/vessel";
import type { Life } from "./life";
import { drawHalf, drawShip, HALVES } from "./ship";
import { SOLID_BYTES, Solids } from "./solids";
import { drawOil, drawOilFire, oilLight } from "./spill";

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

describe("the oil", () => {
  /** A sea full of it, all on fire. */
  const { oil } = paperSea();
  for (let k = 0; k < MOST_PATCHES; k++) {
    oil.spill((k % 8) * 12, Math.floor(k / 8) * 12, 9, { old: 60, lit: 10, burns: 300 });
  }
  const spills = { oil } as unknown as Spills;
  const life = () => {
    const solids = new Solids();
    let glows = 0;
    const glow = () => {
      glows++;
    };
    return { life: { solids, glow, dark: 1 } as unknown as Life, solids, glows: () => glows };
  };
  const all = { x0: -50, y0: -50, x1: 200, y1: 200 };

  test("even a whole sea of fire stays light to draw", () => {
    const { life: l, solids } = life();
    drawOil(l, spills, all);
    drawOilFire(l, spills, all, 3);
    expect(solids.out.done().byteLength / SOLID_BYTES).toBeLessThan(700);
  });

  test("what is not on the screen costs nothing", () => {
    const { life: l, solids, glows } = life();
    const far = { x0: 900, y0: 900, x1: 1000, y1: 1000 };
    drawOil(l, spills, far);
    drawOilFire(l, spills, far, 3);
    expect(solids.out.done().byteLength).toBe(0);
    expect(glows()).toBe(0);
  });

  test("a few of them light up what is round them, and steadily for who does not want it to flicker", () => {
    const lit = oilLight(spills, 4, true, 1, { x: 40, y: 40 });
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThanOrEqual(3);
    expect(oilLight(spills, 5, true, 1, { x: 40, y: 40 })).toEqual(lit);
    expect(oilLight(spills, 4, true, 1, { x: 4000, y: 40 })).toEqual([]);
  });
});
