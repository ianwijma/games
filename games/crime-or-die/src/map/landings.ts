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
    /** Per row of squares where the coast crosses its middle. Every piece of the coast only looks at the rows that it reaches. */
    const rows: number[][] = Array.from({ length: this.high }, () => []);
    const rowOf = (y: number) => Math.floor((y - this.y0) / CELL);
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n;
      const [ax, ay] = [shore[k * 2] as number, shore[k * 2 + 1] as number];
      const [bx, by] = [shore[m * 2] as number, shore[m * 2 + 1] as number];
      const last = Math.min(this.high - 1, rowOf(Math.max(ay, by)) + 1);
      for (let j = Math.max(0, rowOf(Math.min(ay, by)) - 1); j <= last; j++) {
        const y = this.y0 + (j + 0.5) * CELL;
        if (ay > y !== by > y) rows[j]?.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    for (const [j, cuts] of rows.entries()) {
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
  /** The last few that `from` gave, by their first square. Not all of them: each has two numbers for every square of the sea. */
  private readonly lately = new Map<number, Field>();
  /** Metres over water from there to everywhere. It is the same from every spot in one square. */
  from(x: number, y: number): Field {
    const first = this.at(x, y);
    const old = this.lately.get(first);
    if (old) return old;
    const most = Math.min(LATELY, Math.floor(SQUARES / this.shut.length));
    const [oldest] = this.lately.keys();
    if (this.lately.size >= most && oldest !== undefined) this.lately.delete(oldest);
    const field = this.fieldOf(first);
    this.lately.set(first, field);
    return field;
  }
  private fieldOf(first: number): Field {
    const { wide, high, shut } = this;
    const all = new Float32Array(wide * high).fill(Number.POSITIVE_INFINITY);
    const by = new Int32Array(wide * high).fill(-1);
    // Squares in the order of how far they are, in steps of a quarter of a square.
    const step = CELL / 4;
    const rows: number[][] = first < 0 ? [] : [[first]];
    if (first >= 0) all[first] = 0;
    let d = 0;
    /**
     * Goes on until it knows how far this square is, and no further: most landings lie close to each other, and the sea is big. All that is
     * still to come lies at least `d` steps away, so a square that is closer does not change again.
     */
    const reach = (goal: number) => {
      for (; d < rows.length && (all[goal] as number) > d * step; d++) {
        const row = rows[d];
        // It grows while it goes.
        for (let n = 0; row && n < row.length; n++) {
          const c = row[n] as number;
          const far = all[c] as number;
          if (far < d * step - 0.01) continue;
          const i = c % wide;
          const j = (c - i) / wide;
          for (let k = 0; k < 8; k++) {
            const p = i + (AROUND_X[k] as number);
            const q = j + (AROUND_Y[k] as number);
            if (p < 0 || q < 0 || p >= wide || q >= high) continue;
            const to = q * wide + p;
            const next = far + (k < 4 ? 1 : DIAGONAL) * CELL;
            if (shut[to] !== 0 || next >= (all[to] as number) - 0.01) continue;
            all[to] = next;
            by[to] = c;
            const at = Math.floor(next / step);
            while (rows.length <= at) rows.push([]);
            (rows[at] as number[]).push(to);
          }
        }
        // Nothing comes back to it.
        if (row) row.length = 0;
      }
    };
    return {
      to: (px, py) => {
        const c = this.at(px, py);
        if (c < 0) return Number.POSITIVE_INFINITY;
        reach(c);
        return all[c] as number;
      },
      way: (px, py) => {
        const out: Point[] = [];
        const goal = this.at(px, py);
        if (goal >= 0) reach(goal);
        for (let c = goal; c >= 0; c = by[c] as number) out.push(this.middle(c));
        return out;
      },
    };
  }
}
/**
 * How many of those it keeps, and how many squares they may have together: 32 MB. The same landing is tried with one after another on the
 * other side, so a few is enough. With hundreds of islands the sea is so big that it only keeps the last one.
 */
const [LATELY, SQUARES] = [8, 4_000_000] as const;
interface Field {
  to: (x: number, y: number) => number;
  /** From there back to where it began, square by square. */
  way: (x: number, y: number) => Point[];
}
const DIAGONAL = Math.sqrt(2);
/** The eight squares round one: first the four beside it, and then the four at its corners. Of two ways that are as long the first one wins. */
const AROUND_X = Int8Array.of(1, -1, 0, 0, 1, 1, -1, -1);
const AROUND_Y = Int8Array.of(0, 0, 1, -1, 1, -1, 1, -1);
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

/** What all lines of a city look at, its roads and its sea: make it once, and let it go when the lines are there. It is big. */
export class Sea {
  readonly roads: Roads;
  readonly water: Water;
  constructor(city: City, harbours: readonly { x: number; y: number }[]) {
    this.roads = new Roads(city);
    this.water = new Water(city, harbours);
  }
}

/**
 * The best routes of a city, the one that saves the most time first. `shores`: where a landing could be. Whether it really fits
 * there is for who builds it to say, so there is more than one.
 */
export function routesOf(
  { roads, water }: Sea,
  shores: readonly Shore[],
  /** One of the shores: only the routes that begin there. */
  only: Shore | null = null,
): Route[] {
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
