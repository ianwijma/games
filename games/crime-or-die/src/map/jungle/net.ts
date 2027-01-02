/**
 * The net over the jungle: 160 by 160 cells of 105 metres. The plan is made on it, and every line of the plan, such as the coast and the
 * rivers, is filed by its cells. So whoever asks about a spot looks at a few pieces of a line, however big the land is.
 *
 * All of it is plain data: it goes to a worker and back.
 */
import { noise } from "../num";

/** Cells to a side, and metres of one. Together 16.8 km: a square of the grid on which middles lie, see `map/middle.ts`. */
export const [CELLS, CELL] = [160, 105];
/** Metres from the middle of the land to the edge of the net. */
export const HALF = (CELLS * CELL) / 2;

/** Of every cell the things that come near it: those of cell `c` are `items` from `start[c]` up to `start[c + 1]`. */
export interface Filed {
  readonly start: Uint32Array;
  readonly items: Uint32Array;
}

const clip = (v: number) => Math.min(CELLS - 1, Math.max(0, Math.floor((v + HALF) / CELL)));
/** The number of the cell that a spot is in. -1: next to the net. */
export function cellAt(x: number, y: number): number {
  const [i, j] = [Math.floor((x + HALF) / CELL), Math.floor((y + HALF) / CELL)];
  return i < 0 || j < 0 || i >= CELLS || j >= CELLS ? -1 : j * CELLS + i;
}
/** The middle of a cell. */
export const middleOf = (c: number): [number, number] => [
  ((c % CELLS) + 0.5) * CELL - HALF,
  (Math.floor(c / CELLS) + 0.5) * CELL - HALF,
];

/**
 * Smooth noise from -1 to 1, as `noise`, but out of two nets that lie askew. With one net big shapes get straight edges from north to south,
 * and from high above you see those. It costs twice as much.
 */
export function soft(seed: number, channel: number, x: number, y: number, cell: number): number {
  const one = noise(seed, channel, x * 0.829 + y * 0.559, y * 0.829 - x * 0.559, cell);
  const other = noise(
    seed,
    channel + 200,
    x * 0.974 - y * 0.225,
    y * 0.974 + x * 0.225,
    cell * 0.87,
  );
  return (one + other) * 0.66;
}

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
/** Files so many things, each by the box in which it counts. Null: that one is no thing. */
export function file(many: number, boxOf: (k: number) => Box | null): Filed {
  const start = new Uint32Array(CELLS * CELLS + 1);
  const each = (k: number, does: (c: number) => void) => {
    const box = boxOf(k);
    if (!box) return;
    for (let j = clip(box[1]); j <= clip(box[3]); j++) {
      for (let i = clip(box[0]); i <= clip(box[2]); i++) does(j * CELLS + i);
    }
  };
  const count = (c: number) => {
    start[c + 1] = (start[c + 1] as number) + 1;
  };
  for (let k = 0; k < many; k++) each(k, count);
  for (let c = 0; c < CELLS * CELLS; c++) {
    start[c + 1] = (start[c + 1] as number) + (start[c] as number);
  }
  const items = new Uint32Array(start[CELLS * CELLS] as number);
  const next = start.slice();
  for (let k = 0; k < many; k++) {
    each(k, (c) => {
      const at = next[c] as number;
      items[at] = k;
      next[c] = at + 1;
    });
  }
  return { start, items };
}
