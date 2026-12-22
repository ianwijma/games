/**
 * The guest's overview cache (spec 2C, "Guest"). Assembles one version at a time, installs a
 * complete grid, applies a delta only on its `from`. Pure: no clock, no random, no I/O.
 */
import { OVERVIEW_MAX_SIDE, OVERVIEW_ROWS_PER_PIECE } from "./geometry";

const CELLS = /^[0-9A-V]+$/;
const MAX_PIECES = Math.ceil(OVERVIEW_MAX_SIDE / OVERVIEW_ROWS_PER_PIECE);
const MAX_PIECE_CHARS = OVERVIEW_ROWS_PER_PIECE * OVERVIEW_MAX_SIDE;

interface Assembly {
  ver: number;
  n: number;
  parts: Map<number, string>;
}

export interface OverviewCache {
  /** Version of the installed complete grid, or null. */
  ver: number | null;
  /** The installed grid, row by row, or null. */
  grid: string | null;
  /** Cells a side of the installed grid (0 when none). */
  width: number;
  asm: Assembly | null;
}

/** What `applyOverviewPiece` did. */
export type OverviewApply = "installed" | "delta" | "partial" | "ignored" | "invalid";

export const createOverviewCache = (): OverviewCache => ({
  ver: null,
  grid: null,
  width: 0,
  asm: null,
});

/** A new `cacheId` or `worldEpoch`: forget everything. */
export function resetOverviewCache(cache: OverviewCache): void {
  cache.ver = null;
  cache.grid = null;
  cache.width = 0;
  cache.asm = null;
}

/** For the ack's `ov`: the version of the complete grid held, or null. */
export const overviewVersion = (cache: OverviewCache): number | null => cache.ver;

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

function assemble(asm: Assembly): { grid: string; width: number } | null {
  const first = asm.parts.get(0);
  if (first === undefined) return null;
  let width: number;
  if (asm.n === 1) {
    width = Math.round(Math.sqrt(first.length));
  } else {
    width = first.length / OVERVIEW_ROWS_PER_PIECE;
  }
  if (!isInt(width) || width < 1 || width > OVERVIEW_MAX_SIDE) return null;
  let grid = "";
  for (let i = 0; i < asm.n; i++) {
    const g = asm.parts.get(i);
    if (g === undefined || g.length % width !== 0) return null;
    if (i < asm.n - 1 && g.length !== OVERVIEW_ROWS_PER_PIECE * width) return null;
    grid += g;
  }
  return grid.length === width * width ? { grid, width } : null;
}

/** Takes one overview piece or delta (the game's `d`). */
export function applyOverviewPiece(cache: OverviewCache, d: unknown): OverviewApply {
  if (typeof d !== "object" || d === null) return "invalid";
  const m = d as Record<string, unknown>;
  if (m.k === "ov") return applyPiece(cache, m);
  if (m.k === "ovd") return applyDelta(cache, m);
  return "invalid";
}

function applyPiece(cache: OverviewCache, m: Record<string, unknown>): OverviewApply {
  const { ver, i, n, row, g } = m;
  if (!isInt(ver) || ver < 1 || !isInt(n) || n < 1 || n > MAX_PIECES) return "invalid";
  if (!isInt(i) || i < 0 || i >= n) return "invalid";
  if (row !== i * OVERVIEW_ROWS_PER_PIECE) return "invalid";
  if (typeof g !== "string" || g.length < 1 || g.length > MAX_PIECE_CHARS || !CELLS.test(g)) {
    return "invalid";
  }
  // Older than, or the same as, what is installed.
  if (cache.ver !== null && ver <= cache.ver) return "ignored";
  if (cache.asm && ver < cache.asm.ver) return "ignored";
  if (!cache.asm || ver > cache.asm.ver) cache.asm = { ver, n, parts: new Map() };
  const asm = cache.asm;
  if (asm.n !== n) return "invalid";
  if (asm.parts.has(i)) return "ignored";
  asm.parts.set(i, g);
  if (asm.parts.size < asm.n) return "partial";
  const done = assemble(asm);
  cache.asm = null;
  if (!done) return "invalid";
  cache.ver = asm.ver;
  cache.grid = done.grid;
  cache.width = done.width;
  return "installed";
}

function applyDelta(cache: OverviewCache, m: Record<string, unknown>): OverviewApply {
  const { from, to, cells } = m;
  if (!isInt(from) || !isInt(to) || to <= from || !Array.isArray(cells)) return "invalid";
  if (cache.ver === null || cache.grid === null || from !== cache.ver) return "ignored";
  const next = cache.grid.split("");
  for (const cell of cells) {
    if (!Array.isArray(cell) || cell.length !== 2) return "invalid";
    const [index, ch] = cell as [unknown, unknown];
    if (!isInt(index) || index < 0 || index >= next.length) return "invalid";
    if (typeof ch !== "string" || ch.length !== 1 || !CELLS.test(ch)) return "invalid";
    next[index] = ch;
  }
  cache.grid = next.join("");
  cache.ver = to;
  return "delta";
}
