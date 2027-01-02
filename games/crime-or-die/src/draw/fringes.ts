/**
 * Where two kinds of ground meet, each runs out into the other in loose patches, so nobody sees a line (feedback 354). The map knows
 * nothing of it: this lays a bit of the one ground over the other. The further from the border, the less you see of it, and the
 * shader cuts the patches out of that: see `GROUND_FRAGMENT`.
 */

import { coastRoadAt } from "../map/coastroad";
import { area, clip, holder, holds, type Poly, type PolySet, polyAt } from "../map/poly";
import { type Built, type Coast, PARK, PATH } from "../map/types";
import { type Packer, type Tile, tilesOf } from "./gl";
import { SHORE_LOOK } from "./ground/coast";
import { NO_ZONE, POINT, triangle, trianglesOf } from "./ground/triangles";
import { LOT_SURFACE, PARK_SURFACE, PATH_SURFACE, SURFACE, type SurfaceName } from "./surfaces";

/**
 * What such ground says where a zone would be: from this number on two for every size of patch. The second of the two shows exactly
 * where the first one does not, so the patches of both sides of a border fit together.
 */
export const FRINGE = 100;
/** How big the patches are, in metres. */
export const PATCHES = [24, 7, 2.5, 1] as const;

/** Ground that has no edge of its own, and how many metres it runs out into another kind. What people mow ends sooner. */
const [WILD, PARKS, MOWN] = [70, 30, 10];
const RUNS: Partial<Record<SurfaceName, number>> = {
  ...{ wood: WILD, marsh: WILD, scrub: WILD, prairie: WILD, savanna: WILD, dunes: WILD },
  ...{ redsand: WILD, meadow: PARKS, park: PARKS, field: PARKS, grass: PARKS },
  ...{ lawn: MOWN, golfrough: MOWN },
};
/** The same over the grass and the dunes behind a beach. Further, and nothing would be left of those. */
const ASHORE = 24;
const runs = new Map(Object.entries(RUNS).map(([name, m]) => [SURFACE[name as SurfaceName], m]));

/** Paths and clearings that somebody wore out or mowed, not built, and how far their edge frays. */
const FRAYS: Record<number, number> = { [PATH.dirt]: 0.8, [PATH.clearing]: 2.6 };
/** Ground of stone or wood that a dirt path can end on, and how many metres the dirt comes along. */
const FIRM: ReadonlySet<number> = new Set([PATH.paved, PATH.alley, PATH.planks, PATH.lot]);
const TRODDEN = 2.6;
/** The widest dirt path, in metres. */
const WIDEST = 8;

type Edge = readonly [ax: number, ay: number, bx: number, by: number];
type Box = readonly [x0: number, y0: number, x1: number, y1: number];
type Point = readonly [x: number, y: number];

/** Laid over a piece of ground: how much you see of it at these edges, of 255, and after how many metres nothing. */
interface Fringe {
  on: Shape;
  surface: number;
  zone: number;
  edges: Edge[];
  reach: number;
  from: number;
}

/** Short ones get small patches. */
const zoneOf = (reach: number, second = false): number =>
  FRINGE + (reach > 40 ? 0 : reach > 6 ? 2 : reach > 2 ? 4 : 6) + (second ? 1 : 0);

const at = (p: Poly, i: number): Point => {
  const k = i % p.x.length;
  return [p.x[k] as number, p.y[k] as number];
};
const boxOf = (p: Poly): Box => [
  Math.min(...p.x),
  Math.min(...p.y),
  Math.max(...p.x),
  Math.max(...p.y),
];
const meet = (a: Box, b: Box): boolean =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const round = ([ax, ay, bx, by]: Edge, more: number): Box => [
  Math.min(ax, bx) - more,
  Math.min(ay, by) - more,
  Math.max(ax, bx) + more,
  Math.max(ay, by) + more,
];

function distance([ax, ay, bx, by]: Edge, x: number, y: number): number {
  const [ex, ey] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
  return Math.hypot(ax + ex * t - x, ay + ey * t - y);
}

/**
 * How far the closest of these edges is, and at most `most`. The same as the smallest `distance`. It is asked millions of times, so it only
 * works out a real distance for an edge that can be the closest: the squares leave out nothing that is less than a billionth further.
 */
function nearest(edges: readonly Edge[], x: number, y: number, most: number): number {
  let far = most;
  let limit = far * far * (1 + 1e-9);
  for (const e of edges) {
    const ax = e[0];
    const ay = e[1];
    const ex = e[2] - ax;
    const ey = e[3] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    const dx = ax + ex * t - x;
    const dy = ay + ey * t - y;
    if (dx * dx + dy * dy > limit) continue;
    far = Math.min(far, Math.hypot(dx, dy));
    limit = far * far * (1 + 1e-9);
  }
  return far;
}

/** Every side of a polygon in pieces of at most so many metres, with the way out of it. */
function* piecesOf(
  p: Poly,
  most: number,
  wanted: (side: Edge) => boolean = () => true,
): Generator<{ edge: Edge; nx: number; ny: number }> {
  const turn = area(p) >= 0 ? 1 : -1;
  for (let i = 0; i < p.x.length; i++) {
    const [[ax, ay], [bx, by]] = [at(p, i), at(p, i + 1)];
    const long = Math.hypot(bx - ax, by - ay);
    if (long < 0.05 || !wanted([ax, ay, bx, by])) continue;
    const [nx, ny] = [(turn * (by - ay)) / long, (-turn * (bx - ax)) / long];
    const parts = Math.max(1, Math.ceil(long / most));
    for (let k = 0; k < parts; k++) {
      const [s, t] = [k / parts, (k + 1) / parts];
      const edge = [ax + (bx - ax) * s, ay + (by - ay) * s, ax + (bx - ax) * t, ay + (by - ay) * t];
      yield { edge: edge as unknown as Edge, nx, ny };
    }
  }
}

interface Shape {
  p: Poly;
  box: Box;
  isIn: (x: number, y: number) => boolean;
}
/** What lies outside of its box is never asked of its sides. A millimetre of room, so that rounding cannot matter. */
function shapeOf(p: Poly): Shape {
  const box = boxOf(p);
  const [x0, y0, x1, y1] = [box[0] - 0.001, box[1] - 0.001, box[2] + 0.001, box[3] + 0.001];
  const asks = holder(p);
  const isIn = (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1 && asks(x, y);
  return { p, box, isIn };
}

/** Some of the polygons of a list, to look up by where they are. */
class Shapes {
  private static readonly CELL = 40;
  private readonly cells = new Map<number, number[]>();
  private readonly known = new Map<number, Shape>();

  constructor(set: PolySet, which: Iterable<number>) {
    for (const i of which) {
      const shape = shapeOf(polyAt(set, i));
      this.known.set(i, shape);
      for (const key of Shapes.keys(shape.box)) {
        const own = this.cells.get(key);
        if (own) own.push(i);
        else this.cells.set(key, [i]);
      }
    }
  }
  private static *keys([x0, y0, x1, y1]: Box): Generator<number> {
    const c = Shapes.CELL;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) {
      for (let j = Math.floor(y0 / c); j <= Math.floor(y1 / c); j++) yield i * 65_536 + j;
    }
  }
  has(i: number): boolean {
    return this.known.has(i);
  }
  /** Only for those that were asked for. */
  shape(i: number): Shape {
    return this.known.get(i) as Shape;
  }
  /** Those whose box touches this one. */
  near(box: Box): Set<number> {
    const out = new Set<number>();
    for (const key of Shapes.keys(box)) {
      for (const i of this.cells.get(key) ?? []) if (meet(this.shape(i).box, box)) out.add(i);
    }
    return out;
  }
  /** Whether one of them lies less than so many metres from a spot. */
  close(x: number, y: number, far: number): boolean {
    for (const i of this.near([x - far, y - far, x + far, y + far])) {
      const { p, isIn } = this.shape(i);
      if (isIn(x, y)) return true;
      for (let k = 0; k < p.x.length; k++) {
        if (distance([...at(p, k), ...at(p, k + 1)], x, y) < far) return true;
      }
    }
    return false;
  }
  /** The one that lies on top at a spot. */
  at(x: number, y: number): number | undefined {
    const [key] = Shapes.keys([x, y, x, y]);
    const own = this.cells.get(key as number) ?? [];
    for (let k = own.length - 1; k >= 0; k--) {
      if (this.shape(own[k] as number).isIn(x, y)) return own[k];
    }
    return undefined;
  }
}

/** Lays a fringe over a polygon, in small squares that are cut off at its sides, so it never comes over what lies beside it. */
function lay(out: Packer, { on, surface, zone, edges, reach, from }: Fringe) {
  const { p, box, isIn } = on;
  const cell = reach / 2;
  const [ox, oy] = box;
  /** The squares that touch a box: the first and the last, across and down. */
  const over = (b: Box): Box => [
    Math.floor((Math.max(b[0], box[0]) - ox) / cell),
    Math.floor((Math.max(b[1], box[1]) - oy) / cell),
    Math.floor((Math.min(b[2], box[2]) - ox) / cell),
    Math.floor((Math.min(b[3], box[3]) - oy) / cell),
  ];
  const squares = new Map<number, Edge[]>();
  for (const e of edges) {
    const [i0, j0, i1, j1] = over(round(e, reach));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const own = squares.get(i * 65_536 + j);
        if (own) own.push(e);
        else squares.set(i * 65_536 + j, [e]);
      }
    }
  }
  if (squares.size === 0) return;
  const sides = Array.from(p.x, (_, i) => over(round([...at(p, i), ...at(p, i + 1)], 0)));
  /** Whether a side may go through it. Asked of each square above: in the box of a long side lie far more than those. */
  const isCut = (i: number, j: number): boolean => {
    for (const s of sides) if (i >= s[0] && i <= s[2] && j >= s[1] && j <= s[3]) return true;
    return false;
  };
  const parts = trianglesOf(p).map((t): { p: Poly; box: Box } => {
    const own = {
      x: t.map((k) => p.x[k] as number),
      y: t.map((k) => p.y[k] as number),
      tag: [0, 0, 0],
    };
    return { p: own, box: boxOf(own) };
  });
  for (const [key, own] of squares) {
    const [i, j] = [Math.floor(key / 65_536), key % 65_536];
    const [x0, y0] = [ox + i * cell, oy + j * cell];
    const [x1, y1] = [x0 + cell, y0 + cell];
    const seen = (x: number, y: number): number =>
      Math.round(from * (1 - nearest(own, x, y, reach) / reach));
    const put = (points: Point[]) => {
      const see = points.map(([x, y]) => seen(x, y));
      if (see.every((v) => v === 0)) return;
      for (let k = 1; k + 1 < points.length; k++) {
        const [a, b, c] = [points[0], points[k], points[k + 1]] as [Point, Point, Point];
        const alpha = [see[0], see[k], see[k + 1]] as [number, number, number];
        triangle(out, ...a, ...b, ...c, surface, zone, alpha);
      }
    };
    if (!isCut(i, j)) {
      if (!isIn((x0 + x1) / 2, (y0 + y1) / 2)) continue;
      put([
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ]);
      continue;
    }
    const square: Box = [x0, y0, x1, y1];
    for (const part of parts) {
      if (!meet(part.box, square)) continue;
      let left = clip(part.p, 1, 0, x0, 0);
      left = clip(left, -1, 0, -x1, 0);
      left = clip(left, 0, 1, y0, 0);
      left = clip(left, 0, -1, -y1, 0);
      if (left.x.length > 2) put(left.x.map((x, k): Point => [x, left.y[k] as number]));
    }
  }
}

const surfaceOf = (b: Built, i: number): number => {
  const park = b.lotPark[i] as number;
  return (
    park === PARK.none ? LOT_SURFACE[b.lots.kind[i] as number] : PARK_SURFACE[park]
  ) as number;
};

/** Wild land and parks, and every lot that touches one: only there two kinds of ground meet without a street between them. */
function groundsOf(b: Built): { parks: number[]; all: Shapes } {
  const parks: number[] = [];
  for (let i = 0; i < b.lots.kind.length; i++) {
    if (b.lotPark[i] !== PARK.none && runs.has(surfaceOf(b, i))) parks.push(i);
  }
  const own = new Shapes(b.lots, parks);
  const beside = function* () {
    for (let i = 0; i < b.lots.kind.length; i++) {
      if (!runs.has(surfaceOf(b, i))) continue;
      const [from, to] = [b.lots.start[i] as number, b.lots.start[i + 1] as number];
      const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = from * 2; k < to * 2; k += 2) {
        const [x, y] = [b.lots.xy[k] as number, b.lots.xy[k + 1] as number];
        box[0] = Math.min(box[0], x - 1);
        box[1] = Math.min(box[1], y - 1);
        box[2] = Math.max(box[2], x + 1);
        box[3] = Math.max(box[3], y + 1);
      }
      if (own.near(box).size > 0) yield i;
    }
  };
  return { parks, all: new Shapes(b.lots, beside()) };
}

/** What makes a real border: behind it the ground may change at once. A railing does not, because you look through it. */
const SHUTS: ReadonlySet<number> = new Set([PATH.hedge, PATH.boards, PATH.picket]);
const hedgesOf = function* (b: Built): Generator<number> {
  for (let i = 0; i < b.paths.kind.length; i++) if (SHUTS.has(b.paths.kind[i] as number)) yield i;
};

/** Both sides of every border between two kinds of ground. */
function bordersOf(b: Built, { parks, all }: ReturnType<typeof groundsOf>): Fringe[] {
  const out = new Map<string, Fringe>();
  const add = (on: number, other: number, edge: Edge) => {
    const [mine, surface] = [surfaceOf(b, on), surfaceOf(b, other)];
    const key = `${on} ${surface}`;
    const known = out.get(key);
    if (known) {
      known.edges.push(edge);
      return;
    }
    const reach = Math.min(runs.get(mine) as number, runs.get(surface) as number);
    const zone = zoneOf(reach, surface > mine);
    // Right on the border you see half of each.
    out.set(key, { on: all.shape(on), surface, zone, edges: [edge], reach, from: 128 });
  };
  const hedges = new Shapes(b.paths, hedgesOf(b));
  for (const i of parks) {
    for (const { edge, nx, ny } of piecesOf(all.shape(i).p, 6)) {
      const [ax, ay, bx, by] = edge;
      const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
      const other = all.at(x + nx * 0.8, y + ny * 0.8);
      if (other === undefined || other === i || surfaceOf(b, other) === surfaceOf(b, i)) continue;
      if (hedges.close(x, y, 1.6)) continue;
      add(i, other, edge);
      // Another park finds its own side.
      if (b.lotPark[other] === PARK.none) add(other, i, edge);
    }
  }
  return [...out.values()];
}

/** Where wild land lies at the sea without a road between them: it runs out over the grass behind the beach or the rocks. */
function shoresOf(b: Built, coast: Coast, all: Shapes): Fringe[] {
  const { shore, city, sand, rock, shoreKind } = coast;
  const n = shoreKind.length;
  const hasRoad = coastRoadAt(coast);
  const spot = (list: Float32Array, i: number): Point => [
    list[(i % n) * 2] as number,
    list[(i % n) * 2 + 1] as number,
  ];
  /** Where the grass behind the beach begins. */
  const top = (i: number): Point => {
    const [[sx, sy], [cx, cy]] = [spot(shore, i), spot(city, i)];
    const wide = Math.hypot(cx - sx, cy - sy) || 1;
    const t = Math.min(1, ((sand[i % n] as number) + (rock[i % n] as number)) / wide);
    return [sx + (cx - sx) * t, sy + (cy - sy) * t];
  };
  const grows = (i: number): boolean => {
    const { back } = SHORE_LOOK[shoreKind[i % n] as number] as (typeof SHORE_LOOK)[0];
    return back === SURFACE.grass || back === SURFACE.reeds;
  };
  const surfaces = Array.from({ length: n }, (_, i) => {
    if (hasRoad(i) || hasRoad((i + 1) % n) || !grows(i) || !grows(i + 1)) return -1;
    const [[sx, sy], [ax, ay], [bx, by]] = [spot(shore, i), spot(city, i), spot(city, i + 1)];
    const wide = Math.hypot(ax - sx, ay - sy) || 1;
    const lot = all.at(
      (ax + bx) / 2 + ((ax - sx) / wide) * 1.5,
      (ay + by) / 2 + ((ay - sy) / wide) * 1.5,
    );
    return lot === undefined ? -1 : surfaceOf(b, lot);
  });
  return surfaces.flatMap((surface, i): Fringe[] => {
    // A garden has nearly the colour of that grass.
    if ((runs.get(surface) ?? 0) < WILD) return [];
    const reach = ASHORE;
    const edges: Edge[] = [];
    for (let k = -6; k <= 6; k++) {
      const j = (i + k + n) % n;
      if (surfaces[j] === surface) edges.push([...spot(city, j), ...spot(city, j + 1)]);
    }
    const corners = [spot(city, i), spot(city, i + 1), top(i + 1), top(i)];
    const p = { x: corners.map(([x]) => x), y: corners.map(([, y]) => y), tag: [0, 0, 0, 0] };
    return [{ on: shapeOf(p), surface, zone: zoneOf(reach), edges, reach, from: 255 }];
  });
}

/** A strip along every side of a polygon, outwards, as far as it stays on its own lot. */
function fray(out: Packer, p: Poly, { isIn }: Shape, surface: number, reach: number) {
  const n = p.x.length;
  const turn = area(p) >= 0 ? 1 : -1;
  const ways = Array.from({ length: n }, (_, i): Point => {
    const [[ax, ay], [bx, by]] = [at(p, i), at(p, i + 1)];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    return [(turn * (by - ay)) / long, (-turn * (bx - ax)) / long];
  });
  const outer = ways.map(([bx, by], i): Point => {
    const [ax, ay] = ways[(i - 1 + n) % n] as Point;
    const [mx, my] = [ax + bx, ay + by];
    const long = Math.hypot(mx, my) || 1;
    // At a sharp corner it does not run on for ever.
    const far = reach / Math.max(0.6, long / 2);
    const [x, y] = at(p, i);
    return [x + (mx / long) * far, y + (my / long) * far];
  });
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [at(p, i), at(p, i + 1), outer[(i + 1) % n] as Point, outer[i] as Point];
    if (!isIn(...c) || !isIn(...d)) continue;
    triangle(out, ...a, ...b, ...c, surface, zoneOf(reach), [255, 255, 0]);
    triangle(out, ...a, ...c, ...d, surface, zoneOf(reach), [255, 0, 0]);
  }
}

/** Where each of these begins, to sort them into tiles. */
const startOf =
  (list: readonly { edges: Edge[] }[]) =>
  (i: number): Point => {
    const { edges } = list[i] as { edges: Edge[] };
    const [x, y] = edges[0] as Edge;
    return [x, y];
  };
const layAll = (list: readonly Fringe[], side: number): Generator<Tile> =>
  tilesOf(list.length, startOf(list), side, POINT, (out, i) => lay(out, list[i] as Fringe));

/** All of it that lies on the lots and under the paths. */
export function* fringeTiles(b: Built, coast: Coast | undefined, side: number): Generator<Tile> {
  const grounds = groundsOf(b);
  if (grounds.parks.length === 0) return;
  const { all, parks } = grounds;
  const laid = bordersOf(b, grounds);
  if (coast?.far) laid.push(...shoresOf(b, coast, all));
  yield* layAll(laid, side);
  const worn = parks.flatMap((lot) => {
    const [from, to] = [b.lotPaths[lot * 2] as number, b.lotPaths[lot * 2 + 1] as number];
    const own: { lot: number; path: number }[] = [];
    for (let path = from; path < to; path++) {
      if (FRAYS[b.paths.kind[path] as number]) own.push({ lot, path });
    }
    return own;
  });
  yield* tilesOf(
    worn.length,
    (i) => at(polyAt(b.paths, worn[i]?.path as number), 0),
    side,
    POINT,
    (out, i) => {
      const { lot, path } = worn[i] as (typeof worn)[0];
      const kind = b.paths.kind[path] as number;
      const surface = PATH_SURFACE[kind] as number;
      fray(out, polyAt(b.paths, path), all.shape(lot), surface, FRAYS[kind] as number);
    },
  );
}

/** Where a dirt path comes onto stone or wood: that piece of the edge, and the dirt that lies over it. */
interface Mouth {
  firm: number;
  edges: Edge[];
  dirt: Set<number>;
}

function mouthsOf(b: Built, dirt: Shapes, firm: Shapes, which: readonly number[]): Mouth[] {
  const { paths, lotPaths } = b;
  /** Per path: the one after the last path of the same lot. */
  const ends = new Int32Array(paths.kind.length);
  for (let l = 0; l * 2 < lotPaths.length; l++) {
    const to = lotPaths[l * 2 + 1] as number;
    ends.fill(to, lotPaths[l * 2], to);
  }
  const kindOf = (i: number) => paths.kind[i] as number;
  /** What is laid over a path of the same lot after it, other than more of the same. */
  const laterOf = function* (f: number, box: Box): Generator<Poly> {
    for (let i = f + 1; i < (ends[f] as number); i++) {
      if (kindOf(i) === kindOf(f) || kindOf(i) === PATH.dirt) continue;
      const p = polyAt(paths, i);
      if (meet(boxOf(p), box)) yield p;
    }
  };
  const out: Mouth[] = [];
  for (const f of which) {
    let over: Poly[] | undefined;
    const { p, box } = firm.shape(f);
    const near = [...dirt.near(box)];
    const mouth: Mouth = { firm: f, edges: [], dirt: new Set() };
    const isClose = (side: Edge): boolean => {
      const own = round(side, 0.2);
      return near.some((d) => meet(dirt.shape(d).box, own));
    };
    for (const { edge, nx, ny } of piecesOf(p, 0.5, isClose)) {
      const [x, y] = [(edge[0] + edge[2]) / 2, (edge[1] + edge[3]) / 2];
      const [ox, oy] = [x + nx * 0.15, y + ny * 0.15];
      const from = near.filter((d) => dirt.shape(d).isIn(ox, oy));
      if (from.length === 0) continue;
      // The next piece of the same path lies there: this is the middle of it, not its edge.
      const other = firm.at(ox, oy);
      if (other !== undefined && kindOf(other) === kindOf(f)) continue;
      // Something else lies over it, such as a pond.
      over ??= [...laterOf(f, box)];
      if (over.some((o) => holds(o, x - nx * 0.3, y - ny * 0.3))) continue;
      mouth.edges.push(edge);
      for (const d of from) mouth.dirt.add(d);
    }
    if (mouth.edges.length > 0) out.push(mouth);
  }
  return out;
}

/** The part of one polygon that lies in another one, in triangles. */
function* shared(a: Poly, b: Poly): Generator<Poly> {
  for (const s of trianglesOf(a)) {
    for (const t of trianglesOf(b)) {
      let left: Poly = {
        x: s.map((k) => a.x[k] as number),
        y: s.map((k) => a.y[k] as number),
        tag: [0, 0, 0],
      };
      const [p, q, r] = t.map((k) => at(b, k)) as [Point, Point, Point];
      const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) >= 0 ? 1 : -1;
      for (const [from, to] of [
        [p, q],
        [q, r],
        [r, p],
      ] as const) {
        const [nx, ny] = [-turn * (to[1] - from[1]), turn * (to[0] - from[0])];
        left = clip(left, nx, ny, nx * from[0] + ny * from[1], 0);
      }
      if (left.x.length > 2) yield left;
    }
  }
}

/** Whether somebody could have walked it out: a yard, a field or a riding track of earth is no path. */
function isPath(p: Poly): boolean {
  let longest = 0;
  for (let i = 0; i < p.x.length; i++) {
    const [[ax, ay], [bx, by]] = [at(p, i), at(p, i + 1)];
    longest = Math.max(longest, Math.hypot(bx - ax, by - ay));
  }
  return Math.abs(area(p)) < longest * WIDEST;
}

/** Dirt that comes along over these edges. */
const trod = (on: Shape, edges: Edge[]): Fringe => ({
  ...{ on, edges, surface: PATH_SURFACE[PATH.dirt] as number },
  ...{ zone: zoneOf(1), reach: TRODDEN, from: 255 },
});

/** Where a dirt path leaves its park, for the pavement of the block it lies in. */
function gatesOf(b: Built, blocks: PolySet, dirt: Shapes): Fringe[] {
  const { lots, lotPaths } = b;
  const out = new Map<number, Fringe>();
  const streets = new Shapes(blocks, blocks.kind.keys());
  for (let l = 0; l * 2 < lotPaths.length; l++) {
    let lot: Shape | undefined;
    for (let i = lotPaths[l * 2] as number; i < (lotPaths[l * 2 + 1] as number); i++) {
      if (!dirt.has(i)) continue;
      lot ??= shapeOf(polyAt(lots, l));
      for (const { edge, nx, ny } of piecesOf(dirt.shape(i).p, 1)) {
        const [x, y] = [(edge[0] + edge[2]) / 2, (edge[1] + edge[3]) / 2];
        const [ox, oy] = [x + nx * 0.5, y + ny * 0.5];
        if (lot.isIn(ox, oy) || !lot.isIn(x - nx * 0.5, y - ny * 0.5)) continue;
        const block = streets.at(ox, oy);
        if (block === undefined) continue;
        const known = out.get(block);
        if (known) known.edges.push(edge);
        else out.set(block, trod(streets.shape(block), [edge]));
      }
    }
  }
  return [...out.values()];
}

/**
 * Where a dirt path ends on tiles, asphalt, planks or the pavement. The dirt stops at the edge, and what sticks to your shoes comes
 * along.
 */
export function* mouthTiles(b: Built, blocks: PolySet, side: number): Generator<Tile> {
  const { paths } = b;
  const all = [...paths.kind.keys()];
  const dirt = new Shapes(
    paths,
    all.filter((i) => paths.kind[i] === PATH.dirt && isPath(polyAt(paths, i))),
  );
  yield* layAll(gatesOf(b, blocks, dirt), side);
  const which = all.filter(
    (i) => FIRM.has(paths.kind[i] as number) && dirt.near(boxOf(polyAt(paths, i))).size > 0,
  );
  const firm = new Shapes(paths, which);
  const mouths = mouthsOf(b, dirt, firm, which);
  yield* tilesOf(mouths.length, startOf(mouths), side, POINT, (out, i) => {
    const { firm: f, dirt: own } = mouths[i] as Mouth;
    const surface = PATH_SURFACE[paths.kind[f] as number] as number;
    for (const d of own) {
      // The dirt lies under it already.
      if (d < f) continue;
      for (const { x, y } of shared(dirt.shape(d).p, firm.shape(f).p)) {
        const points = x.map((v, k): Point => [v, y[k] as number]);
        for (let k = 1; k + 1 < points.length; k++) {
          const [p, q, r] = [points[0], points[k], points[k + 1]] as [Point, Point, Point];
          triangle(out, ...p, ...q, ...r, surface, NO_ZONE);
        }
      }
    }
  });
  // It comes along onto every piece of that path, not only the one where it begins.
  const trodden = new Map<number, Fringe>();
  for (const { firm: f, edges } of mouths) {
    for (const edge of edges) {
      for (const k of firm.near(round(edge, TRODDEN))) {
        if (paths.kind[k] !== paths.kind[f]) continue;
        const known = trodden.get(k);
        if (known) known.edges.push(edge);
        else trodden.set(k, trod(firm.shape(k), [edge]));
      }
    }
  }
  yield* layAll([...trodden.values()], side);
}
