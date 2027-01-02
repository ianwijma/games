/**
 * Dirt roads: a road with open land on both sides, and wild land on one of them at least, is no avenue but a trail (L10 of the
 * feedback). They follow from the finished map, so they are not stored and no old map code changes. Everything that has to do
 * with a road asks here: what draws it, what drives on it, and what stands beside it.
 */
import { finish } from "./bites";
import { Ways } from "./network";
import { cos, sin, TAU } from "./num";
import { holder, polyAt } from "./poly";
import { type Built, type City, type Ground, PARK, ROAD, type Widths } from "./types";

/** The class of such a road for whoever drives there, after those in `ROAD`. The map itself still says avenue. */
export const DIRT_ROAD = 5;
/** Metres from the middle of a trail to the edge of its dirt. What is left of the avenue is land again. */
export const TRAIL = 5;
/** The same for who drives there by the rules: one lane each way. */
export const TRAIL_HALF = 5.9;

/** Three numbers: at its left edge, in its middle, and at its right edge. */
type Across = readonly [left: number, middle: number, right: number];
/**
 * Where a street of stone ends, in metres from the end of the trail: its asphalt, and its pavement. They can meet at any angle,
 * so it is not the same over the width.
 */
export interface Cut {
  stone: Across;
  land: Across;
}
export interface Trail {
  /** x and y of its middle, from junction to junction. */
  line: Float32Array;
  long: number;
  /** The lot on its left side and on its right one, going along the line. */
  sides: readonly [left: number, right: number];
  /** At its first end and at its last. Null: every road there is one like this. */
  cuts: readonly [Cut | null, Cut | null];
  /** Metres from its middle to the land beside it. */
  wide: number;
}
/** A junction where every road is of dirt. */
export interface Meeting {
  x: number;
  y: number;
  /** Metres from its middle to the land around it. */
  wide: number;
  /** The lots around it, each for the same part of the circle, beginning along x. */
  around: readonly number[];
}
export interface Trails {
  all: Trail[];
  meetings: Meeting[];
  /** Per piece of `Ground.streets`: 1 when it is a trail. */
  pieces: Uint8Array;
}
/** How far a cut lies at so many metres to the left of the middle. */
export function cutAt([left, middle, right]: Across, off: number, wide: number): number {
  const part = Math.min(1, Math.abs(off) / wide);
  return middle + ((off > 0 ? left : right) - middle) * part;
}
/** In so many parts the land around a meeting is looked at. */
export const AROUND = 16;

/** So many corners and junctions of the streets in one bite. */
const BITE = 100;
/** Shorter than this a road is only a corner. In metres. */
const LEAST = 70;
/** Metres from a junction in which the land beside a road can still be a corner of something else. */
const CORNER = 26;
/** Metres from a road in which a stop belongs to it. */
const STOP = 16;
/** Metres past the pavement where it looks what lies there. */
const PAST: readonly number[] = [2, 5, 9];

/** What it has to know of an island. */
export type Isle = Pick<Ground, "streets" | "transit" | "viaducts" | "crossings"> &
  Pick<Built, "lots" | "lotPark">;

const isWild = (park: number) => park >= PARK.grassland;

/** Looks up the open land at a spot: a place in `lots`, or -1. */
function landIn({ lots, lotPark }: Isle): (x: number, y: number) => number {
  const open: { lot: number; box: number[]; in: (x: number, y: number) => boolean }[] = [];
  lotPark.forEach((park, lot) => {
    if (park !== PARK.farmland && !isWild(park)) return;
    const p = polyAt(lots, lot);
    const box = [Math.min(...p.x), Math.min(...p.y), Math.max(...p.x), Math.max(...p.y)];
    open.push({ lot, box, in: holder(p) });
  });
  return (x, y) => {
    const own = open.find(({ box, in: holds }) => {
      const [x0, y0, x1, y1] = box as [number, number, number, number];
      return x > x0 && x < x1 && y > y0 && y < y1 && holds(x, y);
    });
    return own?.lot ?? -1;
  };
}

/**
 * Everything that wants a real road under it, or a pavement beside it: stops, stairs to the metro, buses, rails on the street,
 * legs of a highway and bridges. As spots.
 */
function spotsIn({ transit, viaducts, crossings }: Isle): [number, number][] {
  const out: [number, number][] = [];
  for (const s of transit.stops) if (s.system !== "metro") out.push([s.x, s.y]);
  for (const k of transit.kerbs) out.push([k.x, k.y]);
  const follow = (path: Float32Array, stride: number) => {
    for (let i = 0; i + 1 < path.length; i += stride) {
      out.push([path[i] as number, path[i + 1] as number]);
    }
  };
  for (const { system, path } of transit.lines) {
    if (system === "tram" || system === "express" || system === "bus") follow(path, 2);
  }
  for (const v of viaducts) follow(v.line, 3);
  for (const c of crossings) out.push([c.ax, c.ay], [c.bx, c.by]);
  return out;
}

/** All trails of one island, a few roads at a time. */
export function* trailsOf(island: Isle, widths: Widths, pavement: number): Generator<void, Trails> {
  const { streets, lotPark } = island;
  const pieces = new Uint8Array(streets.edges.length / 3);
  const all: Trail[] = [];
  const meetings: Meeting[] = [];
  if (!lotPark.some(isWild)) return { all, meetings, pieces };
  const ways = new Ways(streets);
  const landAt = landIn(island);
  const spots = spotsIn(island);
  const seen = new Uint8Array(pieces.length);
  interface Chain {
    nodes: number[];
    pieces: number[];
    long: number;
    half: number;
    sides: [number, number];
  }
  const found: Chain[] = [];

  /** What lies beside a piece, on its left (1) or its right (-1) side: the same lot at a few distances, or -1. */
  const beside = (a: number, b: number, half: number, side: 1 | -1): number => {
    const [ax, ay, bx, by] = [ways.x(a), ways.y(a), ways.x(b), ways.y(b)];
    const [dx, dy] = [bx - ax, by - ay];
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    for (const past of PAST) {
      const off = (half + pavement + past) * side;
      const lot = landAt(mx - (dy / len) * off, my + (dx / len) * off);
      if (lot >= 0) return lot;
    }
    return -1;
  };

  const judge = (chain: Omit<Chain, "sides">): Chain | null => {
    const { nodes, half, long } = chain;
    if (long < LEAST) return null;
    const tally = [new Map<number, number>(), new Map<number, number>()] as const;
    let run = 0;
    let looked = 0;
    for (let i = 0; i + 1 < nodes.length; i++) {
      const [a, b] = [nodes[i] as number, nodes[i + 1] as number];
      const piece = ways.long[chain.pieces[i] as number] as number;
      const at = run + piece / 2;
      run += piece;
      // At a corner the land of another block can begin.
      const near = Math.min(at, long - at) < CORNER;
      const [left, right] = [beside(a, b, half, 1), beside(a, b, half, -1)];
      if (near && (left < 0 || right < 0)) continue;
      if (left < 0 || right < 0) return null;
      looked++;
      tally[0].set(left, (tally[0].get(left) ?? 0) + 1);
      tally[1].set(right, (tally[1].get(right) ?? 0) + 1);
    }
    if (looked === 0) return null;
    const most = (m: Map<number, number>) =>
      [...m].sort((p, q) => q[1] - p[1] || p[0] - q[0])[0]?.[0] ?? -1;
    const sides: [number, number] = [most(tally[0]), most(tally[1])];
    if (!sides.some((l) => isWild(lotPark[l] as number))) return null;
    const busy = spots.some(([x, y]) =>
      nodes.some((k, i) => {
        const o = nodes[i + 1];
        if (o === undefined) return false;
        const [ex, ey] = [ways.x(o) - ways.x(k), ways.y(o) - ways.y(k)];
        const [px, py] = [x - ways.x(k), y - ways.y(k)];
        const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1)));
        const [qx, qy] = [px - ex * t, py - ey * t];
        // Right on a junction it can belong to the road that crosses.
        const end = (i === 0 && t * t * (ex * ex + ey * ey) < STOP * STOP) || false;
        return !end && qx * qx + qy * qy < STOP * STOP;
      }),
    );
    return busy ? null : { ...chain, sides };
  };

  for (let k = 0; k < ways.count; k++) {
    if (k % BITE === 0) yield;
    if (ways.degree(k) === 2 || ways.degree(k) === 0) continue;
    for (const start of ways.of(k)) {
      if (seen[start] === 1) continue;
      const chain = { nodes: [k], pieces: [] as number[], long: 0, half: 0 };
      let [e, at, fits] = [start, k, true];
      for (;;) {
        seen[e] = 1;
        const road = ways.road(e);
        if (road !== ROAD.avenue && road !== ROAD.street) fits = false;
        chain.half = Math.max(chain.half, (widths[road] ?? 0) / 2);
        chain.long += ways.long[e] as number;
        chain.pieces.push(e);
        at = ways.other(e, at);
        chain.nodes.push(at);
        if (ways.degree(at) !== 2) break;
        const next = [...ways.of(at)].find((p) => p !== e);
        if (next === undefined || seen[next] === 1) break;
        e = next;
      }
      const own = fits ? judge(chain) : null;
      if (own) found.push(own);
    }
  }
  for (const { pieces: list } of found) for (const e of list) pieces[e] = 1;
  /** The way from one node to another, one metre long. */
  const wayOf = (a: number, b: number): [number, number] => {
    const [dx, dy] = [ways.x(b) - ways.x(a), ways.y(b) - ways.y(a)];
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    return [dx / len, dy / len];
  };
  /** Where a trail that leaves node `k` for `next` comes out from the streets of stone there. `flip`: its line comes in. */
  const cutOf = (k: number, next: number, wide: number, most: number, flip: 1 | -1): Cut | null => {
    const arms = [...ways.of(k)].flatMap((e) =>
      pieces[e] === 1
        ? []
        : [{ way: wayOf(k, ways.other(e, k)), half: (widths[ways.road(e)] ?? 0) / 2 }],
    );
    if (arms.length === 0) return null;
    const [dx, dy] = wayOf(k, next);
    const outAt = (off: number, more: number): number => {
      let d = 0;
      for (; d < most; d += 0.25) {
        const [x, y] = [dx * d - dy * off, dy * d + dx * off];
        const free = arms.every(({ way: [ux, uy], half }) => {
          const [on, side] = [x * ux + y * uy, x * uy - y * ux];
          const far = on < 0 ? Math.sqrt(x * x + y * y) : Math.abs(side);
          return far >= half + more;
        });
        if (free) break;
      }
      return d;
    };
    const across = (more: number): Across => [
      outAt(wide * flip, more),
      outAt(0, more),
      outAt(-wide * flip, more),
    ];
    return { stone: across(0), land: across(pavement) };
  };
  const met = new Map<number, number>();
  for (const { nodes, long, half, sides } of found) {
    const line = new Float32Array(nodes.length * 2);
    nodes.forEach((n, i) => {
      line[i * 2] = ways.x(n);
      line[i * 2 + 1] = ways.y(n);
    });
    const count = nodes.length;
    const [first, second] = [nodes[0] as number, nodes[1] as number];
    const [last, before] = [nodes[count - 1] as number, nodes[count - 2] as number];
    const wide = half + pavement;
    const cuts = [
      cutOf(first, second, wide, long * 0.45, 1),
      cutOf(last, before, wide, long * 0.45, -1),
    ] as const;
    all.push({ line, long, sides, cuts, wide });
    for (const [n, k] of [first, last].entries()) {
      if (!cuts[n]) met.set(k, Math.max(met.get(k) ?? 0, wide));
    }
  }
  for (const [k, wide] of met) {
    const [x, y] = [ways.x(k), ways.y(k)];
    const seen = Array.from({ length: AROUND }, (_, n) => {
      const turn = ((n + 0.5) / AROUND) * TAU;
      for (const more of [2, 6, 12]) {
        const lot = landAt(x + cos(turn) * (wide + more), y + sin(turn) * (wide + more));
        if (lot >= 0) return lot;
      }
      return -1;
    });
    // Along a road there is none: the same as beside it.
    const around = seen.map((lot, n) => {
      for (let step = 0; lot < 0 && step < AROUND; step++) {
        for (const way of [step, -step]) {
          const other = seen[(n + way + AROUND) % AROUND] ?? -1;
          if (other >= 0) return other;
        }
      }
      return lot;
    });
    meetings.push({ x, y, wide, around });
  }
  return { all, meetings, pieces };
}

const known = new WeakMap<object, Trails>();
/** The same, remembered for a finished city. */
export const trailsIn = (city: Pick<City, "widths" | "pavement">, island: Isle): Trails =>
  finish(trailsInBites(city, island));
/** The same, a bit at a time. */
export function* trailsInBites(
  city: Pick<City, "widths" | "pavement">,
  island: Isle,
): Generator<void, Trails> {
  // The streets of an island are never made again, also when somebody copies the island.
  const old = known.get(island.streets);
  if (old) return old;
  const made = yield* trailsOf(island, city.widths, city.pavement);
  // Somebody else can have asked for them in between.
  const own = known.get(island.streets) ?? made;
  known.set(island.streets, own);
  return own;
}

/** How far a spot lies from the middle of a trail, or null when that is further than its land. */
function offOf({ line, cuts, long, wide }: Trail, x: number, y: number): number | null {
  let run = 0;
  let best: number | null = null;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, ay] = [line[i] as number, line[i + 1] as number];
    const [ex, ey] = [(line[i + 2] as number) - ax, (line[i + 3] as number) - ay];
    const len = Math.sqrt(ex * ex + ey * ey);
    const from = run;
    run += len;
    if (len < 0.01) continue;
    const t = Math.max(0, Math.min(len, ((x - ax) * ex + (y - ay) * ey) / len));
    const [dx, dy] = [x - ax - (ex / len) * t, y - ay - (ey / len) * t];
    const off = Math.sqrt(dx * dx + dy * dy);
    if (off > wide || (best !== null && off >= best)) continue;
    // The corners belong to the street of stone.
    const left = dy * ex - dx * ey > 0 ? off : -off;
    const [first, last] = cuts;
    if (first && from + t < cutAt(first.land, left, wide)) continue;
    if (last && long - from - t < cutAt(last.land, left, wide)) continue;
    best = off;
  }
  return best;
}

/** Finds the trail at a spot quickly: every one is in the squares that it touches. */
export class TrailFinder {
  private readonly cells = new Map<number, Trail[]>();
  constructor(trails: readonly Trail[]) {
    for (const t of trails) {
      const keys = new Set<number>();
      for (let i = 0; i + 3 < t.line.length; i += 2) {
        const [ax, ay, bx, by] = t.line.subarray(i, i + 4) as unknown as [
          number,
          number,
          number,
          number,
        ];
        const [x0, x1] = [Math.min(ax, bx) - t.wide, Math.max(ax, bx) + t.wide];
        const [y0, y1] = [Math.min(ay, by) - t.wide, Math.max(ay, by) + t.wide];
        for (let u = Math.floor(x0 / SQUARE); u <= Math.floor(x1 / SQUARE); u++) {
          for (let v = Math.floor(y0 / SQUARE); v <= Math.floor(y1 / SQUARE); v++) {
            keys.add(u * 1e6 + v);
          }
        }
      }
      for (const key of keys) {
        const list = this.cells.get(key);
        if (list) list.push(t);
        else this.cells.set(key, [t]);
      }
    }
  }
  /** "dirt": on it. "land": beside it, where the pavement of the avenue would be. Null: no trail here. */
  at(x: number, y: number): "dirt" | "land" | null {
    let on: "land" | null = null;
    for (const t of this.cells.get(Math.floor(x / SQUARE) * 1e6 + Math.floor(y / SQUARE)) ?? []) {
      const off = offOf(t, x, y);
      if (off === null) continue;
      if (off < TRAIL + 0.4) return "dirt";
      on = "land";
    }
    return on;
  }
}
const SQUARE = 64;
const finders = new WeakMap<City, TrailFinder>();
export function trailFinderOf(city: City): TrailFinder {
  let own = finders.get(city);
  if (!own) {
    own = new TrailFinder(city.islands.flatMap((i) => trailsIn(city, i).all));
    finders.set(city, own);
  }
  return own;
}
