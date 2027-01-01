/** Whether a wall stands between two spots in a shop: for who looks, who walks and who is pushed aside. No screen. */
import type { Point, Side } from "./spots";

/**
 * `glass`: a window counts too. Somebody who stands in a wall has one between them and everything. Everybody who goes after somebody asks
 * it in every step, so it makes nothing new, and a wall that is not beside the line is out at once.
 */
export function walled(walls: readonly Side[], p: Point, q: Point, glass: boolean): boolean {
  const [da, db] = [q.a - p.a, q.b - p.b];
  for (const w of walls) {
    if ((p.a < w.a0 && q.a < w.a0) || (p.a > w.a1 && q.a > w.a1)) continue;
    if ((p.b < w.b0 && q.b < w.b0) || (p.b > w.b1 && q.b > w.b1)) continue;
    if (w.glass !== undefined && !glass) continue;
    // Which part of the line lies between its two long sides, and then between the two others.
    let from = 0;
    let to = 1;
    if (Math.abs(da) >= 1e-6) {
      const one = (w.a0 - p.a) / da;
      const two = (w.a1 - p.a) / da;
      from = Math.max(from, Math.min(one, two));
      to = Math.min(to, Math.max(one, two));
    } else if (p.a < w.a0 || p.a > w.a1) continue;
    if (Math.abs(db) >= 1e-6) {
      const one = (w.b0 - p.b) / db;
      const two = (w.b1 - p.b) / db;
      from = Math.max(from, Math.min(one, two));
      to = Math.min(to, Math.max(one, two));
    } else if (p.b < w.b0 || p.b > w.b1) continue;
    if (from <= to) return true;
  }
  return false;
}
/**
 * Whether somebody at `p` can be pushed to `q` without going into a wall. `side`: how far their shoulders reach then, past `q`. Who is in a
 * wall already, or right against it, may only be pushed out of it.
 */
export function hasRoom(walls: readonly Side[], p: Point, q: Point, side: Point): boolean {
  return walled(walls, p, p, true) ? !walled(walls, q, q, true) : !walled(walls, p, side, true);
}
