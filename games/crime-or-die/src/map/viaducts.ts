/**
 * Step 5d: highways on legs. The road below stays as it is, with its side streets, and the highway runs
 * over it without a single crossing. Where a big road crosses there is an interchange: ramps down on both
 * sides. Over the elevated railway and over another highway it climbs one level more. The numbers come
 * from docs/crime-or-die/research/44.
 */
import { type Point, smooth } from "./extras";
import { Ways } from "./network";
import { clamp } from "./num";
import {
  type Crossing,
  type Network,
  ROAD,
  type Transit,
  VIADUCT_STRIDE,
  type Viaduct,
  type ViaductRamp,
  type Widths,
} from "./types";

/**
 * What a map needs to get highways on legs. They are switched off for now, because they look like a deck
 * put on top of a street. Not in the list of settings, so no panel, link or preset turns them on.
 */
export const RAISED = { viaducts: true, "interchange-gap": 800 };

/** How high the deck lies above the road, and above the rails and another deck. In metres. */
export const DECK_HIGH = 7;
const [OVER_RAILS, OVER_DECK] = [13.4, 6.6];
/** The steepest it gets: 8 metres in a hundred, as on a real ramp in a city. */
const STEEP = 0.08;
/** What is lower than this stands in the way of a side street. */
const LOW = 5.7;
/** Between the points of a deck. */
const STEP = 6;
/** From where a ramp leaves the deck to where it goes down, and how wide it is to each side. */
const ASIDE = 34;
export const RAMP_HALF = 1.95;
/** What the deck leaves free on both sides for its ramps, and the least a road needs for that. */
const BESIDE = 4.6;
const NARROWEST = 11;
/** Room before a crossing for a car to stop, and after it. */
const [BEFORE, AFTER] = [16, 9];
/** The shortest deck, in metres. */
const SHORTEST = 420;
/** Metres from one leg to the next. */
const LEGS = 27;

export interface Spot {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
}

/** A line through the air, to measure along. */
export class Highline {
  readonly at: number[] = [0];
  readonly count: number;
  constructor(readonly line: Float32Array) {
    this.count = line.length / VIADUCT_STRIDE;
    for (let i = 1; i < this.count; i++) {
      const [dx, dy] = [this.get(i, 0) - this.get(i - 1, 0), this.get(i, 1) - this.get(i - 1, 1)];
      this.at.push((this.at[i - 1] as number) + Math.sqrt(dx * dx + dy * dy));
    }
  }
  get long(): number {
    return this.at[this.count - 1] as number;
  }
  private get(i: number, k: number): number {
    return this.line[i * VIADUCT_STRIDE + k] as number;
  }
  /** The spot so many metres along it, `off` metres to the side where forward traffic drives. */
  spot(s: number, off = 0): Spot {
    let [lo, hi] = [0, this.count - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((this.at[mid] as number) <= s) lo = mid;
      else hi = mid - 1;
    }
    const [a, b] = [this.at[lo] as number, this.at[lo + 1] as number];
    const t = clamp((s - a) / (b - a || 1), 0, 1);
    const mix = (k: number) => this.get(lo, k) + (this.get(lo + 1, k) - this.get(lo, k)) * t;
    // The direction turns bit by bit, so what lies beside the line has no kinks.
    const [ux, uy] = this.way(lo);
    const [vx, vy] = this.way(lo + 1);
    const [wx, wy] = [ux + (vx - ux) * t, uy + (vy - uy) * t];
    const len = Math.sqrt(wx * wx + wy * wy) || 1;
    const [dx, dy] = [wx / len, wy / len];
    return { x: mix(0) - dy * off, y: mix(1) + dx * off, z: mix(2), dx, dy };
  }
  private way(i: number): Point {
    const [p, q] = [Math.max(0, i - 1), Math.min(this.count - 1, i + 1)];
    const [x, y] = [this.get(q, 0) - this.get(p, 0), this.get(q, 1) - this.get(p, 1)];
    const len = Math.sqrt(x * x + y * y) || 1;
    return [x / len, y / len];
  }
  /** The closest spot on it: how far along, and how far to the side. Null further than `most` metres. */
  nearest(px: number, py: number, most: number): { s: number; off: number } | null {
    let best: { s: number; off: number } | null = null;
    let least = most * most;
    for (let i = 0; i + 1 < this.count; i++) {
      const [ax, ay] = [this.get(i, 0), this.get(i, 1)];
      if (Math.abs(ax - px) > most + 12 || Math.abs(ay - py) > most + 12) continue;
      const [ex, ey] = [this.get(i + 1, 0) - ax, this.get(i + 1, 1) - ay];
      const len = ex * ex + ey * ey || 1;
      const t = clamp(((px - ax) * ex + (py - ay) * ey) / len, 0, 1);
      const [dx, dy] = [px - ax - ex * t, py - ay - ey * t];
      const d = dx * dx + dy * dy;
      if (d >= least) continue;
      least = d;
      const long = Math.sqrt(len);
      const side = (ex * (py - ay) - ey * (px - ax)) / long;
      best = { s: (this.at[i] as number) + long * t, off: Math.sqrt(d) * (side < 0 ? -1 : 1) };
    }
    return best;
  }
}

/** The highways as long lines. At a crossing each goes straight on. */
function chainsOf(net: Network, ways: Ways): { points: Point[]; closed: boolean }[] {
  const fast = (k: number) => [...ways.of(k)].filter((e) => ways.road(e) === ROAD.highway);
  /** Per piece and end: the piece it goes on with. */
  const next = new Map<string, number>();
  for (let k = 0; k < ways.count; k++) {
    const own = fast(k).map((e) => {
      const o = ways.other(e, k);
      const len = ways.long[e] || 1;
      return { e, dx: (ways.x(o) - ways.x(k)) / len, dy: (ways.y(o) - ways.y(k)) / len };
    });
    const pairs = own.flatMap((a, i) =>
      own.slice(i + 1).map((b) => ({ a, b, dot: a.dx * b.dx + a.dy * b.dy })),
    );
    for (const { a, b, dot } of pairs.sort((p, q) => p.dot - q.dot)) {
      if (dot > -0.72 || next.has(`${a.e} ${k}`) || next.has(`${b.e} ${k}`)) continue;
      next.set(`${a.e} ${k}`, b.e);
      next.set(`${b.e} ${k}`, a.e);
    }
  }
  const seen = new Set<number>();
  const out: { points: Point[]; closed: boolean }[] = [];
  const walk = (first: number, from: number) => {
    const points: Point[] = [[ways.x(from), ways.y(from)]];
    let [e, k] = [first, from];
    for (;;) {
      seen.add(e);
      k = ways.other(e, k);
      points.push([ways.x(k), ways.y(k)]);
      const on = next.get(`${e} ${k}`);
      if (on === undefined) return out.push({ points, closed: false });
      if (on === first) return out.push({ points: points.slice(0, -1), closed: true });
      e = on;
    }
  };
  const pieces = net.edges.length / 3;
  const ends = (e: number) => [net.edges[e * 3] as number, net.edges[e * 3 + 1] as number];
  for (let e = 0; e < pieces; e++) {
    if (ways.road(e) !== ROAD.highway || seen.has(e)) continue;
    for (const k of ends(e)) if (!seen.has(e) && !next.has(`${e} ${k}`)) walk(e, k);
  }
  // What is left goes round.
  for (let e = 0; e < pieces; e++) {
    if (ways.road(e) === ROAD.highway && !seen.has(e)) walk(e, ends(e)[0] as number);
  }
  return whole(out);
}

/** At a river bridge two ends can miss each other by a few metres. Those become one line, or a ring. */
function whole(chains: { points: Point[]; closed: boolean }[]) {
  const out = [...chains];
  /** The last spot of a line and which way it goes on from there. */
  const tip = (points: Point[]): { x: number; y: number; dx: number; dy: number } => {
    const [x, y] = points[points.length - 1] as Point;
    // Not by the very last piece: that one can be a jog of a metre.
    const from = [...points].reverse().find(([a, b]) => Math.abs(a - x) + Math.abs(b - y) > 25);
    const [dx, dy] = [x - (from?.[0] ?? x), y - (from?.[1] ?? y)];
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    return { x, y, dx: dx / len, dy: dy / len };
  };
  const meets = (a: Point[], b: Point[]): boolean => {
    const [p, q] = [tip(a), tip(b)];
    const [ex, ey] = [q.x - p.x, q.y - p.y];
    return ex * ex + ey * ey < 28 * 28 && p.dx * q.dx + p.dy * q.dy < -0.72;
  };
  for (let i = 0; i < out.length; ) {
    const own = out[i] as (typeof out)[number];
    const back = [...own.points].reverse();
    if (own.closed) {
      i++;
      continue;
    }
    if (own.points.length > 6 && meets(own.points, back)) {
      out[i] = { points: own.points.slice(0, -1), closed: true };
      continue;
    }
    let found = false;
    for (let j = i + 1; j < out.length && !found; j++) {
      const other = out[j] as (typeof out)[number];
      if (other.closed) continue;
      for (const a of [own.points, back]) {
        for (const b of [other.points, [...other.points].reverse()]) {
          // The end of `a` meets the end of `b`, so `b` goes on backwards.
          if (found || !meets(a, b)) continue;
          out[i] = { points: [...a, ...[...b].reverse().slice(1)], closed: false };
          out.splice(j, 1);
          found = true;
        }
      }
    }
    if (!found) i++;
  }
  return out;
}

/** The same line with a point every few metres. */
function sampled(points: Point[], closed: boolean): Float32Array {
  const soft = smooth(points, closed, 2);
  if (closed) soft.push(soft[0] as Point);
  const rough = new Highline(Float32Array.from(soft.flatMap(([x, y]) => [x, y, 0])));
  const steps = Math.max(2, Math.round(rough.long / STEP));
  const out: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const { x, y } = rough.spot((rough.long * k) / steps);
    out.push(x, y, 0);
  }
  return Float32Array.from(out);
}

/** Where a side street comes out: how far along, half its width, and whether you want to get off there. */
interface Mouth {
  s: number;
  half: number;
  big: boolean;
}
type Range = [from: number, to: number];

/** Where two lines cross, as metres along the first and the number of the piece of the second. */
function crossingsOf(line: Highline, path: ArrayLike<number>, stride: number): [number, number][] {
  const out: [number, number][] = [];
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < line.count; i++) {
    const [x, y] = [line.line[i * 3] as number, line.line[i * 3 + 1] as number];
    box[0] = Math.min(box[0] as number, x);
    box[1] = Math.min(box[1] as number, y);
    box[2] = Math.max(box[2] as number, x);
    box[3] = Math.max(box[3] as number, y);
  }
  const [x0, y0, x1, y1] = box as [number, number, number, number];
  for (let j = 0; j + stride < path.length; j += stride) {
    const [cx, cy] = [path[j] as number, path[j + 1] as number];
    const [dx, dy] = [(path[j + stride] as number) - cx, (path[j + stride + 1] as number) - cy];
    if (Math.max(cx, cx + dx) < x0 || Math.min(cx, cx + dx) > x1) continue;
    if (Math.max(cy, cy + dy) < y0 || Math.min(cy, cy + dy) > y1) continue;
    for (let i = 0; i + 1 < line.count; i++) {
      const [ax, ay] = [line.line[i * 3] as number, line.line[i * 3 + 1] as number];
      const ex = (line.line[i * 3 + 3] as number) - ax;
      const ey = (line.line[i * 3 + 4] as number) - ay;
      const turn = ex * dy - ey * dx;
      if (Math.abs(turn) < 1e-6) continue;
      const t = ((cx - ax) * dy - (cy - ay) * dx) / turn;
      const u = ((cx - ax) * ey - (cy - ay) * ex) / turn;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      out.push([(line.at[i] as number) + t * Math.sqrt(ex * ex + ey * ey), j / stride]);
    }
  }
  return out;
}

/** The parts of the line where rails run along it, instead of over it. */
function alongRails(line: Highline, transit: Transit): Range[] {
  const out: Range[] = [];
  for (const { system, path } of transit.lines) {
    if (system !== "express" && system !== "tram") continue;
    for (let j = 0; j + 3 < path.length; j += 2) {
      const [ax, ay] = [path[j] as number, path[j + 1] as number];
      const [ex, ey] = [(path[j + 2] as number) - ax, (path[j + 3] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      for (let d = 0; d < len; d += 12) {
        const at = line.nearest(ax + (ex * d) / len, ay + (ey * d) / len, 11);
        if (!at) continue;
        const { dx, dy } = line.spot(at.s);
        if (Math.abs(dx * ex + dy * ey) / len < 0.8) continue;
        out.push([at.s - 20, at.s + 20]);
      }
    }
  }
  return out;
}

/** What is left of a line without the parts that are taken. */
function without(long: number, taken: Range[]): Range[] {
  const out: Range[] = [];
  let from = 0;
  for (const [a, b] of [...taken].sort((p, q) => p[0] - q[0])) {
    if (a > from) out.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < long) out.push([from, long]);
  return out;
}

export interface ViaductInput {
  roads: Network;
  streets: Network;
  transit: Transit;
  crossings: Crossing[];
  widths: Widths;
  /** Metres between two interchanges. */
  gap: number;
}

/** Puts the highways of one island on legs. Marks the river bridges that lie below one. */
export function layViaducts(o: ViaductInput): Viaduct[] {
  const half = (o.widths[ROAD.highway] as number) / 2;
  if (half < NARROWEST) return [];
  const chains = chainsOf(o.roads, new Ways(o.roads))
    .map(({ points, closed }) => ({ line: new Highline(sampled(points, closed)), closed }))
    .filter(({ line }) => line.long > SHORTEST)
    .sort((a, b) => b.line.long - a.line.long);
  const small = new Ways(o.streets);
  const junctions = Array.from({ length: small.count }, (_, k) => k).filter(
    (k) => small.degree(k) > 2 && [...small.of(k)].some((e) => small.road(e) === ROAD.highway),
  );
  const out: Viaduct[] = [];
  for (const { line, closed } of chains) {
    const mouths = junctions.flatMap((k): Mouth[] => {
      const at = line.nearest(small.x(k), small.y(k), 6);
      if (!at) return [];
      const { dx, dy } = line.spot(at.s);
      const others = [...small.of(k)].filter((e) => {
        const to = small.other(e, k);
        const [ex, ey] = [small.x(to) - small.x(k), small.y(to) - small.y(k)];
        return Math.abs(ex * dx + ey * dy) < 0.85 * (small.long[e] as number);
      });
      const wide = others.map((e) => (o.widths[small.road(e)] as number) / 2);
      const big = others.some((e) => small.road(e) !== ROAD.street);
      return [{ s: at.s, half: Math.max(4, ...wide), big }];
    });
    mouths.sort((a, b) => a.s - b.s);
    const taken = alongRails(line, o.transit);
    // Over the railway, and over the highways that are there already.
    const peaks = o.transit.lines
      .filter((l) => l.system === "express")
      .flatMap((l) => crossingsOf(line, l.path, 2).map(([s]) => ({ s, z: OVER_RAILS })));
    for (const v of out) {
      for (const [s, i] of crossingsOf(line, v.line, 3)) {
        const z = v.line[i * 3 + 2] as number;
        if (z > 0.1) peaks.push({ s, z: z + OVER_DECK });
      }
    }
    for (let tries = 0; tries < 12; tries++) {
      const ring = closed && taken.length === 0;
      const runs = ring ? [[0, line.long] as Range] : without(line.long, taken);
      const made = runs.map((run) => raise(line, run, ring, mouths, peaks, half));
      const failed = made.flatMap((m) => (m && "stuck" in m ? [m.stuck] : []));
      if (failed.length > 0) {
        // It cannot climb over that in time, so there it stays on the ground.
        for (const s of failed) taken.push([s - 24, s + 24]);
        continue;
      }
      for (const m of made) {
        if (m && "line" in m) out.push(withRamps(m, mouths, half, o.gap, o.crossings));
      }
      break;
    }
  }
  return out;
}

interface Raised {
  line: Highline;
  ring: boolean;
  /** Metres along the whole highway where it begins. */
  from: number;
}

/** The profile of one deck, from the road up and down again. `stuck`: where it did not get high enough. */
function raise(
  line: Highline,
  [from, to]: Range,
  ring: boolean,
  mouths: Mouth[],
  peaks: { s: number; z: number }[],
  half: number,
): Raised | { stuck: number } | null {
  const need = LOW / STEEP + 10;
  let [foot, end] = [from, to];
  if (!ring) {
    const free = roomsOf(mouths, from, to, half);
    const first = free.find(([a, b]) => b - a > need + AFTER);
    const last = [...free].reverse().find(([a, b]) => b - a > need + BEFORE);
    if (!first || !last) return null;
    [foot, end] = [first[0] + AFTER, last[1] - BEFORE];
    if (end - foot < SHORTEST) return null;
  }
  const own = peaks.filter((p) => p.s > foot && p.s < end);
  const wish = (s: number): number => {
    let z = DECK_HIGH;
    for (const p of own) {
      let far = Math.abs(p.s - s);
      if (ring) far = Math.min(far, line.long - far);
      z = Math.max(z, p.z - STEEP * 0.8 * Math.max(0, far - 14));
    }
    return ring ? z : Math.min(z, STEEP * (s - foot), STEEP * (end - s));
  };
  for (const p of own) if (wish(p.s) < p.z - 0.3) return { stuck: p.s };
  const steps = Math.max(2, Math.round((end - foot) / STEP));
  const at = (k: number) => foot + ((end - foot) * k) / steps;
  const data: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const { x, y } = line.spot(at(k));
    // Without a kink where it starts to climb.
    let [sum, count] = [0, 0];
    for (let d = -9; d <= 9; d += 3) {
      const s = ring ? (at(k) + d + line.long) % line.long : clamp(at(k) + d, foot, end);
      sum += wish(s);
      count++;
    }
    const flat = !ring && (k === 0 || k === steps);
    data.push(x, y, flat ? 0 : sum / count);
  }
  return { line: new Highline(Float32Array.from(data)), ring, from: foot };
}

/** The pieces of road without a side street in them. */
function roomsOf(mouths: Mouth[], from: number, to: number, half: number): Range[] {
  const out: Range[] = [];
  let a = from + half;
  for (const m of mouths) {
    if (m.s < from || m.s > to) continue;
    if (m.s - m.half > a) out.push([a, m.s - m.half]);
    a = Math.max(a, m.s + m.half);
  }
  if (to - half > a) out.push([a, to - half]);
  return out;
}

/** Adds the interchanges and the legs. */
function withRamps(
  { line, ring, from }: Raised,
  all: Mouth[],
  half: number,
  gap: number,
  crossings: Crossing[],
): Viaduct {
  const deck = half - BESIDE;
  const mouths = all.map((m) => ({ ...m, s: m.s - from }));
  const rooms = roomsOf(mouths, ring ? -half : 0, line.long + (ring ? half : 0), half);
  const ramps: ViaductRamp[] = [];
  const used: Record<1 | -1, Range[]> = { 1: [], [-1]: [] };
  // Where the deck itself is still going up or down there is no way off.
  const slope = ring ? 4 : DECK_HIGH / STEEP + 24;
  /** A ramp that touches the road at `foot` and goes up from there, along the deck or against it. */
  const ramp = (foot: number, up: 1 | -1, side: 1 | -1): ViaductRamp | null => {
    const top = line.spot(foot + (up * DECK_HIGH) / STEEP).z;
    // Only from the lowest level: from higher up it would take too long.
    if (Math.abs(top - DECK_HIGH) > 0.6) return null;
    const crest = foot + (up * top) / STEEP;
    const nose = crest + up * ASIDE;
    const [a, b] = [Math.min(foot, nose), Math.max(foot, nose)];
    if (a < slope || b > line.long - slope) return null;
    if (used[side].some(([p, q]) => a < q + 30 && b > p - 30)) return null;
    const count = Math.ceil((b - a) / 3);
    const path: number[] = [];
    for (let k = 0; k <= count; k++) {
      const s = a + ((b - a) * k) / count;
      const t = clamp(Math.abs(nose - s) / ASIDE, 0, 1);
      const [near, wide] = [deck - 2.2, half - RAMP_HALF - 0.5];
      const off = near + (wide - near) * t * t * (3 - 2 * t);
      const p = line.spot(s, off * side);
      path.push(p.x, p.y, Math.min(p.z, Math.abs(s - foot) * STEEP));
    }
    used[side].push([a, b]);
    // Forward traffic drives on side 1. With the traffic downhill it is a way off.
    const off = side === up ? false : true;
    return { way: side, off, from: a, to: b, path: Float32Array.from(path) };
  };
  let last = -Infinity;
  for (const m of mouths) {
    if (!m.big || m.s - last < gap || m.s < 0 || m.s > line.long) continue;
    if (ring && last > -Infinity && m.s > line.long - gap / 2) continue;
    const need = LOW / STEEP + 4;
    const made: ViaductRamp[] = [];
    const before = rooms.find(([, b]) => Math.abs(b - (m.s - m.half)) < 1);
    const after = rooms.find(([a]) => Math.abs(a - (m.s + m.half)) < 1);
    for (const side of [1, -1] as const) {
      if (before && before[1] - before[0] > need + BEFORE) {
        const r = ramp(before[1] - BEFORE, -1, side);
        if (r) made.push(r);
      }
      if (after && after[1] - after[0] > need + BEFORE) {
        const r = ramp(after[0] + BEFORE, 1, side);
        if (r) made.push(r);
      }
    }
    if (made.length === 0) continue;
    ramps.push(...made);
    last = m.s;
  }
  for (const c of crossings) {
    if (c.road !== ROAD.highway) continue;
    const at = line.nearest((c.ax + c.bx) / 2, (c.ay + c.by) / 2, 10);
    if (at && line.spot(at.s).z > 2) c.below = true;
  }
  return {
    line: line.line,
    ring,
    half: deck,
    ramps,
    legs: legsOf(line, mouths, crossings),
  };
}

/** Where it stands on its legs: in the middle of the road, but never on a crossing or in a river. */
function legsOf(line: Highline, mouths: Mouth[], crossings: Crossing[]): Float32Array {
  const out: number[] = [];
  const count = Math.round(line.long / LEGS);
  const wet = (x: number, y: number) =>
    crossings.some((c) => {
      const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
      const len = ex * ex + ey * ey || 1;
      const t = ((x - c.ax) * ex + (y - c.ay) * ey) / len;
      if (t < -0.05 || t > 1.05) return false;
      const [dx, dy] = [x - c.ax - ex * t, y - c.ay - ey * t];
      return dx * dx + dy * dy < 400;
    });
  for (let k = 0; k <= count; k++) {
    for (const more of [0, 4, -4, 8, -8, 12, -12]) {
      const s = (line.long * k) / count + more;
      if (s < 0 || s > line.long) continue;
      if (mouths.some((m) => Math.abs(m.s - s) < m.half + 9)) continue;
      const p = line.spot(s);
      if (p.z < LOW || wet(p.x, p.y)) continue;
      out.push(p.x, p.y, p.dx, p.dy, p.z);
      break;
    }
  }
  return Float32Array.from(out);
}
