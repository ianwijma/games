/**
 * The net over a land: 160 by 160 cells, whatever its size. The plan is made on it, and every line of the plan, such as the coast and the rivers,
 * is filed by its cells. So a large land takes about as long as a small one, and whoever asks about a spot looks at a few pieces of a line.
 *
 * All of it is plain data: it goes to a worker and back.
 */
import { noise } from "../num";

/** Cells to a side. */
export const CELLS = 160;
export interface Net {
  /** Metres to a side of a cell. */
  readonly cell: number;
  /** Metres from the middle of the land to the edge of the net. */
  readonly half: number;
  /** How many times as wide it is as a net of 16.8 km. All shapes were made at that size, and get bigger with it. */
  readonly scale: number;
}
/** That of a land so many metres wide, with the sea round it. */
export const netOf = (wide: number): Net => ({
  ...{ cell: wide / CELLS, half: wide / 2, scale: wide / 16_800 },
});

/** Of every cell the things that come near it: those of cell `c` are `items` from `start[c]` up to `start[c + 1]`. */
export interface Filed {
  readonly start: Uint32Array;
  readonly items: Uint32Array;
}

/** The column or the row that a place is in, or the closest one. */
export const clip = ({ half, cell }: Net, v: number): number =>
  Math.min(CELLS - 1, Math.max(0, Math.floor((v + half) / cell)));
/** The number of the cell that a spot is in. -1: next to the net. */
export function cellAt({ half, cell }: Net, x: number, y: number): number {
  const [i, j] = [Math.floor((x + half) / cell), Math.floor((y + half) / cell)];
  return i < 0 || j < 0 || i >= CELLS || j >= CELLS ? -1 : j * CELLS + i;
}
/** The middle of a cell. */
export const middleOf = ({ half, cell }: Net, c: number): [number, number] => [
  ((c % CELLS) + 0.5) * cell - half,
  (Math.floor(c / CELLS) + 0.5) * cell - half,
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

export type Box = readonly [x0: number, y0: number, x1: number, y1: number];
/** Files so many things, each by the box in which it counts. Null: that one is no thing. */
export function file(net: Net, many: number, boxOf: (k: number) => Box | null): Filed {
  const start = new Uint32Array(CELLS * CELLS + 1);
  const each = (k: number, does: (c: number) => void) => {
    const box = boxOf(k);
    if (!box) return;
    for (let j = clip(net, box[1]); j <= clip(net, box[3]); j++) {
      for (let i = clip(net, box[0]); i <= clip(net, box[2]); i++) does(j * CELLS + i);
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

/** The steps to the eight cells round a cell. */
export const AROUND = [1, -1, CELLS, -CELLS, CELLS + 1, CELLS - 1, 1 - CELLS, -CELLS - 1] as const;

/** Cells with how high each is, and the lowest one comes out first. */
export class Lowest {
  private readonly cells: number[] = [];
  private readonly highs: number[] = [];
  get size() {
    return this.cells.length;
  }
  push(cell: number, high: number) {
    const { cells, highs } = this;
    let k = cells.length;
    while (k > 0) {
      const up = (k - 1) >> 1;
      if ((highs[up] as number) <= high) break;
      cells[k] = cells[up] as number;
      highs[k] = highs[up] as number;
      k = up;
    }
    cells[k] = cell;
    highs[k] = high;
  }
  pop(): number {
    const { cells, highs } = this;
    const first = cells[0] as number;
    const [cell, high] = [cells.pop() as number, highs.pop() as number];
    const many = cells.length;
    let k = 0;
    while (many > 0) {
      let c = k * 2 + 1;
      if (c >= many) break;
      if (c + 1 < many && (highs[c + 1] as number) < (highs[c] as number)) c++;
      if ((highs[c] as number) >= high) break;
      cells[k] = cells[c] as number;
      highs[k] = highs[c] as number;
      k = c;
    }
    if (many > 0) [cells[k], highs[k]] = [cell, high];
    return first;
  }
}
