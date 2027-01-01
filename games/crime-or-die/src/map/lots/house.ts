/** One building on a lot, and what stands around it. */
import { extent, holds, type Poly, spanAt } from "../poly";

interface Room {
  /** Left and right end, the front line and the depth, in the lot's own directions. */
  lo: number;
  hi: number;
  front: number;
  deep: number;
}

/**
 * The best rectangle for a building inside a lot. A slanted or dented lot gets several tries: a bit
 * further from the street, or less deep.
 */
export function roomIn(lot: Poly, ux: number, uy: number, garden: number, size: number): Room | null {
  const e = extent(lot, ux, uy);
  const depth = e.v1 - e.v0;
  const first = e.v0 + Math.min(garden, depth * 0.35);
  const last = e.v1 - Math.min(garden * 0.5, depth * 0.2) - 0.1;
  let best: Room | null = null;
  let bestScore = 0;
  for (let a = 0; a < 5; a++) {
    const front = first + (last - first) * a * 0.12 + 0.05;
    for (const part of [1, 0.8, 0.6, 0.42]) {
      const deep = (last - front) * part;
      if (deep < 5) break;
      const near = spanAt(lot, ux, uy, front);
      const rear = spanAt(lot, ux, uy, front + deep);
      if (!near || !rear) continue;
      let lo = Math.max(near[0], rear[0]);
      let hi = Math.min(near[1], rear[1]);
      const corners: number[] = [];
      for (let i = 0; i < lot.x.length; i++) {
        const v = (lot.y[i] as number) * ux - (lot.x[i] as number) * uy;
        if (v <= front || v >= front + deep) continue;
        corners.push((lot.x[i] as number) * ux + (lot.y[i] as number) * uy);
        const span = spanAt(lot, ux, uy, v);
        if (!span) continue;
        lo = Math.max(lo, span[0]);
        hi = Math.min(hi, span[1]);
      }
      const width = hi - lo;
      if (width < 5) continue;
      // Close to the street counts, so shop fronts stay in line.
      const score = width * deep * (1 - a * 0.08);
      if (score <= bestScore) continue;
      // A dent can still reach in from the front or the back.
      let clear = !corners.some((u) => u > lo + 0.2 && u < hi - 0.2);
      for (let s = 0; s <= 4 && clear; s++) {
        const u = lo + 0.2 + ((width - 0.4) * s) / 4;
        for (const v of [front + 0.2, front + deep - 0.2]) {
          clear = clear && holds(lot, u * ux - v * uy, u * uy + v * ux);
        }
      }
      if (!clear) continue;
      best = { lo, hi, front, deep };
      bestScore = score;
    }
    if (bestScore > size * 0.7) break;
  }
  return best;
}
