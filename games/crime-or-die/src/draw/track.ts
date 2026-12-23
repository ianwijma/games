/** The rails of a line: where they are at any distance, how high, and how far apart. */
import { RAIL_STRIDE, type TransitLine } from "../map/index";
import { type Colour, PATTERN, type Solids } from "./solids";

/** A spot on a line: where, which way it runs, how high the rails are and how far apart the tracks. */
export interface Spot {
  /** Metres from the start of the line. */
  d: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  high: number;
  apart: number;
}

/** The path of a line, to find any spot on it by its distance from the start. */
export class Track {
  private readonly at: number[] = [0];
  private readonly path: Float32Array;
  private readonly rails: Float32Array;
  readonly long: number;
  constructor(line: Pick<TransitLine, "path" | "rails">) {
    this.path = line.path;
    this.rails = line.rails;
    let run = 0;
    for (let i = 2; i < this.path.length; i += 2) {
      run += Math.hypot(this.px(i) - this.px(i - 2), this.py(i) - this.py(i - 2));
      this.at.push(run);
    }
    this.long = run;
  }
  private px(i: number): number {
    return this.path[i] as number;
  }
  private py(i: number): number {
    return this.path[i + 1] as number;
  }
  /** How high the rails are, and metres from the middle to each track. Nothing for a bus. */
  private lie(d: number): [high: number, apart: number] {
    const { rails } = this;
    let [lo, hi] = [0, rails.length / RAIL_STRIDE - 2];
    if (hi < 0) return [0, 0];
    const far = (k: number) => rails[k * RAIL_STRIDE] as number;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (far(mid) <= d) lo = mid;
      else hi = mid - 1;
    }
    const t = Math.min(1, Math.max(0, (d - far(lo)) / (far(lo + 1) - far(lo) || 1)));
    const mix = (i: number) => {
      const [p, q] = [rails[lo * RAIL_STRIDE + i], rails[(lo + 1) * RAIL_STRIDE + i]];
      return (p as number) + ((q as number) - (p as number)) * t;
    };
    return [mix(1), mix(2)];
  }
  spot(d: number): Spot {
    const { at } = this;
    let [lo, hi] = [0, at.length - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((at[mid] as number) <= d) lo = mid;
      else hi = mid - 1;
    }
    const [a, b] = [at[lo] as number, at[lo + 1] as number];
    const t = Math.min(1, Math.max(0, (d - a) / (b - a || 1)));
    const [ex, ey] = [this.px(lo * 2 + 2) - this.px(lo * 2), this.py(lo * 2 + 2) - this.py(lo * 2)];
    const len = Math.hypot(ex, ey) || 1;
    const [high, apart] = this.lie(d);
    return {
      d,
      x: this.px(lo * 2) + ex * t,
      y: this.py(lo * 2) + ey * t,
      dx: ex / len,
      dy: ey / len,
      high,
      apart,
    };
  }
  /** Spots from one distance to another: both ends, and every point where the line or its rails bend. */
  part(from: number, to: number, most = Infinity): Spot[] {
    const bends = this.at.filter((d) => d > from + 0.2 && d < to - 0.2);
    for (let i = 0; i < this.rails.length; i += RAIL_STRIDE) {
      const d = this.rails[i] as number;
      if (d > from + 0.2 && d < to - 0.2) bends.push(d);
    }
    const stops = [from, ...bends.sort((a, b) => a - b), to];
    const out: Spot[] = [];
    let last: number | undefined;
    for (const d of stops) {
      if (last !== undefined) {
        if (d - last < 0.3 && d !== to) continue;
        const parts = Math.ceil((d - last) / most);
        for (let k = 1; k < parts; k++) out.push(this.spot(last + ((d - last) * k) / parts));
      }
      // In a bend the direction lies halfway that of the two pieces, or the strips would not meet.
      const [p, q] = [this.spot(Math.max(0, d - 0.1)), this.spot(Math.min(this.long, d + 0.1))];
      const [dx, dy] = [p.dx + q.dx, p.dy + q.dy];
      const len = Math.hypot(dx, dy) || 1;
      out.push({ ...this.spot(d), dx: dx / len, dy: dy / len });
      last = d;
    }
    return out;
  }
}

/** The spot `off` metres to the left of the line. */
export const beside = (p: Spot, off: number): [number, number] => [
  p.x - p.dy * off,
  p.y + p.dx * off,
];

/** Something that differs along the line, like how far a track lies from the middle. */
type Along = number | ((p: Spot) => number);
const value = (v: Along, p: Spot) => (typeof v === "number" ? v : v(p));

/** A bar that follows the rails, `off` metres to their left. Heights count from the rails. */
export function bar(
  s: Solids,
  spots: Spot[],
  off: Along,
  [z0, z1]: readonly [number, number],
  width: Along,
  colour: Colour,
  pattern: number = PATTERN.plain,
) {
  for (let i = 0; i + 1 < spots.length; i++) {
    const [p, q] = [spots[i] as Spot, spots[i + 1] as Spot];
    const wide = (value(width, p) + value(width, q)) / 2;
    if (wide < 0.05) continue;
    const z = (z0 + z1) / 2;
    s.at(0, 0).beam(
      [...beside(p, value(off, p)), p.high + z],
      [...beside(q, value(off, q)), q.high + z],
      wide,
      colour,
      pattern,
      z1 - z0,
    );
  }
}
