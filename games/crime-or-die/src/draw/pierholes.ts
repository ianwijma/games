/**
 * The holes in a pier that broke: which of them somebody can see, and what is painted on the ground there (row 469). What stands and floats
 * there is in `features/rafts/draw.ts`.
 */
import { cornersOf, type Plank, type Planks, RIM } from "../traffic/planks";
import type { Bounds, Packer } from "./gl";
import { SURFACE } from "./surfaces";

const NO_ZONE = 255;
/** Metres outside of the screen that one still counts. */
export const ROUND = 6;
/** The holes that somebody can see. */
export function holesIn({ holes }: Planks, view: Bounds): Plank[] {
  const out: Plank[] = [];
  for (const p of holes.values()) {
    if (p.x < view.x0 - ROUND || p.x > view.x1 + ROUND) continue;
    if (p.y < view.y0 - ROUND || p.y > view.y1 + ROUND) continue;
    out.push(p);
  }
  return out;
}

/**
 * The flat pieces of the picture, in this order: water where the holes are, and planks again for what is whole beside them, or their
 * rim would eat into that. Gives back how many points the holes are, the rest is planks.
 */
export function holeMesh(
  out: Packer,
  holes: readonly Plank[],
  { holes: gone }: Planks,
  isRiver: (x: number, y: number) => boolean,
): { data: Uint8Array<ArrayBuffer>; water: number } {
  out.clear();
  let points = 0;
  const quad = (p: Plank, more: number, surface: number) => {
    const corners = cornersOf(p, more);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, y] = corners[k] as [number, number];
      out.f(x, y);
      out.b(surface, NO_ZONE, 255, 0);
      points++;
    }
  };
  for (const p of holes) quad(p, RIM, isRiver(p.x, p.y) ? SURFACE.river : SURFACE.sea);
  const water = points;
  const whole = new Set(holes.flatMap((p) => p.joins.filter((o) => !gone.has(o.key))));
  for (const p of whole) quad(p, 0, SURFACE.planks);
  return { data: out.done(), water };
}
