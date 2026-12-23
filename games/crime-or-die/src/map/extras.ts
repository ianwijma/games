/** What lies on top of the lots: alleys, paths, sports fields and things with their own place. */
import { bytes, floats } from "./grow";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import { area, clip, holds, oriented, type Poly, PolyList } from "./poly";
import { type Airfield, SPOT } from "./types";

export type Point = [number, number];

export const polyOf = (points: Point[]): Poly => ({
  x: points.map((p) => p[0]),
  y: points.map((p) => p[1]),
  tag: points.map(() => 0),
});

export const pointsOf = (p: Poly): Point[] => p.x.map((x, i): Point => [x, p.y[i] as number]);

/** Rounds the corners off a line: every round of this halves how sharp they are. */
export function smooth(points: Point[], closed: boolean, times = 2): Point[] {
  let now = points;
  for (let t = 0; t < times && now.length > 2; t++) {
    const next: Point[] = closed ? [] : [now[0] as Point];
    const last = closed ? now.length : now.length - 1;
    for (let i = 0; i < last; i++) {
      const [ax, ay] = now[i] as Point;
      const [bx, by] = now[(i + 1) % now.length] as Point;
      next.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      next.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    if (!closed) next.push(now[now.length - 1] as Point);
    now = next;
  }
  return now;
}

/** A closed line with every corner turned into a bend of about this radius. */
export function rounded(points: Point[], radius: number): Point[] {
  const n = points.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i] as Point;
    const [a, b] = [points[(i + n - 1) % n] as Point, points[(i + 1) % n] as Point].map(
      ([px, py]): Point => {
        const len = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y)) || 1;
        const t = Math.min(radius, len * 0.45) / len;
        return [x + (px - x) * t, y + (py - y) * t];
      },
    ) as [Point, Point];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const [p, q, r] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      out.push([a[0] * p + x * q + b[0] * r, a[1] * p + y * q + b[1] * r]);
    }
  }
  return out;
}

/**
 * An open line with every corner turned into a bend of this radius, or as wide as fits. It can differ
 * per corner.
 */
export function bendy(points: Point[], radius: number | ((corner: number) => number)): Point[] {
  const n = points.length;
  if (n < 3) return points;
  const out: Point[] = [points[0] as Point];
  for (let i = 1; i + 1 < n; i++) {
    const [px, py] = points[i - 1] as Point;
    const [x, y] = points[i] as Point;
    const [qx, qy] = points[i + 1] as Point;
    const [a, b] = [
      Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)) || 1,
      Math.sqrt((qx - x) * (qx - x) + (qy - y) * (qy - y)) || 1,
    ];
    const [ax, ay, bx, by] = [(x - px) / a, (y - py) / a, (qx - x) / b, (qy - y) / b];
    const c = clamp(ax * bx + ay * by, -0.98, 1);
    const wide = typeof radius === "number" ? radius : radius(i);
    // From the corner to where the bend begins.
    const t = Math.min(wide * Math.sqrt((1 - c) / (1 + c)), a * 0.49, b * 0.49);
    if (t < 1) {
      out.push([x, y]);
      continue;
    }
    const steps = c > 0.9 ? 3 : c > 0.5 ? 5 : 8;
    for (let k = 0; k <= steps; k++) {
      const s = k / steps;
      const [p, q, r] = [(1 - s) * (1 - s), 2 * s * (1 - s), s * s];
      out.push([
        (x - ax * t) * p + x * q + (x + bx * t) * r,
        (y - ay * t) * p + y * q + (y + by * t) * r,
      ]);
    }
  }
  out.push(points[n - 1] as Point);
  return out;
}

export function circle(x: number, y: number, r: number, corners = 16): Point[] {
  return Array.from({ length: corners }, (_, i): Point => {
    const a = (i / corners) * TAU;
    return [x + cos(a) * r, y + sin(a) * r];
  });
}

/** A round shape with bumps, for ponds and clearings. */
export function blob(x: number, y: number, r: number, rng: Rng): Point[] {
  const points = Array.from({ length: 9 }, (_, i): Point => {
    const a = (i / 9) * TAU;
    const d = r * rng.range(0.72, 1.12);
    return [x + cos(a) * d, y + sin(a) * d];
  });
  return smooth(points, true, 2);
}

export class Extras {
  readonly paths = new PolyList();
  pathCount = 0;
  readonly fields = floats();
  readonly spots = floats();
  readonly spotKind = bytes();
  readonly airfields: Airfield[] = [];
  /** Dirt tracks through the fields, from end to end. */
  readonly tracks: [Point, Point][] = [];
  /** x, y and radius of water where `along` puts nothing. */
  pond: [number, number, number] | null = null;
  /** The land `along` stays on. */
  land: Poly | null = null;

  private fits(x: number, y: number): boolean {
    if (this.land && !holds(this.land, x, y)) return false;
    if (!this.pond) return true;
    const [px, py, r] = this.pond;
    return (x - px) * (x - px) + (y - py) * (y - py) >= r * r;
  }

  path(points: Point[] | Poly, kind: number) {
    const p = Array.isArray(points) ? polyOf(points) : points;
    if (p.x.length < 3) return;
    this.paths.push(p, kind);
    this.pathCount++;
  }

  /** A strip of the same width along a line, with neat corners. */
  stroke(points: Point[], closed: boolean, half: number, kind: number) {
    const n = points.length;
    if (n < 2) return;
    const left: Point[] = [];
    const right: Point[] = [];
    for (let i = 0; i < n; i++) {
      const at = points[i] as Point;
      const before = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)] as Point;
      const after = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)] as Point;
      let dx = after[0] - before[0];
      let dy = after[1] - before[1];
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= len;
      dy /= len;
      left.push([at[0] - dy * half, at[1] + dx * half]);
      right.push([at[0] + dy * half, at[1] - dx * half]);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.path([right[i] as Point, right[j] as Point, left[j] as Point, left[i] as Point], kind);
    }
  }

  spot(kind: number, x: number, y: number, dx = 1, dy = 0, floor = 0) {
    this.spots.push(x, y, dx, dy, floor);
    this.spotKind.push(kind);
  }

  /** Ground with water next to it: the sides that end in the water show a wall. */
  deck(points: Point[], kind: number, wet: (side: number) => boolean = () => true) {
    const p = oriented(polyOf(points));
    // Turned round, side i lies elsewhere in the list.
    const turned = area(polyOf(points)) < 0;
    const n = p.x.length;
    p.tag = p.x.map((_, i) => (wet(turned ? (n * 2 - 2 - i) % n : i) ? 1 : 0));
    this.path(p, kind);
  }

  field(x: number, y: number, ux: number, uy: number, width: number, depth: number, sport: number) {
    this.fields.push(x, y, ux, uy, width, depth, sport);
  }

  /** The same thing every so many metres along a line, `off` metres to its left and right in turn. */
  along(points: Point[], closed: boolean, every: number, off: number, kind: number, start = 0.5) {
    let next = every * start;
    let side = 1;
    const n = points.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [ax, ay] = points[i] as Point;
      const [bx, by] = points[(i + 1) % n] as Point;
      const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
      if (len === 0) continue;
      const ux = (bx - ax) / len;
      const uy = (by - ay) / len;
      while (next <= len) {
        const x = ax + ux * next - uy * off * side;
        const y = ay + uy * next + ux * off * side;
        if (this.fits(x, y)) this.spot(kind, x, y, ux * side, uy * side);
        side = -side;
        next += every;
      }
      next -= len;
    }
  }

  /** What you find in a hidden court: a camp, a hatch that leads somewhere, or a quiet garden. */
  court(x: number, y: number, ux: number, uy: number, half: number, poor: boolean, rng: Rng) {
    const at = (u: number, v: number): Point => [x + u * ux - v * uy, y + u * uy + v * ux];
    const put = (kind: number, u: number, v: number, dx = ux, dy = uy) =>
      this.spot(kind, ...at(u, v), dx, dy);
    const edge = half - 2.5;
    const dice = rng.next();
    if (dice < (poor ? 0.55 : 0.2)) {
      put(SPOT.fire, 0, 0);
      const tents = 2 + rng.int(3);
      for (let i = 0; i < tents; i++) {
        const a = ((i + rng.range(0.1, 0.4)) / tents) * TAU;
        put(SPOT.tent, cos(a) * edge * 0.8, sin(a) * edge * 0.8, cos(a), sin(a));
        put(SPOT.person, cos(a + 0.7) * 2.6, sin(a + 0.7) * 2.6, cos(a), sin(a));
      }
      put(SPOT.crate, edge, edge);
    } else if (dice < (poor ? 0.8 : 0.45)) {
      put(SPOT.hatch, rng.range(-0.4, 0.4) * edge, rng.range(-0.4, 0.4) * edge);
      put(SPOT.crate, -edge, edge);
      put(SPOT.crate, -edge + 1.8, edge);
      put(SPOT.crate, edge, -edge);
    } else {
      put(SPOT.tree, 0, 0);
      put(SPOT.bench, 0, edge);
      put(SPOT.bench, 0, -edge);
      put(SPOT.bush, edge, edge);
      put(SPOT.bush, -edge, -edge);
      put(SPOT.lamp, edge, -edge);
    }
  }
}

/** The part of a shape between two lines across the direction (nx, ny). */
export const band = (p: Poly, nx: number, ny: number, from: number, to: number): Poly =>
  clip(clip(p, nx, ny, from, 0), -nx, -ny, -to, 0);
