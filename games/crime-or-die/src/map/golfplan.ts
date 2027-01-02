/**
 * Where the holes of a golf course lie (row 505): 18 where there is room, or else 9. One nine is a plan that was drawn by hand, stretched
 * over the land in the way that suits it best, and then pushed about until no hole lies too close to another one or to the edge. With 18
 * the land is cut in two from the club house, and each half gets a nine that begins and ends there. The plan and its limits come from parts
 * 7 and 9 of docs/crime-or-die/research/58-golf-courses.md. What it looks like is in `golf.ts`.
 */
import type { Point } from "./extras";
import { clamp, cos, type Rng, sin, TAU } from "./num";
import { area, clip, extent, holder, type Poly, spanAt } from "./poly";

export interface Hole {
  par: 3 | 4 | 5;
  /** From the tee to the middle of the green. */
  line: Point[];
}
export interface Course {
  holes: Hole[];
  /** The most metres that two holes are too close, or that one is too close to the edge. 0: everything has its room. */
  fault: number;
}

/** The plan, 460 metres wide and 330 deep. Par and points of every hole. */
const [WIDE, DEEP] = [460, 330] as const;
const PLAN: readonly [par: 3 | 4 | 5, ...points: Point[]][] = [
  [4, [137, 24], [39, 76], [21, 120]],
  [4, [58, 144], [27, 239], [50, 303]],
  [3, [83, 286], [157, 247]],
  [5, [183, 293], [284, 301], [352, 300], [436, 295]],
  [3, [424, 241], [434, 167]],
  [4, [410, 124], [353, 206], [274, 228]],
  [4, [250, 248], [151, 202], [119, 167]],
  [5, [124, 108], [187, 168], [277, 180], [331, 141]],
  [4, [349, 87], [245, 91], [187, 86]],
];
/** Metres that a hole may be long, by its par, on land as big as the plan. */
const LONG = { 3: [60, 100], 4: [130, 215], 5: [215, 300] } as const;
/** Metres between the middles of two holes, from a hole to the edge of the land, to the next tee, and of one straight piece. */
const [APART, EDGE, WALK, PIECE] = [45, 25, 75, 42] as const;
/** Metres from the club house to the first tee and the last green. */
const TO_CLUB = 95;
/** Square metres that 18 holes need. With less it is 9. */
const FOR_18 = 280_000;
/** In how many directions a plan is tried, how many of those are looked at better, and how often a hole is pushed: then, and at last. */
const [WAYS, BEST, TRIED, TRIES] = [12, 3, 700, 4200] as const;
/** A bend turns 50 degrees at most: the product of the two directions. */
const BEND = 0.643;

export const far = ([ax, ay]: Point, [bx, by]: Point): number =>
  Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
export const lengthOf = (line: readonly Point[]): number =>
  line.reduce((sum, p, k) => (k === 0 ? 0 : sum + far(line[k - 1] as Point, p)), 0);

/** Spots along a line, and whether each is near one of its ends. */
export type Dots = [x: number, y: number, isEnd: boolean][];
export function dotsOf(line: readonly Point[], step: number): Dots {
  const out: Dots = [];
  const long = lengthOf(line);
  let done = 0;
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1] as Point, line[k] as Point];
    const d = far(a, b) || 1;
    const n = Math.max(1, Math.round(d / step));
    for (let i = k === 1 ? 0 : 1; i <= n; i++) {
      const at = done + (d * i) / n;
      const t = i / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, at < 14 || long - at < 14]);
    }
    done += d;
  }
  return out;
}

/** What everything is measured by. */
interface Need {
  /** Bigger land: longer holes and more room between them, up to those of a real course. */
  scale: number;
  apart: number;
  edge: number;
  /** The back of the club house. */
  from: Point;
  /** How many metres a spot lies inside the land. */
  inland: (x: number, y: number) => number;
}

/** `from`: the back of the club house, and `way` the direction in which that looks. */
export function planCourse(land: Poly, from: Point, way: Point, rng: Rng): Course {
  const size = area(land);
  const nines = size > FOR_18 ? 2 : 1;
  const scale = clamp(Math.sqrt(size / nines / (WIDE * DEEP)) * 1.06, 0.72, 1.7);
  const need: Need = {
    scale,
    apart: APART * clamp(scale, 0.88, 1.4),
    edge: EDGE * clamp(scale, 0.9, 1.2),
    from,
    inland: depthOf(land),
  };
  const parts = nines === 2 ? halvesOf(land, from, way) : [land];
  const holes = parts.flatMap((part) => nineOn(part, need, rng));
  const fault = push(holes, need, TRIES, rng);
  return { holes, fault };
}

/** The land cut in two from the club house, in the direction that makes both halves about as big. */
function halvesOf(land: Poly, [x, y]: Point, [wx, wy]: Point): Poly[] {
  let best: Poly[] = [];
  let least = Infinity;
  for (let k = -5; k <= 5; k++) {
    const [c, s] = [cos(k * 0.13), sin(k * 0.13)];
    const [dx, dy] = [wx * c - wy * s, wx * s + wy * c];
    const at = -dy * x + dx * y;
    const own = [clip(land, -dy, dx, at, 0), clip(land, dy, -dx, -at, 0)];
    const off = Math.abs(area(own[0] as Poly) - area(own[1] as Poly));
    if (off < least) [best, least] = [own, off];
  }
  return best;
}

/** One nine on a piece of land: every way it can lie is tried, and the best few are pushed about a bit to see which one works. */
function nineOn(part: Poly, need: Need, rng: Rng): Hole[] {
  const own = { ...need, inland: depthOf(part) };
  const spots = openSpots(part, own);
  const all: { holes: Hole[]; score: number }[] = [];
  for (let k = 0; k < WAYS; k++) {
    for (const flip of [false, true]) {
      const holes = laid(part, (k / WAYS) * TAU, flip, need.edge);
      all.push({ holes, score: faultsOf(holes, own) + bareness(holes, spots) });
    }
  }
  all.sort((a, b) => a.score - b.score);
  const tried = all.slice(0, BEST).map(({ holes }) => {
    push(holes, own, TRIED, rng);
    return { holes, score: faultsOf(holes, own) + bareness(holes, spots) };
  });
  return tried.reduce((a, b) => (b.score < a.score ? b : a)).holes;
}

/** The plan over a piece of land, row by row, with its bottom towards `angle`. */
function laid(part: Poly, angle: number, flip: boolean, edge: number): Hole[] {
  const [ux, uy] = [cos(angle), sin(angle)];
  const box = extent(part, ux, uy);
  const high = box.v1 - box.v0 - edge * 2;
  return PLAN.map(([par, ...points]): Hole => {
    const line = points.map(([px, py]): Point => {
      const v = box.v0 + edge + (py / DEEP) * high;
      const [lo, hi] = spanAt(part, ux, uy, v) ?? [box.u0, box.u1];
      const t = flip ? 1 - px / WIDE : px / WIDE;
      const in_ = Math.min(edge * 0.6, (hi - lo) * 0.2);
      const u = lo + in_ + (hi - lo - in_ * 2) * t;
      return [u * ux - v * uy, u * uy + v * ux];
    });
    return { par, line };
  });
}

/** Spots all over the land where there could be a hole. */
function openSpots(part: Poly, { inland, edge }: Need): Point[] {
  const e = extent(part, 1, 0);
  const out: Point[] = [];
  for (let x = e.u0 + 20; x < e.u1; x += 52) {
    for (let y = e.v0 + 20; y < e.v1; y += 52) if (inland(x, y) > edge) out.push([x, y]);
  }
  return out;
}
/** How much land has no hole near it. */
function bareness(holes: readonly Hole[], spots: readonly Point[]): number {
  const dots = holes.flatMap((h) => dotsOf(h.line, 40));
  let sum = 0;
  for (const [x, y] of spots) {
    let least = Infinity;
    for (const [ox, oy] of dots) least = Math.min(least, (x - ox) * (x - ox) + (y - oy) * (y - oy));
    const short = Math.sqrt(least) - 62;
    if (short > 0) sum += short * short * 0.7;
  }
  return sum;
}

/** The spots of a hole in flat lists, and a circle round them: two that lie far apart need no closer look. */
interface Packed {
  x: Float64Array;
  y: Float64Array;
  isEnd: Uint8Array;
  round: Round;
}
function packed(line: readonly Point[], step: number): Packed {
  const dots = dotsOf(line, step);
  return {
    x: Float64Array.from(dots, ([x]) => x),
    y: Float64Array.from(dots, ([, y]) => y),
    isEnd: Uint8Array.from(dots, ([, , isEnd]) => (isEnd ? 1 : 0)),
    round: roundOf(dots),
  };
}
/** How many metres two holes lie too close to each other, at the worst spot. It is asked ten thousands of times. */
function tooNear(a: Packed, b: Packed, apart: number): number {
  let least = 0;
  const { x: bx, y: by, isEnd: be } = b;
  for (let i = 0; i < a.x.length; i++) {
    const x = a.x[i] as number;
    const y = a.y[i] as number;
    const isEnd = a.isEnd[i] === 1;
    const plain = apart * (isEnd ? 0.82 : 1);
    const atEnd = apart * (isEnd ? 0.67 : 0.82);
    for (let k = 0; k < bx.length; k++) {
      const dx = x - (bx[k] as number);
      const dy = y - (by[k] as number);
      const room = be[k] === 1 ? atEnd : plain;
      const d2 = dx * dx + dy * dy;
      if (d2 < room * room) least = Math.max(least, room - Math.sqrt(d2));
    }
  }
  return least;
}

/** Knows how well every hole of a list lies, and keeps up when one of them moves. */
class Judge {
  private readonly dots: Packed[];
  private readonly step: number;
  /** What `wrong` said of each hole since the last one moved. -1: nobody asked yet. */
  private readonly known: Float64Array;
  worst = 0;
  constructor(
    private readonly holes: Hole[],
    private readonly need: Need,
  ) {
    this.step = 19 * need.scale;
    this.dots = holes.map((h) => packed(h.line, this.step));
    this.known = new Float64Array(holes.length).fill(-1);
  }

  /** What is wrong with a hole as it lies now. */
  now(k: number): number {
    const old = this.known[k] as number;
    if (old >= 0) return old;
    const sum = this.wrong(k);
    this.known[k] = sum;
    return sum;
  }

  /** Moves a hole when less than `limit` is wrong with it there. */
  move(k: number, hole: Hole, limit: number) {
    const own = packed(hole.line, this.step);
    const sum = this.wrong(k, hole, own, limit);
    if (!(sum < limit)) return;
    this.holes[k] = hole;
    this.dots[k] = own;
    this.known.fill(-1);
    this.known[k] = sum;
  }

  /**
   * All that is wrong with one hole, in metres too short, squared. It stops as soon as that is `limit` or more, because nothing makes it
   * less again. Then `worst` has not seen all of it.
   */
  wrong(
    k: number,
    { par, line }: Hole = this.holes[k] as Hole,
    own: Packed = this.dots[k] as Packed,
    limit = Infinity,
  ): number {
    const { holes, need } = this;
    const { scale, apart, edge, from, inland } = need;
    let sum = 0;
    const add = (short: number, weight = 1) => {
      if (short > 0) sum += short * short * weight;
    };
    const [cx, cy, cr] = own.round;
    for (let o = 0; o < holes.length; o++) {
      if (o === k) continue;
      const other = this.dots[o] as Packed;
      const [ox, oy, or] = other.round;
      const reach = cr + or + apart;
      if ((cx - ox) * (cx - ox) + (cy - oy) * (cy - oy) > reach * reach) continue;
      const least = tooNear(own, other, apart);
      add(least);
      if (sum >= limit) return sum;
      this.worst = Math.max(this.worst, least);
    }
    let out = 0;
    for (let i = 0; i < own.x.length; i++) {
      const room = edge * (own.isEnd[i] === 1 ? 0.75 : 1);
      out = Math.max(out, room - inland(own.x[i] as number, own.y[i] as number));
    }
    add(out, 2);
    if (sum >= limit) return sum;
    this.worst = Math.max(this.worst, out);
    const long = lengthOf(line);
    add(LONG[par][0] * scale - long);
    add(long - LONG[par][1] * scale);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1] as Point, line[i] as Point];
      const d = far(a, b);
      add(PIECE * scale - d);
      const c = line[i + 1];
      if (!c) continue;
      const way = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
      add((BEND - way / (d * far(b, c) || 1)) * 60);
    }
    // There are carts, so a longer way to the next tee is no disaster.
    const at = k % 9;
    const [next, before] = [holes[k + 1]?.line[0], holes[k - 1]?.line];
    const [tee, green] = [line[0] as Point, line[line.length - 1] as Point];
    if (at < 8 && next) add(far(green, next) - WALK * scale, 0.1);
    if (at > 0 && before) {
      add(far(before[before.length - 1] as Point, tee) - WALK * scale, 0.1);
    }
    if (at === 0) add(far(tee, from) - TO_CLUB * scale, 0.1);
    if (at === 8) add(far(green, from) - TO_CLUB * scale, 0.1);
    return sum;
  }
}
function faultsOf(holes: Hole[], need: Need): number {
  const judge = new Judge(holes, need);
  return holes.reduce((sum, _, k) => sum + judge.wrong(k), 0);
}

/** Moves the holes of a list, or one point of a hole, for as long as that makes it better. Gives back the worst fault that is left. */
function push(holes: Hole[], need: Need, tries: number, rng: Rng): number {
  const judge = new Judge(holes, need);
  for (let t = 0; t < tries; t++) {
    const k = rng.int(holes.length);
    const { par, line } = holes[k] as Hole;
    const old = judge.now(k);
    if (old === 0) continue;
    const reach = (rng.next() < 0.3 ? 26 : 9) * need.scale;
    const [dx, dy] = [rng.range(-reach, reach), rng.range(-reach, reach)];
    const one = rng.next() < 0.45 ? -1 : rng.int(line.length);
    const moved = {
      par,
      line: line.map(([x, y], i): Point => (one < 0 || one === i ? [x + dx, y + dy] : [x, y])),
    };
    // Early on it may also get a bit worse, or it stays stuck behind the first thing in its way.
    const heat = t < tries * 0.5 ? 160 * (1 - t / (tries * 0.5)) : 0;
    judge.move(k, moved, old + heat * rng.next());
  }
  judge.worst = 0;
  for (let k = 0; k < holes.length; k++) judge.wrong(k);
  return judge.worst;
}

type Round = [x: number, y: number, r: number];
function roundOf(dots: Dots): Round {
  let [x, y, r] = [0, 0, 0];
  for (const d of dots) [x, y] = [x + d[0], y + d[1]];
  [x, y] = [x / dots.length, y / dots.length];
  for (const d of dots) r = Math.max(r, (d[0] - x) * (d[0] - x) + (d[1] - y) * (d[1] - y));
  return [x, y, Math.sqrt(r)];
}

/** How many metres a spot lies inside a piece of land, less than 0 outside of it: from a net of spots that are measured once. */
export function depthOf(land: Poly): (x: number, y: number) => number {
  const CELL = 20;
  const e = extent(land, 1, 0);
  const [x0, y0] = [e.u0 - CELL * 3, e.v0 - CELL * 3];
  const [nx, ny] = [Math.ceil((e.u1 - x0) / CELL) + 4, Math.ceil((e.v1 - y0) / CELL) + 4];
  const isOn = holder(land);
  const net = new Float64Array(nx * ny);
  // A coast has a point every few metres: every second one is enough here.
  const n = Math.floor(land.x.length / 2);
  const [px, py] = [
    Float64Array.from({ length: n }, (_, k) => land.x[k * 2] as number),
    Float64Array.from({ length: n }, (_, k) => land.y[k * 2] as number),
  ];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const [x, y] = [x0 + i * CELL, y0 + j * CELL];
      let least = Infinity;
      for (let k = 0; k < n; k++) {
        const m = k + 1 === n ? 0 : k + 1;
        const ax = px[k] as number;
        const ay = py[k] as number;
        const ex = (px[m] as number) - ax;
        const ey = (py[m] as number) - ay;
        const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
        const dx = ax + ex * t - x;
        const dy = ay + ey * t - y;
        const d = dx * dx + dy * dy;
        if (d < least) least = d;
      }
      net[j * nx + i] = Math.sqrt(least) * (isOn(x, y) ? 1 : -1);
    }
  }
  const at = (i: number, j: number): number =>
    net[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)] as number;
  return (x, y) => {
    const [gx, gy] = [(x - x0) / CELL, (y - y0) / CELL];
    const [i, j] = [Math.floor(gx), Math.floor(gy)];
    const [s, t] = [clamp(gx - i, 0, 1), clamp(gy - j, 0, 1)];
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * s;
    return top + (at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * s - top) * t;
  };
}
