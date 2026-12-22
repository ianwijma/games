/**
 * Overview geometry and terrain classes (spec 2C, "Overview"). Pure: no clock, no random, no I/O.
 *
 * The grid is at most `OVERVIEW_MAX_SIDE` cells a side at any map size. A cell reads 16 sample
 * points through `pointClass`, which is the only way a cell reads terrain.
 */
import { GROUND, MOUNTAIN, OVERLAY_TREE, type Tile, WATER } from "../gen";

/** Most cells on one side of the grid, at any map size up to 65,536 tiles. */
export const OVERVIEW_MAX_SIDE = 128;

/** 32 symbols that JSON never escapes, one UTF-8 byte each. */
export const OVERVIEW_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUV";

/** Whole rows in one transfer piece (60 rows x 128 cells = 7,680 characters). */
export const OVERVIEW_ROWS_PER_PIECE = 60;

/** Batches kept for deltas (16 s at 4 save ticks a second). */
export const OVERVIEW_RING = 64;

/**
 * Cells the worker builds in one save tick (d263): a whole grid costs up to about 5.5 s at the
 * largest sizes, so it is built in slices and seats wait in "none" until it is done.
 */
export const OVERVIEW_BUILD_SLICE = 2048;

/** Terrain classes. */
export const CLASS_GROUND = 0;
export const CLASS_TREES = 1;
export const CLASS_ROCK = 2;
export const CLASS_ORE = 3;
export const CLASS_WATER = 4;

/** Added to the class when a building stands in the cell. */
export const DOT = 8;

/** A tie goes to the rarer class, in this order: water, ore, rock, trees, ground. */
export const TIE_ORDER: readonly number[] = [
  CLASS_WATER,
  CLASS_ORE,
  CLASS_ROCK,
  CLASS_TREES,
  CLASS_GROUND,
];

/** The smallest of 4, 8, 16 ... tiles with `ceil(side / cell) <= OVERVIEW_MAX_SIDE`. */
export function cellTiles(side: number): number {
  let c = 4;
  while (Math.ceil(side / c) > OVERVIEW_MAX_SIDE) c *= 2;
  return c;
}

/** Cells on one side of the grid. */
export function gridSide(side: number): number {
  return Math.ceil(side / cellTiles(side));
}

/** The cell index (`row * gridSide + column`) holding tile (x, y). */
export function cellOf(side: number, x: number, y: number): number {
  const c = cellTiles(side);
  return Math.floor(y / c) * gridSide(side) + Math.floor(x / c);
}

/**
 * The 16 sample points of a cell: offsets `i * (c / 4) + floor(c / 8)` for i 0..3 on each axis,
 * a coordinate past the last tile (a partial last cell) clamped to the last tile. Row-major.
 */
export function samplePoints(side: number, cellIndex: number): [number, number][] {
  const c = cellTiles(side);
  const g = gridSide(side);
  const q = c / 4;
  const o = Math.floor(c / 8);
  const x0 = (cellIndex % g) * c;
  const y0 = Math.floor(cellIndex / g) * c;
  const last = side - 1;
  const out: [number, number][] = [];
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      out.push([Math.min(x0 + i * q + o, last), Math.min(y0 + j * q + o, last)]);
    }
  }
  return out;
}

/** True when changing tile (x, y) can change its cell: it is one of the cell's sample points. */
export function isSamplePoint(side: number, x: number, y: number): boolean {
  if (!(x >= 0 && y >= 0 && x < side && y < side)) return false;
  const c = cellTiles(side);
  const q = c / 4;
  const o = Math.floor(c / 8);
  const last = side - 1;
  // Cheap reject: the formula, or the clamped last tile.
  const fx = (x % c) % q === o || x === last;
  const fy = (y % c) % q === o || y === last;
  if (!fx || !fy) return false;
  for (const [px, py] of samplePoints(side, cellOf(side, x, y))) {
    if (px === x && py === y) return true;
  }
  return false;
}

/** A tile's terrain class. Ore counts only while ore is left in it. */
export function terrainClass(tile: Tile): number {
  if (tile.ground === WATER) return CLASS_WATER;
  if (tile.ground === MOUNTAIN) return CLASS_ROCK;
  if (tile.overlay === OVERLAY_TREE) return CLASS_TREES;
  if (tile.ground === GROUND && tile.overlay >= 1 && tile.overlay <= 4 && tile.amount > 0) {
    return CLASS_ORE;
  }
  return CLASS_GROUND;
}

/**
 * The one terrain read: the tile as it is now when its chunk exists (`read` returns it), else the
 * generator's point query. No chunk is made and nothing is cached.
 */
export function pointClass(
  read: (x: number, y: number) => Tile | undefined,
  gen: (x: number, y: number) => Tile,
  x: number,
  y: number,
): number {
  return terrainClass(read(x, y) ?? gen(x, y));
}

/** The most common class among a cell's 16 points; a tie goes by `TIE_ORDER`. */
export function cellClass(
  side: number,
  cellIndex: number,
  classAt: (x: number, y: number) => number,
): number {
  const counts = [0, 0, 0, 0, 0];
  for (const [x, y] of samplePoints(side, cellIndex)) {
    const k = classAt(x, y);
    counts[k] = (counts[k] ?? 0) + 1;
  }
  let best = CLASS_GROUND;
  let bestN = -1;
  for (const k of TIE_ORDER) {
    const n = counts[k] ?? 0;
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  return best;
}
