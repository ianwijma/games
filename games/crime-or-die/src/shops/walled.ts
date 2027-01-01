/** Whether a wall stands between two spots in a shop: for who looks, who walks and who is pushed aside. No screen. */
import type { Point, Side } from "./spots";

/** `glass`: a window counts too. Somebody who stands in a wall has one between them and everything. */
export function walled(walls: readonly Side[], p: Point, q: Point, glass: boolean): boolean {
  const [da, db] = [q.a - p.a, q.b - p.b];
  return walls.some((w) => {
    if (w.glass !== undefined && !glass) return false;
    let [from, to] = [0, 1];
    for (const [at, way, lo, hi] of [
      [p.a, da, w.a0, w.a1],
      [p.b, db, w.b0, w.b1],
    ] as const) {
      if (Math.abs(way) < 1e-6) {
        if (at < lo || at > hi) return false;
        continue;
      }
      const [one, two] = [(lo - at) / way, (hi - at) / way];
      from = Math.max(from, Math.min(one, two));
      to = Math.min(to, Math.max(one, two));
    }
    return from <= to;
  });
}
