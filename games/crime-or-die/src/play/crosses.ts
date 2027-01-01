/** Whether something stands between two spots. */
import type { Rect } from "../shops/spots";

/** Whether a straight way goes through a rectangle, on a plan of its own: that of a hall, or of a ship. */
export function crosses(
  r: Rect,
  p: { a: number; b: number },
  q: { a: number; b: number },
): boolean {
  let [from, to] = [0, 1];
  for (const [at, way, lo, hi] of [
    [p.a, q.a - p.a, r.a0, r.a1],
    [p.b, q.b - p.b, r.b0, r.b1],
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
}
