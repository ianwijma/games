/**
 * What buildings look like. They have one row per design in `paint/`, in files with the names of those in `map/designs/`, that has their
 * shape. Changing a row changes that building on the whole map. Colours are as seen at dusk; the time of day tints them.
 * What the ground looks like is in `surfaces.ts`.
 */
import { DESIGNS } from "../map/designs";
import { BUSIER } from "./paint/busier";
import { MANSIONS } from "./paint/mansions";
import { base, type Look } from "./paint/plain";
import { SPECIAL } from "./paint/special";
import { USUAL } from "./paint/usual";

const PAINT: Record<string, Look> = {
  ...USUAL,
  ...BUSIER,
  ...SPECIAL,
  ...MANSIONS,
};

/** Six colours per design, for the texture the building shader reads. */
export const LOOK_COLUMNS = 6;
export function looksTexture(): Float32Array {
  const out: number[] = [];
  for (const d of DESIGNS) {
    const l = PAINT[d.name] ?? base;
    out.push(...l.wall, l.roof, ...l.trim, 0);
    for (const r of l.roofs) out.push(...r, 0);
    out.push(l.bay, l.glass, l.floor, l.lit);
  }
  return Float32Array.from(out);
}
