/** Sums on a line that is a list of points: how long it is, a piece of it, and one that flows. */
import { along } from "../along";
import type { Point } from "../extras";
import { atan2 } from "../num";
import type { TransitLine, TransitStop } from "../types";

/** About how far two spots lie apart. */
export const near = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function lengthOf(path: Float32Array): number {
  let run = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const ex = (path[i + 2] as number) - (path[i] as number);
    const ey = (path[i + 3] as number) - (path[i + 1] as number);
    run += Math.sqrt(ex * ex + ey * ey);
  }
  return run;
}

/**
 * Two lines can share an elevated station and run through it in opposite ways. 1 when this one runs as
 * the station does, -1 when it runs the other way. Exits for one direction count from the station.
 */
export function facing({ path }: TransitLine, s: TransitStop): 1 | -1 {
  const d = along(path, s.x, s.y);
  const p = pieceOf(path, Math.max(0, d - 4), d + 4);
  const n = p.length;
  const [ex, ey] = [
    (p[n - 2] as number) - (p[0] as number),
    (p[n - 1] as number) - (p[1] as number),
  ];
  return ex * s.dx + ey * s.dy < 0 ? -1 : 1;
}

/** The part of a line from one distance to another. */
export function pieceOf(path: Float32Array, from: number, to: number): Float32Array {
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay] = [path[i] as number, path[i + 1] as number];
    const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len > 0 && run + len >= from && run <= to) {
      const [t, u] = [Math.max(0, (from - run) / len), Math.min(1, (to - run) / len)];
      if (out.length === 0) out.push(ax + ex * t, ay + ey * t);
      out.push(ax + ex * u, ay + ey * u);
    }
    run += len;
  }
  return Float32Array.from(out);
}

/** Half of the straight piece at every station: a platform never lies in a bend. */
const STRAIGHT = 62;

/** A bend in a tunnel should be at least this wide, in metres. */
const WIDE = 45;

/** The radius of the tightest bend in a line of spots. */
function tightest(points: Point[]): number {
  let least = Infinity;
  for (let i = 1; i + 1 < points.length; i++) {
    const [[px, py], [x, y], [qx, qy]] = points.slice(i - 1, i + 2) as [Point, Point, Point];
    const [ax, ay, bx, by] = [x - px, y - py, qx - x, qy - y];
    const long = Math.sqrt(ax * ax + ay * ay) + Math.sqrt(bx * bx + by * by);
    const angle = Math.abs(atan2(ax * by - ay * bx, ax * bx + ay * by));
    if (long > 0.1 && angle > 0.001) least = Math.min(least, long / 2 / angle);
  }
  return least;
}

/**
 * A smooth line through all these spots, straight at each of them but the last `loose` ones. Also: how
 * far along it each lies, and which way it runs.
 */
export function flowing(
  spots: Point[],
  loose: number,
): { path: Float32Array; along: number[]; way: Point[] } {
  const n = spots.length;
  const way = spots.map((_, i): Point => {
    const [a, b] = [spots[Math.max(0, i - 1)] as Point, spots[Math.min(n - 1, i + 1)] as Point];
    const len = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  });
  const path: number[] = [...(spots[0] as Point)];
  const at = [0];
  for (let i = 0; i + 1 < n; i++) {
    const [[sx, sy], [ex, ey]] = [spots[i] as Point, spots[i + 1] as Point];
    const [[px, py], [qx, qy]] = [way[i] as Point, way[i + 1] as Point];
    const far = Math.sqrt((ex - sx) * (ex - sx) + (ey - sy) * (ey - sy));
    const flat = Math.min(STRAIGHT, far * 0.36);
    const [ax, ay] = [sx + px * flat, sy + py * flat];
    const last = i + 1 >= n - loose ? 0 : flat;
    const [bx, by] = [ex - qx * last, ey - qy * last];
    const long = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    const steps = Math.max(4, Math.round(long / 16));
    /** The way between the two straight ends. With more swing it leaves wider and comes in wider. */
    const curve = (swing: number): Point[] =>
      Array.from({ length: steps }, (_, k): Point => {
        const t = (k + 1) / steps;
        const [t2, t3] = [t * t, t * t * t];
        const [h0, h1, h2, h3] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
        const pull = long * swing;
        return [
          ax * h0 + px * pull * h1 + bx * h2 + qx * pull * h3,
          ay * h0 + py * pull * h1 + by * h2 + qy * pull * h3,
        ];
      });
    // Between two stations that look away from each other the train needs a wide turn.
    let best = { points: [] as Point[], round: -1 };
    for (const swing of [1, 1.35, 1.7, 2.1, 2.6]) {
      const points = curve(swing);
      const round = tightest([[sx, sy], [ax, ay], ...points, [ex, ey]]);
      if (round > best.round) best = { points, round };
      if (round >= WIDE) break;
    }
    let run = at[i] as number;
    const to = (x: number, y: number) => {
      const [lx, ly] = [path[path.length - 2] as number, path[path.length - 1] as number];
      const more = Math.sqrt((x - lx) * (x - lx) + (y - ly) * (y - ly));
      if (more < 0.01) return;
      run += more;
      path.push(x, y);
    };
    to(ax, ay);
    for (const p of best.points) to(...p);
    to(ex, ey);
    at.push(run);
  }
  return { path: Float32Array.from(path), along: at, way };
}
