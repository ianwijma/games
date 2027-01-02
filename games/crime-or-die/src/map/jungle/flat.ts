/** All that lies flat in a square of the jungle: water, beach, the floor of the forest and its rivers. How that is cut: `landform/flat.ts`. */
import type { Land, LandPart } from "../land";
import { inlandAt } from "../landform/coast";
import { bands, Field, Flat } from "../landform/flat";
import { BANK, beachAt, type JunglePlan, poolAt, thickAt } from "./plan";

/** Cells of the net to a side of a square, at every level. */
const NET = 32;
/** From fewer metres than this to the side of a cell you can see that a hill is round, so there the ground needs its corners. */
const ROUND = 140;
const NOTHING = { spots: new Float32Array(0), spotKind: new Uint8Array(0) };

/** The ground of a square of the land, from its middle. `size`: metres to a side. `roofed`: seen from so far above that you see only leaves. */
export function groundOf(
  { seed }: Land,
  plan: JunglePlan,
  [x0, y0]: readonly [number, number],
  { size, many = NET, roofed }: { size: number; many?: number; roofed: boolean },
): Omit<LandPart, "from" | "plants" | "plantKind"> {
  const out = new Flat();
  const step = size / many;
  const { hill, coast, rivers } = plan;
  const dry = new Field(x0, y0, step, many, (x, y) => inlandAt(coast, x, y));
  const field = (of: (x: number, y: number, dry: number) => number) =>
    new Field(x0, y0, step, many, of, dry);
  const isBumpy = (i: number, j: number) =>
    step < ROUND &&
    Math.abs(x0 + (i + 0.5) * step - hill.x) < hill.reach + step * 1.5 &&
    Math.abs(y0 + (j + 0.5) * step - hill.y) < hill.reach + step * 1.5;
  dry.shoals(out);
  dry.lays(out, "sand", isBumpy);
  // Where it is not known how far the coast is, nothing of a coast is asked either.
  const beach = (v: number, x: number, y: number) =>
    Number.isFinite(v) ? v - beachAt(seed, x, y) : v;
  field((x, y, v) => beach(v, x, y)).lays(out, "jungle", isBumpy);
  // Under high trees and in dense forest lies the same. From above you see which is which.
  if (roofed) {
    const thick = field((x, y, v) => (v < 20 ? v - 20 : Math.min(v - 20, thickAt(seed, x, y))));
    thick.lays(out, "dense", isBumpy);
  }
  const pools = field((x, y, v) => {
    const own = beach(v, x, y) - 8;
    return own < 0 ? own : Math.min(own, poolAt(seed, x, y));
  });
  pools.lays(out, "flooded", isBumpy);
  const box = [x0, y0, x0 + size, y0 + size] as const;
  // What is much thinner than a cell only flickers.
  const rough = step > 16;
  const least = rough ? step * 0.07 : 0;
  const water = { lines: rivers, coast };
  if (step < 10) bands(out, water, box, { more: BANK, soil: "mud", least, rough });
  bands(out, water, box, { more: 0, soil: "river", least, rough });
  return { ...out.done(), ...NOTHING, roofed };
}
