/**
 * The world-side overview grid (spec 2C, "Overview"): lazy build, terrain refresh, building dots,
 * versions with a ring of batches, pinned copies for transfers. Pure and deterministic.
 */
import { generateTileFast, type OrePlenty, type Tile } from "../gen";
import {
  cellClass,
  cellOf,
  cellTiles,
  DOT,
  gridSide,
  isSamplePoint,
  OVERVIEW_ALPHABET,
  OVERVIEW_BUILD_SLICE,
  OVERVIEW_RING,
  OVERVIEW_ROWS_PER_PIECE,
  pointClass,
} from "./geometry";

/** One transfer piece: whole rows of the grid at one version. Rides as the game's `d`. */
export interface OverviewPiece {
  k: "ov";
  ver: number;
  /** Piece number, 0-based, and the piece count. */
  i: number;
  n: number;
  /** First row in this piece (`i * 60`). */
  row: number;
  /** The rows, one character per cell. */
  g: string;
}

/** Changed cells between two versions; each entry is `[cell index, character]`. */
export interface OverviewBatch {
  from: number;
  to: number;
  cells: [number, string][];
}

/** A delta on the wire: a batch (or several merged) as the game's `d`. */
export interface OverviewDelta extends OverviewBatch {
  k: "ovd";
}

export interface OverviewConfig {
  /** Map side in tiles. */
  side: number;
  /** The tile of an existing chunk as it is now, or undefined when its chunk does not exist. */
  readTile: (x: number, y: number) => Tile | undefined;
  /** The generator's point query. Default: `generateTileFast` for `seed` and `orePlenty`. */
  genTile?: (x: number, y: number) => Tile;
  /** The world's seed; needed when `genTile` is not given. */
  seed?: number;
  /** The world's ore setting; default "normal". */
  orePlenty?: OrePlenty;
}

/** The overview's default point query: the generator's scatter-friendly path. */
export const defaultGenTile =
  (seed: number, side: number, orePlenty: OrePlenty = "normal") =>
  (x: number, y: number): Tile =>
    generateTileFast(seed, x, y, { side, orePlenty });

export interface Overview {
  readonly side: number;
  readonly cellTiles: number;
  readonly gridSide: number;
  /** 0 before the first build, 1 when built, then up by one per batch. */
  readonly ver: number;
  readonly built: boolean;
  /** Builds the grid from the world as it is now, once, all of it. Later calls do nothing. */
  build(): void;
  /**
   * Builds the next `max` cells (default `OVERVIEW_BUILD_SLICE`, one save tick's share). Returns
   * true when the grid is built. Edits made while it is partly built are read when their cell is
   * reached, or at once for a cell already done, so the result equals one build.
   */
  buildStep(max?: number): boolean;
  /** Cells built so far (`gridSide` squared once built). */
  buildDone(): number;
  /** A tile's terrain changed. No grid yet: nothing. A sample point: its cell is read again. */
  touch(x: number, y: number): void;
  buildingAdded(x: number, y: number): void;
  buildingRemoved(x: number, y: number): void;
  /** Number of cells with a building count (the sparse map's size). */
  dotCells(): number;
  /** Save tick: the dirty cells become one batch and `ver` goes up; null when nothing changed. */
  tick(): OverviewBatch | null;
  /** The grid as of `ver` (what a transfer pins), or "" before the build. */
  grid(): string;
  /** The grid including edits not yet batched (the owner's own minimap). */
  liveGrid(): string;
  /** Batches from `v` to `ver` merged, last write per cell wins; null when the ring lost `v`. */
  deltaFrom(v: number): OverviewDelta | null;
  /** Takes (or shares) a copy of the grid at `v`; false when `v` is not the current version. */
  pin(v: number): boolean;
  /** One user of the copy at `v` is done; the copy is dropped when none uses it. */
  release(v: number): void;
  /** Distinct pinned copies. */
  pinned(): number;
  /** The whole-row pieces of a pinned version; empty when `v` is not pinned. */
  pieces(v: number): OverviewPiece[];
}

const gridString = (cells: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < cells.length; i++) s += OVERVIEW_ALPHABET[cells[i] as number];
  return s;
};

export function createOverview(cfg: OverviewConfig): Overview {
  const { side, readTile } = cfg;
  if (!cfg.genTile && cfg.seed === undefined) throw new Error("overview needs genTile or a seed");
  const genTile = cfg.genTile ?? defaultGenTile(cfg.seed as number, side, cfg.orePlenty);
  const c = cellTiles(side);
  const gs = gridSide(side);
  const total = gs * gs;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < side && y < side;
  const classAt = (x: number, y: number) => pointClass(readTile, genTile, x, y);

  const counts = new Map<number, number>();
  const dirty = new Set<number>();
  const ring: OverviewBatch[] = [];
  const pins = new Map<number, { grid: string; users: number }>();
  let live: Uint8Array | null = null;
  let pub: Uint8Array | null = null;
  let ver = 0;
  /** A grid being built in slices: the cells before `done` are final. */
  let partial: Uint8Array | null = null;
  let done = 0;

  const terrainAndDot = (i: number): number =>
    cellClass(side, i, classAt) + ((counts.get(i) ?? 0) > 0 ? DOT : 0);

  const self: Overview = {
    side,
    cellTiles: c,
    gridSide: gs,
    get ver() {
      return ver;
    },
    get built() {
      return live !== null;
    },
    build() {
      while (!live) self.buildStep(total);
    },
    buildStep(max = OVERVIEW_BUILD_SLICE) {
      if (live) return true;
      const grid = partial ?? new Uint8Array(total);
      partial = grid;
      const end = Math.min(total, done + Math.max(1, Math.floor(max)));
      for (; done < end; done++) grid[done] = terrainAndDot(done);
      if (done < total) return false;
      live = grid;
      pub = grid.slice();
      partial = null;
      ver = 1;
      dirty.clear();
      ring.length = 0;
      return true;
    },
    buildDone: () => (live ? total : done),
    touch(x, y) {
      if ((!live && !partial) || !isSamplePoint(side, x, y)) return;
      const i = cellOf(side, x, y);
      if (!live) {
        // Part-built: a cell not reached yet is read when it is; one already done is read now.
        if (partial && i < done) partial[i] = terrainAndDot(i);
        return;
      }
      const next = terrainAndDot(i);
      if (next !== live[i]) {
        live[i] = next;
        dirty.add(i);
      }
    },
    buildingAdded(x, y) {
      if (!inside(x, y)) return;
      const i = cellOf(side, x, y);
      const n = (counts.get(i) ?? 0) + 1;
      counts.set(i, n);
      if (n === 1 && live) {
        live[i] = (live[i] as number) | DOT;
        dirty.add(i);
      } else if (n === 1 && partial && i < done) {
        partial[i] = (partial[i] as number) | DOT;
      }
    },
    buildingRemoved(x, y) {
      if (!inside(x, y)) return;
      const i = cellOf(side, x, y);
      const n = counts.get(i) ?? 0;
      if (n <= 0) return;
      if (n === 1) {
        counts.delete(i);
        if (live) {
          live[i] = (live[i] as number) & ~DOT;
          dirty.add(i);
        } else if (partial && i < done) {
          partial[i] = (partial[i] as number) & ~DOT;
        }
      } else counts.set(i, n - 1);
    },
    dotCells: () => counts.size,
    tick() {
      if (!live || !pub || dirty.size === 0) return null;
      const cells: [number, string][] = [];
      for (const i of [...dirty].sort((a, b) => a - b)) {
        const v = live[i] as number;
        if (v === pub[i]) continue;
        pub[i] = v;
        cells.push([i, OVERVIEW_ALPHABET[v] as string]);
      }
      dirty.clear();
      if (cells.length === 0) return null;
      const batch: OverviewBatch = { from: ver, to: ver + 1, cells };
      ver += 1;
      ring.push(batch);
      if (ring.length > OVERVIEW_RING) ring.shift();
      return batch;
    },
    grid: () => (pub ? gridString(pub) : ""),
    liveGrid: () => (live ? gridString(live) : ""),
    deltaFrom(v) {
      if (!live || !Number.isInteger(v) || v < 1 || v > ver) return null;
      if (v === ver) return { k: "ovd", from: v, to: v, cells: [] };
      const first = ring[0];
      if (!first || v < first.from) return null;
      const merged = new Map<number, string>();
      for (const b of ring) {
        if (b.from < v) continue;
        for (const [i, ch] of b.cells) merged.set(i, ch);
      }
      const cells = [...merged].sort((a, b) => a[0] - b[0]);
      return { k: "ovd", from: v, to: ver, cells };
    },
    pin(v) {
      const have = pins.get(v);
      if (have) {
        have.users += 1;
        return true;
      }
      if (!pub || v !== ver) return false;
      pins.set(v, { grid: gridString(pub), users: 1 });
      return true;
    },
    release(v) {
      const have = pins.get(v);
      if (!have) return;
      have.users -= 1;
      if (have.users <= 0) pins.delete(v);
    },
    pinned: () => pins.size,
    pieces(v) {
      const have = pins.get(v);
      if (!have) return [];
      const n = Math.ceil(gs / OVERVIEW_ROWS_PER_PIECE);
      const out: OverviewPiece[] = [];
      for (let i = 0; i < n; i++) {
        const row = i * OVERVIEW_ROWS_PER_PIECE;
        const end = Math.min(gs, row + OVERVIEW_ROWS_PER_PIECE);
        out.push({ k: "ov", ver: v, i, n, row, g: have.grid.slice(row * gs, end * gs) });
      }
      return out;
    },
  };
  return self;
}
