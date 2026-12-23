/**
 * Makes a line that vehicles can really drive out of a way over the roads. Every corner becomes a piece
 * of a circle, as wide as the road there allows. Two corners close to each other become one, because
 * between them there is no room for two good bends.
 */
import type { Point } from "./extras";
import { atan2, clamp, cos, sin } from "./num";

/** A spot on the way, and half the width of the narrowest road there. */
export interface Corner {
  at: Point;
  half: number;
}

export interface Drive {
  /** How far the middle of the line stays away from the kerb on the inside of a bend, in metres. */
  spare: number;
  /** The tightest and the widest bend, in metres. */
  least: number;
  most: number;
}

/** Two corners closer than this become one. When they turn to different sides it has to be closer. */
const [TOGETHER, JOG] = [26, 11];

const far = (a: Point, b: Point): number => {
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  return Math.sqrt(x * x + y * y);
};

/** Where the road before and the road after two corners would meet, when that is close by. */
function meeting(a: Point, b: Point, c: Point, d: Point): Point | null {
  const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
  const [vx, vy] = [c[0] - d[0], c[1] - d[1]];
  const turn = ux * vy - uy * vx;
  const [u, v] = [Math.sqrt(ux * ux + uy * uy), Math.sqrt(vx * vx + vy * vy)];
  if (Math.abs(turn) < 0.17 * u * v) return null;
  const [wx, wy] = [d[0] - a[0], d[1] - a[1]];
  const s = (wx * vy - wy * vx) / turn;
  const t = (wx * uy - wy * ux) / turn;
  // Past the end of both, so the road goes round in one direction.
  if (s < 1 || t < 1) return null;
  const spot: Point = [a[0] + ux * s, a[1] + uy * s];
  return far(spot, b) + far(spot, c) < TOGETHER * 1.6 ? spot : null;
}

/** Leaves out the short pieces between two corners. The first and the last spot stay where they are. */
function merged(way: Corner[]): Corner[] {
  const out = [...way];
  for (let i = 1; i + 2 < out.length; ) {
    const [a, b, c, d] = [out[i - 1], out[i], out[i + 1], out[i + 2]] as [
      Corner,
      Corner,
      Corner,
      Corner,
    ];
    const gap = far(b.at, c.at);
    const spot = gap < TOGETHER ? meeting(a.at, b.at, c.at, d.at) : null;
    const middle: Point = [(b.at[0] + c.at[0]) / 2, (b.at[1] + c.at[1]) / 2];
    if (!spot && gap >= JOG) {
      i++;
      continue;
    }
    out.splice(i, 2, { at: spot ?? middle, half: Math.min(b.half, c.half) });
    // The one before it can be close to this new corner now.
    i = Math.max(1, i - 1);
  }
  return out;
}

/**
 * The tightest bend of a line, measured over 8 metres of it, when that is tighter than `least`. With the
 * spot where it is.
 */
export function tooTight(
  path: ArrayLike<number>,
  least: number,
): { radius: number; x: number; y: number } | null {
  const spots: Point[] = [];
  for (let i = 0; i + 3 < path.length; i += 2) {
    const a: Point = [path[i] as number, path[i + 1] as number];
    const b: Point = [path[i + 2] as number, path[i + 3] as number];
    const parts = Math.max(1, Math.ceil(far(a, b)));
    for (let k = 0; k < parts; k++) {
      spots.push([a[0] + ((b[0] - a[0]) * k) / parts, a[1] + ((b[1] - a[1]) * k) / parts]);
    }
  }
  let found: { radius: number; x: number; y: number } | null = null;
  for (let i = 4; i + 4 < spots.length; i++) {
    const [p, s, q] = [spots[i - 4], spots[i], spots[i + 4]] as [Point, Point, Point];
    const [ax, ay, bx, by] = [s[0] - p[0], s[1] - p[1], q[0] - s[0], q[1] - s[1]];
    const turn = Math.abs(atan2(ax * by - ay * bx, ax * bx + ay * by));
    const radius = (far(p, s) + far(s, q)) / 2 / Math.max(turn, 0.001);
    if (radius < (found?.radius ?? least)) found = { radius, x: s[0], y: s[1] };
  }
  return found;
}

/** The way with a bend in every corner. */
export function drivable(way: Corner[], { spare, least, most }: Drive): Point[] {
  const corners = merged(way);
  const n = corners.length;
  const at = (i: number) => (corners[i] as Corner).at;
  if (n < 3) return corners.map((c) => c.at);
  const long = corners.slice(1).map((c, i) => far(at(i), c.at) || 1);
  /** Per corner how sharp it is: the tangent of half the angle. And how much of the road it wants. */
  const bends = corners.map((c, i) => {
    if (i === 0 || i === n - 1) return { tan: 0, wants: 0 };
    const [[px, py], [x, y], [qx, qy]] = [at(i - 1), c.at, at(i + 1)];
    const [a, b] = [long[i - 1] as number, long[i] as number];
    const straight = clamp(((x - px) * (qx - x) + (y - py) * (qy - y)) / (a * b), -0.98, 1);
    const tan = Math.sqrt((1 - straight) / (1 + straight));
    // The inside corner of the road is this many times as far away as the kerb.
    const out = Math.sqrt(2 / (1 + straight));
    const round = out < 1.001 ? most : clamp((out * c.half - spare) / (out - 1), least, most);
    return { tan, wants: round * tan };
  });
  // Two bends share the road between them by how much each of them wants.
  const share = long.map((l, i) => {
    const both = (bends[i]?.wants ?? 0) + (bends[i + 1]?.wants ?? 0);
    return both > l * 0.98 ? (l * 0.98) / both : 1;
  });
  const points: Point[] = [at(0)];
  for (let i = 1; i + 1 < n; i++) {
    const { tan, wants } = bends[i] as { tan: number; wants: number };
    const t = wants * Math.min(share[i - 1] as number, share[i] as number);
    const [[px, py], [x, y], [qx, qy]] = [at(i - 1), at(i), at(i + 1)];
    if (t < 0.3) {
      points.push([x, y]);
      continue;
    }
    const [a, b] = [long[i - 1] as number, long[i] as number];
    const [ax, ay, bx, by] = [(x - px) / a, (y - py) / a, (qx - x) / b, (qy - y) / b];
    const side = ax * by - ay * bx < 0 ? -1 : 1;
    const r = t / tan;
    // From the middle of the circle, with the start of the bend at angle 0.
    const [cx, cy] = [x - ax * t - ay * side * r, y - ay * t + ax * side * r];
    const turn = atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by);
    const steps = clamp(Math.ceil((r * turn) / 2.5), 2, 24);
    for (let k = 0; k <= steps; k++) {
      const angle = (turn * k) / steps;
      const [on, off] = [sin(angle) * r, cos(angle) * r];
      points.push([cx + ax * on + ay * side * off, cy + ay * on - ax * side * off]);
    }
  }
  points.push(at(n - 1));
  return points;
}
