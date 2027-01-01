/** Everything that lies flat: coast, blocks, lots, paths and road lines, as triangles. */

import { coastRoadAt } from "../map/coastroad";
import { polyAt } from "../map/lots";
import { holds, type Poly, type PolySet } from "../map/poly";
import { Stream } from "../map/stream";
import { heightAt } from "../map/terrain";
import {
  type Built,
  type Coast,
  type Crossing,
  FADES,
  type Ground,
  isShorePath,
  PARK,
  PATH,
  ROAD,
  ROWS,
  SUNK,
  type Terrain,
  type Water,
  type Widths,
} from "../map/types";
import {
  type Kerb,
  kerbsOf,
  type Pair,
  pairsOf,
  rememberShifts,
  shiftsOf,
  ZONE,
  type Zone,
  zonesOf,
} from "../map/zebras";
import { standsAlong } from "../traffic/fences";
import { boundsIn, Packer, type Tile, tilesOf } from "./gl";
import { LOT_SURFACE, PARK_SURFACE, PATH_SURFACE, SURFACE } from "./surfaces";

export const NO_ZONE = 255;
/** In how many directions the rows of a field can run. */
export const ROW_WAYS = 55;
/** Width of the pavement along the beach, in metres. */
export const PROMENADE = 5;

export function triangle(
  out: Packer,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  surface: number,
  zone: number,
  alpha = [255, 255, 255] as [number, number, number],
) {
  out.f(ax, ay);
  out.b(surface, zone, alpha[0], 0);
  out.f(bx, by);
  out.b(surface, zone, alpha[1], 0);
  out.f(cx, cy);
  out.b(surface, zone, alpha[2], 0);
}

const isRound = (p: Poly): boolean => {
  const n = p.x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const k = (i + 2) % n;
    const ax = (p.x[j] as number) - (p.x[i] as number);
    const ay = (p.y[j] as number) - (p.y[i] as number);
    const bx = (p.x[k] as number) - (p.x[j] as number);
    const by = (p.y[k] as number) - (p.y[j] as number);
    if (ax * by - ay * bx < -0.01) return false;
  }
  return true;
};

const minus = (a: [number, number], b: [number, number]): [number, number] => [
  a[0] - b[0],
  a[1] - b[1],
];

/** On a hill no side of a triangle is longer than this, in metres, so the ground bends with it. */
const HILL_STEP = 44;

/**
 * A triangle that follows the hills. Each side is cut in the middle on its own account, so two
 * triangles next to each other always get the same points and no gap opens between them.
 */
function drape(
  out: Packer,
  land: Terrain,
  corners: [number, number][],
  surface: number,
  zone: number,
  guard = 12,
) {
  let side = -1;
  let longest = HILL_STEP * HILL_STEP;
  for (let i = 0; i < 3 && guard > 0; i++) {
    const [ax, ay] = corners[i] as [number, number];
    const [bx, by] = corners[(i + 1) % 3] as [number, number];
    const long = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
    if (long <= longest) continue;
    const hilly = [0.25, 0.5, 0.75].some(
      (t) => heightAt(land, ax + (bx - ax) * t, ay + (by - ay) * t) > 0,
    );
    if (!hilly) continue;
    side = i;
    longest = long;
  }
  const [a, b, c] = [0, 1, 2].map((k) => corners[(Math.max(0, side) + k) % 3]) as [
    [number, number],
    [number, number],
    [number, number],
  ];
  if (side < 0) {
    triangle(out, ...a, ...b, ...c, surface, zone);
    return;
  }
  const middle: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  drape(out, land, [a, middle, c], surface, zone, guard - 1);
  drape(out, land, [middle, b, c], surface, zone, guard - 1);
}

/** Asphalt under every hill: the slab under the whole city is flat and would lie too low there. */
export function hillMesh(land: Terrain): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const up = (i: number, j: number) => land.up[j * land.wide + i] as number;
  for (let j = 0; j + 1 < land.high; j++) {
    for (let i = 0; i + 1 < land.wide; i++) {
      if (up(i, j) + up(i + 1, j) + up(i, j + 1) + up(i + 1, j + 1) === 0) continue;
      const [x0, y0] = [land.x + i * land.cell, land.y + j * land.cell];
      const [x1, y1] = [x0 + land.cell, y0 + land.cell];
      quad(out, [x0, y0, x1, y0, x1, y1, x0, y1], SURFACE.asphalt);
    }
  }
  return out.done();
}

/** Fills a polygon. */
export function fill(out: Packer, p: Poly, surface: number, zone: number, land: Terrain) {
  const at = (k: number): [number, number] => [p.x[k] as number, p.y[k] as number];
  for (const [a, b, c] of trianglesOf(p)) {
    if (land.wide > 0) drape(out, land, [at(a), at(b), at(c)], surface, zone);
    else triangle(out, ...at(a), ...at(b), ...at(c), surface, zone);
  }
}

/** The triangles that make up a polygon, as numbers of its corners. Shapes with dents are cut up ear by ear. */
export function trianglesOf(p: Poly): [number, number, number][] {
  const n = p.x.length;
  const out: [number, number, number][] = [];
  const tri = (a: number, b: number, c: number) => out.push([a, b, c]);
  if (isRound(p)) {
    for (let i = 1; i < n - 1; i++) tri(0, i, i + 1);
    return out;
  }
  const left = Array.from({ length: n }, (_, i) => i);
  const side = (a: number, b: number, c: number) =>
    ((p.x[b] as number) - (p.x[a] as number)) * ((p.y[c] as number) - (p.y[a] as number)) -
    ((p.y[b] as number) - (p.y[a] as number)) * ((p.x[c] as number) - (p.x[a] as number));
  let guard = n * n;
  while (left.length > 3 && guard-- > 0) {
    let done = false;
    for (let i = 0; i < left.length; i++) {
      const a = left[(i - 1 + left.length) % left.length] as number;
      const b = left[i] as number;
      const c = left[(i + 1) % left.length] as number;
      if (side(a, b, c) <= 0) continue;
      if (
        left.some(
          (q) =>
            q !== a &&
            q !== b &&
            q !== c &&
            side(a, b, q) > 0 &&
            side(b, c, q) > 0 &&
            side(c, a, q) > 0,
        )
      ) {
        continue;
      }
      tri(a, b, c);
      left.splice(i, 1);
      done = true;
      break;
    }
    if (!done) break;
  }
  for (let i = 1; i < left.length - 1; i++)
    tri(left[0] as number, left[i] as number, left[i + 1] as number);
  return out;
}

export function quad(
  out: Packer,
  [ax, ay, bx, by, cx, cy, dx, dy]: number[],
  surface: number,
  alpha = [255, 255] as [number, number],
) {
  const c = [ax, ay, bx, by, cx, cy, dx, dy] as number[];
  const at = (i: number) => c[i] as number;
  triangle(out, at(0), at(1), at(2), at(3), at(4), at(5), surface, NO_ZONE, [
    alpha[0],
    alpha[0],
    alpha[1],
  ]);
  triangle(out, at(0), at(1), at(4), at(5), at(6), at(7), surface, NO_ZONE, [
    alpha[0],
    alpha[1],
    alpha[1],
  ]);
}

/**
 * Per kind of shore, in the order of `SHORE`: the ground behind the sand and rock, what covers the
 * drop to the water, how far out the water stays shallow, and how clearly you see that.
 */
export const SHORE_LOOK: {
  back: number;
  face: number;
  shallow: number;
  clear: number;
  foam: number;
}[] = [
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 42, clear: 215, foam: 5 },
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 95, clear: 245, foam: 6 },
  { back: SURFACE.quay, face: SURFACE.wall, shallow: 14, clear: 60, foam: 0 },
  { back: SURFACE.pavement, face: SURFACE.wall, shallow: 22, clear: 130, foam: 2 },
  { back: SURFACE.grass, face: SURFACE.cliff, shallow: 28, clear: 170, foam: 8 },
  { back: SURFACE.grass, face: SURFACE.rock, shallow: 30, clear: 160, foam: 5 },
  { back: SURFACE.reeds, face: SURFACE.mud, shallow: 70, clear: 200, foam: 0 },
];

/** The island before anything is built: the water's edge and one big slab of asphalt. */
export function coastMesh(coast: Coast): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const n = coast.shoreKind.length;
  const at = (a: Float32Array, i: number) => a[i] as number;
  const { shore, city, sand, rock, drop } = coast;
  const [mx, my] = [coast.x, coast.y];
  const look = (i: number) => SHORE_LOOK[coast.shoreKind[i] as number] as (typeof SHORE_LOOK)[0];
  /** A spot at point i, so many metres from the water inland. Less than 0 is out at sea. */
  const spot = (i: number, inland: number): [number, number] => {
    const [x, y] = [at(shore, i * 2), at(shore, i * 2 + 1)];
    const [ex, ey] = [at(city, i * 2) - x, at(city, i * 2 + 1) - y];
    const d = Math.hypot(ex, ey) || 1;
    const t = Math.min(inland, d) / d;
    return [x + ex * t, y + ey * t];
  };
  const out2sea = (i: number, m: number): [number, number] => {
    const [x, y] = [at(shore, i * 2), at(shore, i * 2 + 1)];
    const d = Math.hypot(x - mx, y - my) || 1;
    return [x + ((x - mx) / d) * m, y + ((y - my) / d) * m];
  };
  type Side = (i: number) => [number, number];
  const strip = (
    from: Side,
    to: Side,
    surface: (i: number) => number,
    alpha: (i: number) => [number, number] = () => [255, 255],
    deep: (i: number) => [number, number] = () => [0, 0],
  ) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const s = surface(i);
      if (s < 0) continue;
      const [a, b] = [alpha(i), alpha(j)];
      const [p, q] = [deep(i), deep(j)];
      const corners = [
        [...from(i), a[0], p[0]],
        [...from(j), b[0], q[0]],
        [...to(j), b[1], q[1]],
        [...to(i), a[1], p[1]],
      ] as [number, number, number, number][];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [x, y, see, down] = corners[k] as [number, number, number, number];
        out.f(x, y);
        out.b(s, NO_ZONE, Math.round(see), Math.min(255, Math.round(down * 4)));
      }
    }
  };
  // Kinds run into each other over a few points, or the water would show a seam.
  const soft = (pick: (i: number) => number, reach: number) => {
    const from = Array.from({ length: n }, (_, i) => pick(i));
    return from.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += from[(i + k + n) % n] as number;
      return sum / (reach * 2 + 1);
    });
  };
  const shallow = soft((i) => look(i).shallow, 7);
  const clear = soft((i) => look(i).clear, 7);
  const foam = soft((i) => look(i).foam, 3);
  const of = (list: number[], i: number) => list[i] as number;
  const edge: Side = (i) => spot(i, 0);
  const below = (i: number): number => at(drop, i);

  strip(
    edge,
    (i) => out2sea(i, of(shallow, i)),
    () => SURFACE.shallow,
    (i) => [of(clear, i), of(clear, i) * 0.4],
  );
  strip(
    (i) => out2sea(i, of(shallow, i)),
    (i) => out2sea(i, of(shallow, i) * 3.4),
    () => SURFACE.shallow,
    (i) => [of(clear, i) * 0.4, 0],
  );
  strip(
    edge,
    (i) => out2sea(i, of(foam, i)),
    (i) => (of(foam, i) > 0.5 ? SURFACE.foam : -1),
    () => [235, 0],
    (i) => [below(i), below(i)],
  );
  // The shadow of high ground on the water, on the side away from the sun.
  const SUN = [0.55, 0.65];
  const shaded = (i: number): number => {
    const [x, y] = [at(shore, i * 2) - mx, at(shore, i * 2 + 1) - my];
    const d = Math.hypot(x, y) || 1;
    return Math.max(0, (x * (SUN[0] as number) + y * (SUN[1] as number)) / d) * at(drop, i);
  };
  strip(
    edge,
    (i) => {
      const [x, y] = spot(i, 0);
      const long = at(drop, i) * 0.9;
      return [x + (SUN[0] as number) * long, y + (SUN[1] as number) * long];
    },
    (i) => (shaded(i) > 1.2 ? SURFACE.shade : -1),
    () => [105, 105],
  );
  // What covers the drop: a slope of rock, or a straight wall when there is no rock.
  const wallTop = (i: number) => at(sand, i) + at(rock, i);
  strip(
    (i) => spot(i, at(sand, i)),
    (i) => spot(i, wallTop(i)),
    (i) => (at(drop, i) > 0.2 || at(rock, i) > 0.5 ? look(i).face : -1),
    undefined,
    (i) => [below(i), 0],
  );
  const beach = (i: number) => (at(sand, i) > 0.3 || at(sand, (i + 1) % n) > 0.3 ? 1 : 0);
  const mud = (i: number) => look(i).face === SURFACE.mud;
  strip(
    edge,
    (i) => spot(i, at(sand, i)),
    (i) => (beach(i) ? (mud(i) ? SURFACE.mud : SURFACE.sand) : -1),
    undefined,
    (i) => [below(i), below(i)],
  );
  strip(
    edge,
    (i) => spot(i, Math.min(5, at(sand, i) * 0.4)),
    (i) => (beach(i) && !mud(i) ? SURFACE.wet : -1),
    () => [255, 150],
    (i) => [below(i), below(i)],
  );
  const road: Side = (i) => [at(city, i * 2), at(city, i * 2 + 1)];
  // Behind it lies grass, or the concrete of the port. Marsh and paving lie on top of the grass, and
  // end little by little: marsh in loose clumps, paving in a curve towards the road.
  let round = 0;
  for (let i = 0; i < n; i++) round += Math.hypot(...minus(road(i), road((i + 1) % n)));
  const back = (s: number, metres: number) =>
    soft((i) => (look(i).back === s ? 1 : 0), Math.max(1, Math.round((metres * n) / round)));
  const [marsh, paved] = [back(SURFACE.reeds, 45), back(SURFACE.pavement, 75)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const top: Side = (i) => spot(i, wallTop(i));
  strip(top, road, (i) => (look(i).back === SURFACE.quay ? SURFACE.quay : SURFACE.grass));
  strip(
    top,
    road,
    (i) =>
      of(marsh, i) + of(marsh, (i + 1) % n) > 0 && look(i).back !== SURFACE.quay
        ? SURFACE.reeds
        : -1,
    (i) => [of(marsh, i) * 255, of(marsh, i) * 255],
  );
  strip(
    (i) => {
      const [[ax, ay], [bx, by]] = [top(i), road(i)];
      const t = ease(Math.max(0, of(paved, i) * 2 - 1));
      return [bx + (ax - bx) * t, by + (ay - by) * t];
    },
    road,
    (i) => (of(paved, i) + of(paved, (i + 1) % n) > 0 ? SURFACE.pavement : -1),
  );
  // A promenade next to the coast road.
  const wide = (i: number) => {
    const [x, y] = road(i);
    const d = Math.hypot(at(shore, i * 2) - x, at(shore, i * 2 + 1) - y);
    return spot(i, Math.max(wallTop(i), d - PROMENADE));
  };
  const hasRoad = coastRoadAt(coast);
  strip(wide, road, (i) => (hasRoad(i) && hasRoad((i + 1) % n) ? SURFACE.pavement : -1));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    triangle(
      out,
      mx,
      my,
      at(city, i * 2),
      at(city, i * 2 + 1),
      at(city, j * 2),
      at(city, j * 2 + 1),
      SURFACE.asphalt,
      NO_ZONE,
    );
  }
  return out.done();
}

/** Bytes per point of everything that lies flat. */
export const POINT = 12;
/** Bytes per point of a road line. */
const LINE_POINT = 32;

/** The first corner of polygon i. */
const cornerOf = (set: PolySet, i: number): [number, number] => {
  const k = (set.start[i] as number) * 2;
  return [set.xy[k] as number, set.xy[k + 1] as number];
};

function polyTiles(
  set: PolySet,
  land: Terrain,
  side: number,
  surfaceOf: (kind: number, i: number) => number,
) {
  return tilesOf(
    set.kind.length,
    (i) => cornerOf(set, i),
    side,
    POINT,
    (out, i) => {
      const kind = set.kind[i] as number;
      fill(out, polyAt(set, i), surfaceOf(kind, i), kind, land);
    },
  );
}

export const blockTiles = (g: Ground, land: Terrain, side: number) =>
  polyTiles(g.blocks, land, side, () => SURFACE.pavement);
export const lotTiles = (b: Built, land: Terrain, side: number) =>
  polyTiles(b.lots, land, side, (zone, i) => {
    const park = b.lotPark[i] as number;
    return (park === PARK.none ? LOT_SURFACE[zone] : PARK_SURFACE[park]) as number;
  });
/** How far a pier stands above the water, in quarter metres, and how thick the beam along its edge is. */
const [PIER_HIGH, BEAM] = [14, 2] as const;
/** Metres between two posts of a wooden pier, how thick they are, and how far the first one stands from a corner. */
const [POSTS, POST, INSET] = [4, 0.42, 0.35] as const;
/** How dark the water below a pier is, of 255. */
const SHADE = 120;

/** Water that is painted on the land: a river, or a basin in a quay. */
const POOLS: number[] = [PATH.water, PATH.basin, PATH.river, PATH.puddle];
const pools = new WeakMap<Built, ReadonlySet<number>>();
/**
 * The piers and quays that stand in such water. Everything else that has sides stands in the sea, and those sides are drawn before
 * all land and all decks: see `sideTiles`. In a pool the water itself would lie over them then.
 */
function inPools(b: Built): ReadonlySet<number> {
  const known = pools.get(b);
  if (known) return known;
  const out = new Set<number>();
  const { paths } = b;
  const water: { p: Poly; box: [number, number, number, number] }[] = [];
  for (let i = 0; i < paths.kind.length; i++) {
    if (!isShorePath(b, i)) continue;
    const p = polyAt(paths, i);
    if (POOLS.includes(paths.kind[i] as number)) {
      water.push({
        p,
        box: [Math.min(...p.x), Math.min(...p.y), Math.max(...p.x), Math.max(...p.y)],
      });
      continue;
    }
    if (!p.tag.includes(1)) continue;
    const isIn = (x: number, y: number) =>
      water.some(
        ({ p: w, box }) => x > box[0] && x < box[2] && y > box[1] && y < box[3] && holds(w, x, y),
      );
    if (p.x.some((x, k) => isIn(x, p.y[k] as number))) out.add(i);
  }
  pools.set(b, out);
  return out;
}
/** The sides of the piers and quays in the sea. They lie under all land and under every deck (feedback 325). */
export function* sideTiles(b: Built): Generator<Tile> {
  const out = new Packer();
  const pooled = inPools(b);
  for (let i = 0; i < b.paths.kind.length; i++) {
    if (!isShorePath(b, i) || pooled.has(i)) continue;
    sides(out, polyAt(b.paths, i), b.paths.kind[i] as number);
  }
  if (out.size > 0) yield { data: out.done(), bounds: boundsIn(out.done(), POINT) };
}
/**
 * What you see of a pier below its deck. A quay and a wall of rocks are closed. A wooden one is open: a beam along its edge, posts
 * down to the water, and shade in between (feedback 326).
 */
function sides(out: Packer, p: Poly, kind: number) {
  const n = p.x.length;
  for (let k = 0; k < n; k++) {
    if (p.tag[k] !== 1) continue;
    const j = (k + 1) % n;
    const [ax, ay] = [p.x[k] as number, p.y[k] as number];
    const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
    const long = Math.hypot(ex, ey);
    if (long < 0.01) continue;
    /** Upright, from so many metres along the edge to so many, and from one height to another. */
    const quad = (from: number, to: number, top: number, foot: number, s: number, alpha = 255) => {
      const corner = (at: number, down: number) => {
        out.f(ax + (ex / long) * at, ay + (ey / long) * at);
        out.b(s, NO_ZONE, alpha, down);
      };
      corner(from, top);
      corner(to, top);
      corner(to, foot);
      corner(from, top);
      corner(to, foot);
      corner(from, foot);
    };
    if (kind !== PATH.planks) {
      quad(0, long, 0, PIER_HIGH, kind === PATH.rock ? SURFACE.rock : SURFACE.wall);
      continue;
    }
    quad(0, long, BEAM, PIER_HIGH, SURFACE.shade, SHADE);
    const free = long - 2 * INSET;
    const gaps = Math.max(1, Math.round(free / POSTS));
    for (let i = 0; i <= gaps && free > POST; i++) {
      const at = INSET + (free * i) / gaps;
      quad(at - POST / 2, at + POST / 2, BEAM, PIER_HIGH, SURFACE.post);
    }
    quad(0, long, 0, BEAM, SURFACE.post);
  }
}

/**
 * Alleys, piers, and the paths, ponds and fields in parks. The shore, the harbour and the rivers come
 * first, as one piece: there the parts lie on top of each other over long distances.
 */
export function* pathTiles(b: Built, land: Terrain, side: number): Generator<Tile> {
  const { paths, shorePaths } = b;
  const out = new Packer();
  const pooled = inPools(b);
  for (let i = 0; i < shorePaths; i++) path(out, paths, i, land, pooled.has(i));
  if (out.size > 0) yield { data: out.done(), bounds: boundsIn(out.done(), POINT) };
  yield* lotPathTiles(b, land, side, (kind) => !THIN.includes(kind));
}

/** What `map/quays.ts` added to the finished island, on top of all the rest. */
export function* laterTiles(b: Built, land: Terrain): Generator<Tile> {
  const out = new Packer();
  const pooled = inPools(b);
  for (let i = b.later?.paths ?? Infinity; i < b.paths.kind.length; i++) {
    path(out, b.paths, i, land, pooled.has(i));
  }
  if (out.size > 0) yield { data: out.done(), bounds: boundsIn(out.done(), POINT) };
}

const FENCES: number[] = [PATH.fence, PATH.picket, PATH.hedge, PATH.boards];
/** Too thin to see from far away, and more than half of all there is to draw. */
const THIN: number[] = [...FENCES, PATH.marking];
/**
 * Fences and hedges round the lots, as lines on the ground. They lie on top of everything of `pathTiles`.
 * For when you are too high up for the ones that stand there: those have openings, and these do not.
 */
export const fenceTiles = (b: Built, land: Terrain, side: number): Generator<Tile> =>
  lotPathTiles(b, land, side, (kind, i) => FENCES.includes(kind) && stands(b, i));
/** Thin things that are only paint: lines on an airfield, and pads in a yard. */
export const markTiles = (b: Built, land: Terrain, side: number): Generator<Tile> =>
  lotPathTiles(b, land, side, (kind, i) => THIN.includes(kind) && !stands(b, i));
const stands = ({ paths }: Built, i: number): boolean =>
  FENCES.includes(paths.kind[i] as number) && standsAlong(polyAt(paths, i)) !== null;

function lotPathTiles(
  { paths, lots, lotPaths, shorePaths }: Built,
  land: Terrain,
  side: number,
  wanted: (kind: number, i: number) => boolean,
): Generator<Tile> {
  // All paths of one lot stay together, or a later one could end up under an earlier one.
  const lotOf = new Int32Array(paths.kind.length).fill(-1);
  for (let l = 0; l * 2 < lotPaths.length; l++) {
    lotOf.fill(l, lotPaths[l * 2], lotPaths[l * 2 + 1]);
  }
  const own: number[] = [];
  for (let i = shorePaths; i < paths.kind.length; i++) {
    if (wanted(paths.kind[i] as number, i)) own.push(i);
  }
  return tilesOf(
    own.length,
    (k) => {
      const i = own[k] as number;
      const lot = lotOf[i] as number;
      return lot < 0 ? cornerOf(paths, i) : cornerOf(lots, lot);
    },
    side,
    POINT,
    (tile, k) => path(tile, paths, own[k] as number, land),
  );
}

function path(out: Packer, paths: PolySet, i: number, land: Terrain, withSides = true) {
  const kind = paths.kind[i] as number;
  const p = polyAt(paths, i);
  if (SUNK.includes(kind)) {
    // Round shapes all of them, so a fan will do. The tags say how deep every corner lies.
    const corner = (c: number) => {
      const tag = p.tag[c] as number;
      out.f(p.x[c] as number, p.y[c] as number);
      out.b(PATH_SURFACE[kind] as number, NO_ZONE, tag >= FADES ? 0 : 255, tag % FADES);
    };
    for (let k = 1; k + 1 < p.x.length; k++) {
      corner(0);
      corner(k);
      corner(k + 1);
    }
    return;
  }
  // The sides of a pier go down to the water. They lie under its deck.
  if (withSides) sides(out, p, kind);
  fill(out, p, PATH_SURFACE[kind] as number, ROWS.includes(kind) ? rowsOf(p) : NO_ZONE, land);
}

/**
 * Which way the rows of a field run: along its longest side. Goes where a zone would be, as 200 for
 * the direction of x and 254 for almost half a turn.
 */
function rowsOf(p: Poly): number {
  const n = p.x.length;
  let long = 0;
  let angle = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = (p.x[j] as number) - (p.x[i] as number);
    const dy = (p.y[j] as number) - (p.y[i] as number);
    if (dx * dx + dy * dy <= long) continue;
    long = dx * dx + dy * dy;
    angle = Math.atan2(dy, dx);
  }
  const turn = (angle / Math.PI + 1) % 1;
  return 200 + (Math.round(turn * ROW_WAYS) % ROW_WAYS);
}

/**
 * The parts of every side where it draws the middle line. The side across the road covers the same
 * middle, so only one of the two may draw it: the first one in the list.
 */
function middles(kerbs: readonly Kerb[], pairs: readonly Pair[]): [number, number][][] {
  const out = kerbs.map((k): [number, number][] => [[0, k.len]]);
  for (const [i, , from, to] of pairs) {
    out[i] = (out[i] as [number, number][]).flatMap(([s, t]): [number, number][] => {
      const parts: [number, number][] = [];
      if (from > s + 0.3) parts.push([s, Math.min(t, from)]);
      if (to < t - 0.3) parts.push([Math.max(s, to), t]);
      return parts;
    });
  }
  return out;
}

/** How far a side reaches over the middle, so it can draw the whole middle line. */
export const OVER = 0.5;

/**
 * The lines on the roads, taken from the kerbs, so they always fit the streets. Streets first and the
 * main roads last, as one piece: where two meet, the bigger one keeps its lines.
 */
export function* roadTiles(g: Ground, widths: Widths, side: number): Generator<Tile> {
  const kerbs = kerbsOf(g.blocks, widths);
  const pairs = pairsOf(kerbs);
  const own = middles(kerbs, pairs);
  const shifts = shiftsOf(kerbs, pairs);
  rememberShifts(g.blocks, kerbs, shifts);
  const zones = zonesOf(kerbs, pairs);
  /** For the shader: 0 without a corner, and otherwise 1 and how far the zebra lies from it. */
  const corner = (is: number, shift: number) => (is ? 1 + Math.round(shift * 8) : 0);
  const strip = (out: Packer, i: number, from: number, to: number, middle: number, z?: Zone) => {
    const k = kerbs[i] as Kerb;
    const [first, last] = shifts[i] as [number, number];
    const wide = k.half + OVER * middle;
    const ends = z
      ? [z.way > 0 ? 1 : 0, z.way < 0 ? 1 : 0]
      : [corner(k.start, first), corner(k.end, last)];
    // The half of a zebra whose corner is across the road: as if there was a corner here too.
    const move = z ? (z.way > 0 ? -z.at : 1000 - z.at) : 0;
    const point = (along: number, across: number) => {
      out.f(k.ax + k.ux * along + k.uy * across, k.ay + k.uy * along - k.ux * across);
      out.f(along + move, across, z ? 1000 : k.len, k.half, k.before + along);
      out.b(k.road, ends[0] as number, ends[1] as number, middle);
    };
    point(from, 0);
    point(to, 0);
    point(to, wide);
    point(from, 0);
    point(to, wide);
    point(from, wide);
  };
  const lines = (out: Packer, i: number) => {
    const k = kerbs[i] as Kerb;
    const parts = (zones[i] as Zone[])
      .map((z) => ({ z, a: z.way > 0 ? z.at : z.at - ZONE, b: z.way > 0 ? z.at + ZONE : z.at }))
      .sort((p, q) => p.a - q.a);
    /** A piece of the road, cut where a zebra from across the road comes in. */
    const piece = (from: number, to: number, middle: number) => {
      let at = from;
      for (const { z, a, b } of parts) {
        const [s, t] = [Math.max(at, a), Math.min(to, b)];
        if (t <= s) continue;
        if (s > at) strip(out, i, at, s, middle);
        strip(out, i, s, t, middle, z);
        at = t;
      }
      if (at < to) strip(out, i, at, to, middle);
    };
    let at = 0;
    for (const [from, to] of own[i] as [number, number][]) {
      if (from > at) piece(at, from, 0);
      piece(from, to, 1);
      at = to;
    }
    if (at < k.len) piece(at, k.len, 0);
  };
  const ofClass = (road: number) => [...kerbs.keys()].filter((i) => kerbs[i]?.road === road);
  const streets = ofClass(ROAD.street);
  yield* tilesOf(
    streets.length,
    (n) => {
      const k = kerbs[streets[n] as number] as Kerb;
      return [k.ax, k.ay];
    },
    side,
    LINE_POINT,
    (out, n) => lines(out, streets[n] as number),
  );
  const out = new Packer();
  for (const w of g.waters) bankLines(out, w, g.crossings, widths);
  for (const c of g.crossings) crossingLines(out, c, widths);
  for (const road of [ROAD.avenue, ROAD.boulevard, ROAD.highway]) {
    for (const i of ofClass(road)) lines(out, i);
  }
  if (out.size > 0) yield { data: out.done(), bounds: boundsIn(out.done(), LINE_POINT) };
}

/** The lines on a low bridge, from bank to bank. */
function crossingLines(out: Packer, c: Crossing, widths: Widths) {
  const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
  const len = Math.hypot(ex, ey) || 1;
  const [nx, ny] = [-ey / len, ex / len];
  const half = (widths[c.road] as number) / 2;
  for (const side of [1, -1]) {
    // One of the two halves draws the middle line.
    const over = side === 1 ? OVER : 0;
    const point = (t: number, kerb: boolean) => {
      const off = kerb ? half * side : -over;
      const a = t + (off * c.skew) / len;
      out.f(c.ax + ex * a + nx * off, c.ay + ey * a + ny * off);
      out.f(len * t, kerb ? 0 : half + over, len, half, len * t);
      out.b(c.road, 0, 0, side === 1 ? 1 : 0);
    };
    point(0, true);
    point(1, true);
    point(1, false);
    point(0, true);
    point(1, false);
    point(0, false);
  }
}

/** The half of a road along a river that lies at the water. The blocks draw the other half. */
function bankLines(out: Packer, w: Water, crossings: Crossing[], widths: Widths) {
  const s = new Stream(w);
  const half = (widths[w.road] as number) / 2;
  const [from, town] = w.town;
  for (const side of [1, -1]) {
    const bank = w.banks[side > 0 ? 0 : 1];
    const kerb = (at: number, across: number) => s.spot(at, side * (bank + across));
    let along = 0;
    const parts = 4;
    for (let k = from * parts; k < town * parts; k++) {
      const [a, b] = [k / parts, (k + 1) / parts];
      const [ax, ay] = kerb(a, 0);
      const [bx, by] = kerb(b, 0);
      const len = Math.hypot(bx - ax, by - ay);
      const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
      const open = crossings.some((c) => {
        const r = (widths[c.road] as number) / 2 + 6;
        return Math.hypot(c.ax - mx, c.ay - my) < r || Math.hypot(c.bx - mx, c.by - my) < r;
      });
      if (!open) {
        const point = (at: number, run: number, across: number) => {
          out.f(...kerb(at, across));
          out.f(run, across, 1e6, half, run);
          out.b(w.road, 0, 0, 0);
        };
        point(a, along, 0);
        point(b, along + len, 0);
        point(b, along + len, half);
        point(a, along, 0);
        point(b, along + len, half);
        point(a, along, half);
      }
      along += len;
    }
  }
}

/** The outer half of the coast road, which no block draws. */
export function coastRoadMesh(coasts: Coast[], widths: Widths): Uint8Array<ArrayBuffer> {
  const out = new Packer();
  const road = ROAD.avenue;
  const half = (widths[road] as number) / 2;
  for (const coast of coasts) {
    const { city } = coast;
    const n = city.length / 2;
    const hasRoad = coastRoadAt(coast);
    let along = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (!hasRoad(i) || !hasRoad(j)) continue;
      const [ax, ay] = [city[i * 2] as number, city[i * 2 + 1] as number];
      const dx = (city[j * 2] as number) - ax;
      const dy = (city[j * 2 + 1] as number) - ay;
      const len = Math.hypot(dx, dy) || 1;
      const point = (t: number, across: number) => {
        out.f(ax + dx * t - (dy / len) * across, ay + dy * t + (dx / len) * across);
        // The blocks on the land side draw the middle line.
        out.f(along + len * t, across, 1e6, half, along + len * t);
        out.b(road, 0, 0, 0);
      };
      point(0, 0);
      point(1, 0);
      point(1, half);
      point(0, 0);
      point(1, half);
      point(0, half);
      along += len;
    }
  }
  return out.done();
}
