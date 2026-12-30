/**
 * Where the ferry goes (row 493): the two spots on the coast between which it saves the most time compared with driving, and its
 * way over the water. It looks at a finished city, so the same city always gets the same ferry. See docs/crime-or-die/ferry.md.
 */
import type { Point } from "./extras";
import { polyAt } from "./poly";
import type { City } from "./types";

/** A spot on the coast where a landing could be: straight out from there is the sea. */
export interface Shore {
  island: number;
  /** Which piece of the shore. */
  i: number;
  x: number;
  y: number;
  /** Which way the sea is. */
  ox: number;
  oy: number;
}
export interface Route {
  from: Shore;
  to: Shore;
  /** Metres over the water, and by road. The last one is a guess: see `Roads`. */
  long: number;
  road: number;
  /** Seconds that it is faster than a fast driver, without waiting. */
  gain: number;
  /** Over the water, from the one front to the other, in metres of the map. Where they are once somebody built them. */
  path: (from: Spot, to: Spot) => Point[];
}
export type Spot = Pick<Shore, "x" | "y" | "ox" | "oy">;

/** Metres per second of the ferry, and of a fast driver on average. Seconds to get on and off again. */
export const [SAILS, DRIVES, BOARDS] = [25, 25, 40] as const;
/** Metres of a square of the sea. */
const CELL = 80;
/** Metres that it keeps from the shore and from a bridge, and from the middle of a harbour. */
const [CLEAR, BESIDE] = [110, 210] as const;
/** Metres straight out from a landing to its first bend. It is long, so it needs room to turn. */
export const STRAIGHT = 300;
/** Seconds of a crossing that is long enough. Every second more has to save this much more: nobody wants to sit there for ever. */
const [ENOUGH, BORED] = [150, 0.8] as const;
/** A way along streets is so much longer than a straight line. */
const WINDS = 1.35;

const far = (ax: number, ay: number, bx: number, by: number): number =>
  Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));

/**
 * How far it is by road from one spot to another, without looking for the way: on an island straight on and a bit more, and over the
 * bridges. Close enough to choose by, and a thousand times quicker than the real way along all streets.
 */
class Roads {
  private readonly ends: { island: number; x: number; y: number }[] = [];
  /** Metres from every end of a bridge to every other one. */
  private readonly between: Float64Array;
  constructor(city: City) {
    const { ends } = this;
    const longs: number[] = [];
    for (const { from, to, line } of city.bridges) {
      let long = 0;
      for (let k = 3; k + 1 < line.length; k += 3) {
        const [ax, ay, bx, by] = [line[k - 3], line[k - 2], line[k], line[k + 1]] as Four;
        long += far(ax, ay, bx, by);
      }
      const last = line.length - 3;
      ends.push({ island: from, x: line[0] as number, y: line[1] as number });
      ends.push({ island: to, x: line[last] as number, y: line[last + 1] as number });
      longs.push(long);
    }
    const n = ends.length;
    const d = new Float64Array(n * n).fill(Number.POSITIVE_INFINITY);
    ends.forEach((a, i) => {
      ends.forEach((b, j) => {
        if (a.island === b.island) d[i * n + j] = far(a.x, a.y, b.x, b.y) * WINDS;
      });
    });
    longs.forEach((long, k) => {
      const [i, j] = [k * 2, k * 2 + 1];
      d[i * n + j] = Math.min(d[i * n + j] as number, long);
      d[j * n + i] = d[i * n + j] as number;
    });
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const over = (d[i * n + k] as number) + (d[k * n + j] as number);
          if (over < (d[i * n + j] as number)) d[i * n + j] = over;
        }
      }
    }
    this.between = d;
  }
  from(a: Shore, b: Shore): number {
    const { ends, between } = this;
    let best = Number.POSITIVE_INFINITY;
    ends.forEach((p, i) => {
      if (p.island !== a.island) return;
      const first = far(a.x, a.y, p.x, p.y) * WINDS;
      ends.forEach((q, j) => {
        if (q.island !== b.island) return;
        const all = first + (between[i * ends.length + j] as number);
        best = Math.min(best, all + far(b.x, b.y, q.x, q.y) * WINDS);
      });
    });
    return best;
  }
}
type Four = [number, number, number, number];

/** The sea as squares, with everything in it that a ferry stays away from. */
class Water {
  private readonly x0: number;
  private readonly y0: number;
  private readonly wide: number;
  private readonly high: number;
  /** 0: free. */
  private readonly shut: Uint8Array;

  constructor(city: City, harbours: readonly { x: number; y: number }[]) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { shore } of city.islands) {
      for (let i = 0; i < shore.length; i += 2) {
        const [x, y] = [shore[i] as number, shore[i + 1] as number];
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
    }
    const more = 400;
    [this.x0, this.y0] = [x0 - more, y0 - more];
    this.wide = Math.ceil((x1 - x0 + more * 2) / CELL);
    this.high = Math.ceil((y1 - y0 + more * 2) / CELL);
    this.shut = new Uint8Array(this.wide * this.high);
    for (const { shore } of city.islands) this.land(shore);
    for (const { shore } of city.islands) this.along(shore, 2, CLEAR, true);
    for (const { line } of city.bridges) this.along(line, 3, CLEAR, false);
    for (const { x, y } of harbours) this.round(x, y, BESIDE);
    // What sticks out into the sea: a runway, a pier, a wall of stone.
    for (const { paths, shore } of city.islands) {
      const box = boxOf(shore);
      for (let n = 0; n < paths.kind.length; n++) {
        const { x, y } = polyAt(paths, n);
        const [px, py] = [x[0] as number, y[0] as number];
        if (px > box[0] && px < box[2] && py > box[1] && py < box[3]) continue;
        x.forEach((v, k) => {
          this.round(v, y[k] as number, CLEAR);
        });
      }
    }
  }
  /** Every square whose middle lies on land. */
  private land(shore: ArrayLike<number>) {
    const n = shore.length / 2;
    for (let j = 0; j < this.high; j++) {
      const y = this.y0 + (j + 0.5) * CELL;
      const cuts: number[] = [];
      for (let k = 0; k < n; k++) {
        const m = (k + 1) % n;
        const [ax, ay] = [shore[k * 2] as number, shore[k * 2 + 1] as number];
        const [bx, by] = [shore[m * 2] as number, shore[m * 2 + 1] as number];
        if (ay > y !== by > y) cuts.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const [from, to] = [cuts[k] as number, cuts[k + 1] as number];
        const i0 = Math.max(0, Math.ceil((from - this.x0) / CELL - 0.5));
        for (let i = i0; i < this.wide && this.x0 + (i + 0.5) * CELL < to; i++) {
          this.shut[j * this.wide + i] = 1;
        }
      }
    }
  }
  private round(x: number, y: number, r: number) {
    const cell = (v: number) => Math.floor(v / CELL);
    const [i0, i1] = [cell(x - r - this.x0), cell(x + r - this.x0)];
    const [j0, j1] = [cell(y - r - this.y0), cell(y + r - this.y0)];
    for (let j = Math.max(0, j0); j <= Math.min(this.high - 1, j1); j++) {
      for (let i = Math.max(0, i0); i <= Math.min(this.wide - 1, i1); i++) {
        const [px, py] = this.middle(j * this.wide + i);
        if (far(x, y, px, py) < r) this.shut[j * this.wide + i] = 1;
      }
    }
  }
  /** Everything close to a line of points. */
  private along(line: ArrayLike<number>, stride: number, r: number, closed: boolean) {
    const n = line.length / stride;
    for (let k = 0; k < (closed ? n : n - 1); k++) {
      const m = (k + 1) % n;
      const [ax, ay] = [line[k * stride] as number, line[k * stride + 1] as number];
      const [bx, by] = [line[m * stride] as number, line[m * stride + 1] as number];
      const steps = Math.max(1, Math.ceil(far(ax, ay, bx, by) / (CELL * 0.6)));
      for (let s = 0; s < steps; s++) {
        this.round(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps, r);
      }
    }
  }
  private middle(c: number): Point {
    const i = c % this.wide;
    return [this.x0 + (i + 0.5) * CELL, this.y0 + ((c - i) / this.wide + 0.5) * CELL];
  }
  private at(x: number, y: number): number {
    const [i, j] = [Math.floor((x - this.x0) / CELL), Math.floor((y - this.y0) / CELL)];
    return i < 0 || j < 0 || i >= this.wide || j >= this.high ? -1 : j * this.wide + i;
  }
  free(x: number, y: number): boolean {
    const c = this.at(x, y);
    return c >= 0 && this.shut[c] === 0;
  }
  /** Whether nothing is in the way of a straight line. */
  sees([ax, ay]: Point, [bx, by]: Point): boolean {
    const steps = Math.max(1, Math.ceil(far(ax, ay, bx, by) / (CELL * 0.4)));
    for (let s = 0; s <= steps; s++) {
      if (!this.free(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps)) return false;
    }
    return true;
  }
  /** Metres over water from there to everywhere. */
  from(x: number, y: number): Field {
    const { wide, high, shut } = this;
    const all = new Float32Array(wide * high).fill(Number.POSITIVE_INFINITY);
    const by = new Int32Array(wide * high).fill(-1);
    const first = this.at(x, y);
    // Squares in the order of how far they are, in steps of a quarter of a square.
    const step = CELL / 4;
    const rows: number[][] = first < 0 ? [] : [[first]];
    if (first >= 0) all[first] = 0;
    for (let d = 0; d < rows.length; d++) {
      for (const c of rows[d] ?? []) {
        if ((all[c] as number) < d * step - 0.01) continue;
        const i = c % wide;
        const j = (c - i) / wide;
        for (const [di, dj, cost] of AROUND) {
          const [p, q] = [i + di, j + dj];
          if (p < 0 || q < 0 || p >= wide || q >= high) continue;
          const to = q * wide + p;
          const next = (all[c] as number) + cost * CELL;
          if (shut[to] !== 0 || next >= (all[to] as number) - 0.01) continue;
          all[to] = next;
          by[to] = c;
          const row = Math.floor(next / step);
          const list = rows[row];
          if (list) list.push(to);
          else rows[row] = [to];
        }
      }
    }
    return {
      to: (px, py) => {
        const c = this.at(px, py);
        return c < 0 ? Number.POSITIVE_INFINITY : (all[c] as number);
      },
      way: (px, py) => {
        const out: Point[] = [];
        for (let c = this.at(px, py); c >= 0; c = by[c] as number) out.push(this.middle(c));
        return out;
      },
    };
  }
}
interface Field {
  to: (x: number, y: number) => number;
  /** From there back to where it began, square by square. */
  way: (x: number, y: number) => Point[];
}
const DIAGONAL = Math.sqrt(2);
const AROUND = [
  ...[[1, 0, 1] as const, [-1, 0, 1] as const, [0, 1, 1] as const, [0, -1, 1] as const],
  ...[[1, 1, DIAGONAL] as const, [1, -1, DIAGONAL] as const],
  ...[[-1, 1, DIAGONAL] as const, [-1, -1, DIAGONAL] as const],
];
function boxOf(shore: ArrayLike<number>): Four {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < shore.length; i += 2) {
    const [x, y] = [shore[i] as number, shore[i + 1] as number];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  return [x0, y0, x1, y1];
}

/** Where it may turn after it left the shore. */
const outOf = ({ x, y, ox, oy }: Spot): Point => [x + ox * STRAIGHT, y + oy * STRAIGHT];

/**
 * The best routes of a city, the one that saves the most time first. `shores`: where a landing could be. Whether it really fits
 * there is for who builds it to say, so there is more than one.
 */
export function routesOf(
  city: City,
  shores: readonly Shore[],
  harbours: readonly { x: number; y: number }[],
  /** One of the shores: only the routes that begin there. */
  only: Shore | null = null,
): Route[] {
  const roads = new Roads(city);
  const water = new Water(city, harbours);
  const open = shores.filter((s) => water.free(...outOf(s)));
  const found: Route[] = [];
  for (const [n, a] of open.entries()) {
    if (only && a !== only) continue;
    const others = open.slice(n + 1).filter((b) => b.island !== a.island);
    if (others.length === 0) continue;
    const field = water.from(...outOf(a));
    for (const b of others) {
      const over = field.to(...outOf(b)) + STRAIGHT * 2;
      if (!Number.isFinite(over)) continue;
      const road = roads.from(a, b);
      const gain = road / DRIVES - over / SAILS - BOARDS;
      const path = (p: Spot, q: Spot) => {
        const back = water.from(...outOf(p)).way(...outOf(q));
        return wayFor(water, p, q, back.reverse());
      };
      found.push({ from: a, to: b, long: over, road, gain, path });
    }
  }
  const worth = ({ gain, long }: Route) => gain - Math.max(0, long / SAILS - ENOUGH) * BORED;
  return found.sort((p, q) => worth(q) - worth(p) || p.from.i - q.from.i || p.to.i - q.to.i);
}

/** The cosine of the sharpest bend in a way: 1 is straight on, and -1 is right back. */
export function sharpest(path: readonly Point[]): number {
  let least = 1;
  for (let k = 1; k + 1 < path.length; k++) {
    const [[ax, ay], [bx, by], [cx, cy]] = path.slice(k - 1, k + 2) as [Point, Point, Point];
    const both = far(ax, ay, bx, by) * far(bx, by, cx, cy) || 1;
    least = Math.min(least, ((bx - ax) * (cx - bx) + (by - ay) * (cy - by)) / both);
  }
  return least;
}

/** Straight out of the one landing, with as few bends as there can be, and straight into the other one. */
function wayFor(water: Water, from: Spot, to: Spot, squares: Point[]): Point[] {
  const all = [outOf(from), ...squares.slice(1, -1), outOf(to)];
  const out: Point[] = [[from.x, from.y]];
  for (let k = 0; k < all.length; ) {
    out.push(all[k] as Point);
    let next = k + 1;
    for (let m = all.length - 1; m > next; m--) {
      if (!water.sees(all[k] as Point, all[m] as Point)) continue;
      next = m;
      break;
    }
    k = next;
  }
  out.push([to.x, to.y]);
  return out;
}
