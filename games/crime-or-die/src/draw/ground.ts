/** What lies flat on an island: blocks, lots, paths and hills, as triangles. The coast and the lines on the roads are in `ground/`. */

import { polyAt } from "../map/lots";
import { holds, type Poly, type PolySet } from "../map/poly";
import {
  type Built,
  FADES,
  type Ground,
  isShorePath,
  PARK,
  PATH,
  ROWS,
  SUNK,
  type Terrain,
} from "../map/types";
import { standsAlong } from "../traffic/fences";
import { boundsIn, Packer, type Tile, tilesOf } from "./gl";
import { fill, NO_ZONE, POINT, quad } from "./ground/triangles";
import { LOT_SURFACE, PARK_SURFACE, PATH_SURFACE, SURFACE } from "./surfaces";

/** In how many directions the rows of a field can run. */
export const ROW_WAYS = 55;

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
