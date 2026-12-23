/** Small tools for lines over the land: walk along them, find the nearest one, and grids of yes or no. */
import { clamp } from "../map/num";
import type { Ring, Shape } from "./sketch";

export interface Grid {
  x: number;
  y: number;
  cell: number;
  across: number;
  down: number;
}

/** Visits every point of a grid that lies in a shape, row by row. */
export function each(shape: Shape, grid: Grid, visit: (i: number) => void) {
  let [top, low] = [Infinity, -Infinity];
  for (const ring of shape) {
    for (let k = 1; k < ring.length; k += 2) {
      top = Math.min(top, ring[k] as number);
      low = Math.max(low, ring[k] as number);
    }
  }
  const from = Math.max(0, Math.ceil((top - grid.y) / grid.cell));
  const to = Math.min(grid.down - 1, Math.floor((low - grid.y) / grid.cell));
  if (to < from) return;
  // Per row the places where a side crosses it. A coast has thousands of sides, so one walk is enough.
  const rows: number[][] = Array.from({ length: to - from + 1 }, () => []);
  for (const ring of shape) {
    for (let i = 0, h = ring.length - 2; i < ring.length; h = i, i += 2) {
      const [ax, ay] = [ring[h] as number, ring[h + 1] as number];
      const [bx, by] = [ring[i] as number, ring[i + 1] as number];
      const first = Math.max(from, Math.floor((Math.min(ay, by) - grid.y) / grid.cell));
      const last = Math.min(to, Math.ceil((Math.max(ay, by) - grid.y) / grid.cell));
      for (let j = first; j <= last; j++) {
        const y = grid.y + j * grid.cell;
        if (ay > y !== by > y) rows[j - from]?.push(ax + ((bx - ax) * (y - ay)) / (by - ay));
      }
    }
  }
  rows.forEach((cuts, row) => {
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const first = Math.max(0, Math.ceil(((cuts[k] as number) - grid.x) / grid.cell));
      const last = Math.min(
        grid.across - 1,
        Math.floor(((cuts[k + 1] as number) - grid.x) / grid.cell),
      );
      for (let i = first; i <= last; i++) visit((row + from) * grid.across + i);
    }
  });
}

/** Which spots of a map lie in an area, on a fine grid. Quick to ask thousands of times. */
export class Mask {
  private readonly grid: Grid;
  private readonly bits: Uint8Array;
  constructor(width: number, height: number, shape: Shape) {
    const cell = Math.max(3, Math.max(width, height) / 2000);
    const across = Math.ceil(width / cell) + 1;
    const down = Math.ceil(height / cell) + 1;
    this.grid = { x: -width / 2, y: -height / 2, cell, across, down };
    this.bits = new Uint8Array(across * down);
    each(shape, this.grid, (i) => {
      this.bits[i] = 1;
    });
  }
  has(x: number, y: number): boolean {
    const { grid } = this;
    const i = Math.round((x - grid.x) / grid.cell);
    const j = Math.round((y - grid.y) / grid.cell);
    if (i < 0 || j < 0 || i >= grid.across || j >= grid.down) return false;
    return this.bits[j * grid.across + i] === 1;
  }
}

/** A point of a walk along a line: where it is, how far along, and which way the line goes there. */
export interface Stop {
  x: number;
  y: number;
  at: number;
  dx: number;
  dy: number;
}

/** Points about `every` metres apart, always with both ends. */
export function walk(line: Ring, every: number): Stop[] {
  const lengths: number[] = [];
  let long = 0;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
    const d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
    lengths.push(d);
    long += d;
  }
  if (long === 0) return [];
  const count = Math.max(1, Math.round(long / every));
  const out: Stop[] = [];
  let [k, before] = [0, 0];
  for (let n = 0; n <= count; n++) {
    const at = (long * n) / count;
    while (k < lengths.length - 1 && before + (lengths[k] as number) < at) {
      before += lengths[k] as number;
      k++;
    }
    const d = (lengths[k] as number) || 1;
    const t = clamp((at - before) / d, 0, 1);
    const [ax, ay, bx, by] = line.slice(k * 2, k * 2 + 4) as [number, number, number, number];
    out.push({
      x: ax + (bx - ax) * t,
      y: ay + (by - ay) * t,
      at,
      dx: (bx - ax) / d,
      dy: (by - ay) / d,
    });
  }
  return out;
}

/** Pieces of many lines, sorted by place, to find what runs close by. */
export class Near {
  private static readonly CELL = 80;
  private readonly cells = new Map<number, number[]>();
  private readonly pieces: { ax: number; ay: number; bx: number; by: number; id: number }[] = [];
  constructor(lines: Ring[], reach: number) {
    lines.forEach((line, id) => {
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, ay, bx, by] = line.slice(i, i + 4) as [number, number, number, number];
        const n = this.pieces.length;
        this.pieces.push({ ax, ay, bx, by, id });
        const c = Near.CELL;
        const [x0, x1] = [Math.min(ax, bx) - reach, Math.max(ax, bx) + reach];
        const [y0, y1] = [Math.min(ay, by) - reach, Math.max(ay, by) + reach];
        for (let p = Math.floor(x0 / c); p <= Math.floor(x1 / c); p++) {
          for (let q = Math.floor(y0 / c); q <= Math.floor(y1 / c); q++) {
            const key = p * 100_003 + q;
            const known = this.cells.get(key);
            if (known) known.push(n);
            else this.cells.set(key, [n]);
          }
        }
      }
    });
  }
  /** Metres to the closest line and which one it is. Beyond `reach` nothing is found. */
  at(x: number, y: number, skip = -1): { far: number; id: number } {
    const c = Near.CELL;
    let [far, id] = [Infinity, -1];
    for (const n of this.cells.get(Math.floor(x / c) * 100_003 + Math.floor(y / c)) ?? []) {
      const p = this.pieces[n] as (typeof this.pieces)[number];
      if (p.id === skip) continue;
      const [ex, ey] = [p.bx - p.ax, p.by - p.ay];
      const long = ex * ex + ey * ey;
      const t = long === 0 ? 0 : clamp(((x - p.ax) * ex + (y - p.ay) * ey) / long, 0, 1);
      const [dx, dy] = [p.ax + ex * t - x, p.ay + ey * t - y];
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < far) [far, id] = [d, p.id];
    }
    return { far, id };
  }
}
