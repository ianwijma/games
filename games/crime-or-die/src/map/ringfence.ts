/** A fence round a whole plot, always with a way in. */
import { type Extras, type Point, pointsOf } from "./extras";
import { inset, type Poly } from "./poly";

export interface RingLook {
  kind: number;
  /** Half as wide as it is. */
  half: number;
  /** Metres it stands inside the edge. */
  off: number;
}

/** Where a line from inside a shape first meets its edge. */
export function edgePoint(p: Poly, x: number, y: number, dx: number, dy: number): Point {
  let best = Infinity;
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = (p.x[i] as number) - x;
    const ay = (p.y[i] as number) - y;
    const ex = (p.x[j] as number) - x - ax;
    const ey = (p.y[j] as number) - y - ay;
    const cross = dx * ey - dy * ex;
    if (cross === 0) continue;
    const t = (ax * ey - ay * ex) / cross;
    const s = (ax * dy - ay * dx) / cross;
    if (t > 0 && s >= 0 && s <= 1 && t < best) best = t;
  }
  return best === Infinity ? [x, y] : [x + dx * best, y + dy * best];
}

/** Along the edge of the land, open within `gap` metres of every gate. */
export function ringFence(
  out: Extras,
  land: Poly,
  gates: readonly Point[],
  gap: number,
  { kind, half, off }: RingLook,
) {
  const line = pointsOf(inset(land, () => off));
  for (let i = 0; i < line.length; i++) {
    const [ax, ay] = line[i] as Point;
    const [bx, by] = line[(i + 1) % line.length] as Point;
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    // Short pieces near a gate, so the opening is as wide as it has to be.
    const count = Math.ceil(len / Math.min(6, gap));
    let from = -1;
    for (let k = 0; k <= count; k++) {
      const mx = ax + ((bx - ax) * (k + 0.5)) / count;
      const my = ay + ((by - ay) * (k + 0.5)) / count;
      const shut =
        k < count &&
        !gates.some(([gx, gy]) => (gx - mx) * (gx - mx) + (gy - my) * (gy - my) < gap * gap);
      if (shut && from < 0) from = k;
      if (!shut && from >= 0) {
        const at = (t: number): Point => [
          ax + ((bx - ax) * t) / count,
          ay + ((by - ay) * t) / count,
        ];
        out.stroke([at(from), at(k)], false, half, kind);
        from = -1;
      }
    }
  }
}
