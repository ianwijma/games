/** The floor of a shop in half metres: what is free, and the shortest way over it. */
import { CELL, FREE, SOLID } from "./cells";
import type { Point } from "./spots";

export const WALL = 0.3;

/** Half metres of floor: free, taken, or kept free to walk. */
export class Grid {
  readonly cols: number;
  readonly rows: number;
  /** Where the first cell begins. What is left over goes to both walls. */
  readonly a0: number;
  readonly b0 = WALL;
  readonly cells: Uint8Array;
  constructor(wide: number, deep: number) {
    this.cols = Math.floor((wide - 2 * WALL) / CELL + 1e-6);
    this.rows = Math.floor((deep - 2 * WALL) / CELL + 1e-6);
    this.a0 = (wide - this.cols * CELL) / 2;
    this.cells = new Uint8Array(this.cols * this.rows);
  }
  at(i: number, j: number): number {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return SOLID;
    return this.cells[j * this.cols + i] as number;
  }
  set(i: number, j: number, value: number) {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return;
    this.cells[j * this.cols + i] = value;
  }
  /** True when every cell of a rectangle passes. Outside the shop is solid. */
  all(i0: number, j0: number, i1: number, j1: number, ok: (cell: number) => boolean): boolean {
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) if (!ok(this.at(i, j))) return false;
    return true;
  }
  fill(i0: number, j0: number, i1: number, j1: number, value: number, over = true) {
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) if (over || this.at(i, j) === FREE) this.set(i, j, value);
    }
  }
  col = (a: number) => Math.floor((a - this.a0) / CELL + 1e-6);
  row = (b: number) => Math.floor((b - this.b0) / CELL + 1e-6);
  /** Whether nothing stands on this spot. */
  isOpen = (a: number, b: number) => this.at(this.col(a), this.row(b)) !== SOLID;
  /** The middle of a cell in metres. */
  a = (i: number) => this.a0 + (i + 0.5) * CELL;
  b = (j: number) => this.b0 + (j + 0.5) * CELL;

  /**
   * The shortest way over free floor for somebody a metre wide, as spots between two cells. `null` when
   * there is none. It begins and ends beside who goes and where to, as close as there is room. `clear`: whether nothing
   * stands between two spots, or that could be on the other side of a wall.
   */
  path(
    from: Point,
    to: Point,
    clear: (p: Point, q: Point) => boolean = () => true,
  ): Point[] | null {
    const [start, goal] = [this.beside(from, clear), this.beside(to, clear)];
    if (!start || !goal) return null;
    return this.search(start, (i, j) => i === goal[0] && j === goal[1]);
  }
  /** The same to the first spot that is good enough, whichever they get to first. */
  pathTo(from: Point, good: (p: Point) => boolean): Point[] | null {
    const start = this.beside(from, () => true);
    return start && this.search(start, (i, j) => good(this.corner(i, j)));
  }
  /** Where four cells meet: somebody a metre wide stands there when all four are free. */
  private corner = (i: number, j: number): Point => ({
    a: this.a0 + i * CELL,
    b: this.b0 + j * CELL,
  });
  private isFree(i: number, j: number): boolean {
    return (
      this.at(i - 1, j - 1) !== SOLID &&
      this.at(i, j - 1) !== SOLID &&
      this.at(i - 1, j) !== SOLID &&
      this.at(i, j) !== SOLID
    );
  }
  /** The closest one of those to a spot. Null: something stands in between. */
  private beside(p: Point, clear: (p: Point, q: Point) => boolean): [number, number] | null {
    const { cols, rows } = this;
    const node: [number, number] = [
      Math.max(1, Math.min(cols - 1, Math.round((p.a - this.a0) / CELL))),
      Math.max(1, Math.min(rows - 1, Math.round((p.b - this.b0) / CELL))),
    ];
    const at = this.closest(node, (i, j) => this.isFree(i, j) && clear(p, this.corner(i, j)));
    return clear(p, this.corner(...at)) ? at : null;
  }
  /** Further and further from a spot, until one is what they look for. The way there, or null. */
  private search(
    [si, sj]: [number, number],
    isGoal: (i: number, j: number) => boolean,
  ): Point[] | null {
    const { cols, rows } = this;
    const width = cols + 1;
    const came = new Int32Array(width * (rows + 1)).fill(-1);
    const start = sj * width + si;
    came[start] = start;
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const n = queue[head] as number;
      const [i, j] = [n % width, Math.floor(n / width)];
      if (isGoal(i, j)) {
        const out: Point[] = [];
        for (let k = n; ; k = came[k] as number) {
          out.push(this.corner(k % width, Math.floor(k / width)));
          if (k === start) return out.reverse();
        }
      }
      for (const [di, dj] of STEPS) {
        const m = (j + dj) * width + i + di;
        if (i + di < 1 || j + dj < 1 || i + di >= cols || j + dj >= rows) continue;
        if (came[m] !== -1 || !this.isFree(i + di, j + dj)) continue;
        came[m] = n;
        queue.push(m);
      }
    }
    return null;
  }
  /** The free spot closest to one that may be taken. */
  private closest(
    [i, j]: [number, number],
    open: (i: number, j: number) => boolean,
  ): [number, number] {
    for (let r = 0; r < 5; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          if (open(i + di, j + dj)) return [i + di, j + dj];
        }
      }
    }
    return [i, j];
  }

  /** Every cell somebody a metre wide can reach. */
  reach(from: Point): Uint8Array {
    const { cols, rows } = this;
    const seen = new Uint8Array(cols * rows);
    const open = (i: number, j: number) => this.at(i, j) !== SOLID;
    const wideEnough = (i: number, j: number) =>
      open(i, j) && open(i + 1, j) && open(i, j + 1) && open(i + 1, j + 1);
    const [si, sj] = this.closest([this.col(from.a), this.row(from.b)], wideEnough);
    const queue = [sj * cols + si];
    const done = new Uint8Array(cols * rows);
    if (wideEnough(si, sj)) done[queue[0] as number] = 1;
    else queue.length = 0;
    for (let head = 0; head < queue.length; head++) {
      const n = queue[head] as number;
      const [i, j] = [n % cols, Math.floor(n / cols)];
      for (const [di, dj] of FOUR) seen[(j + dj) * cols + i + di] = 1;
      for (const [di, dj] of STEPS) {
        const [p, q] = [i + di, j + dj];
        if (p < 0 || q < 0 || p >= cols - 1 || q >= rows - 1) continue;
        const m = q * cols + p;
        if (done[m] || !wideEnough(p, q)) continue;
        done[m] = 1;
        queue.push(m);
      }
    }
    return seen;
  }
}
export const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const FOUR = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;
