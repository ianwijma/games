/**
 * A drawing as something to walk on: where a spot of it is in the building, and the way on foot from one spot to another,
 * over the floor and through the doors. No screen.
 */
import type { CivicSite } from "./buildingsites";
import type { Way } from "./civicplan";
import { DOORS } from "./civicsite";
import type { FindWay } from "./duty";
import { type Fit, FREE, type Plan, spotOf } from "./plan";
import type { Point } from "./spots";

type Cell = readonly [line: number, column: number];
/** What nobody walks through. */
export const SOLID = "#=VmGTx ";
/** A line further away than this is no line, but out of the door under it. */
const OUTSIDE = 90;
/** Half of how much room somebody needs, in signs. */
const SHOULDERS = 0.33;

export class Walk {
  private readonly across: number;
  private readonly down: number;
  constructor(
    private readonly plan: Plan,
    private readonly site: CivicSite,
    private readonly fit: Fit,
  ) {
    this.across = plan[0]?.length ?? 1;
    this.down = plan.length;
  }

  /** The line and column of a spot in the room, with what lies between two of them. */
  private onPlan({ a, b }: Point): Cell {
    const column = (a * this.across) / this.site.wide - 0.5;
    const line = this.down - 0.5 - (b * this.down) / this.site.deep;
    return [line, this.site.mirror ? column : this.across - 1 - column];
  }
  cellOf(p: Point): Cell {
    const [line, column] = this.onPlan(p);
    return [Math.round(line), Math.round(column)];
  }
  private open(line: number, column: number): boolean {
    const c = this.plan[line]?.[column];
    return c === FREE || (c !== undefined && DOORS.includes(c));
  }

  /** Whether this building has this place of the drawing. */
  has(line: number, column: number): boolean {
    const { lines, columns } = this.fit;
    const own = line >= OUTSIDE || lines.includes(Math.round(line));
    return own && columns.includes(Math.round(column));
  }
  /**
   * Where a spot of the drawing is in this building. Of floor that got wider it is the end closest to what they look
   * at. Past the last line it is out of the door under it.
   */
  spot(line: number, column: number, way: Way): Point {
    const { lines, columns } = this.fit;
    const copy = (list: readonly number[], n: number, side: -1 | 0 | 1) => {
      const own = Math.round(n);
      const [first, last] = [list.indexOf(own), list.lastIndexOf(own)];
      const at = side < 0 ? first : side > 0 ? last : Math.round((first + last) / 2);
      return at + n - own;
    };
    const c = copy(columns, column, way === "<" ? -1 : way === ">" ? 1 : 0);
    if (line < OUTSIDE) {
      const l = copy(lines, line, way === "^" ? -1 : way === "v" ? 1 : 0);
      return spotOf(this.plan, this.site, l, c);
    }
    let last = this.down - 1;
    while (last > 0 && !this.open(last, Math.round(c))) last--;
    return spotOf(this.plan, this.site, last + 1.8, c);
  }

  /** The way on foot from one spot to another. */
  readonly way: FindWay = (from, to, clear) => {
    const { across, down } = this;
    const [start, goal] = [this.enter(from, clear), this.enter(to, clear)];
    const [s, g] = [start.cell, goal.cell];
    const came = new Int32Array(across * down).fill(-1);
    came[s] = s;
    const queue = [s];
    for (let head = 0; head < queue.length && came[g] === -1; head++) {
      const n = queue[head] as number;
      const [line, column] = [Math.floor(n / across), n % across];
      for (const [dl, dc] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const [l, c] = [line + dl, column + dc];
        const m = l * across + c;
        if (c < 0 || c >= across || l < 0 || l >= down || came[m] !== -1) continue;
        if (m !== g && !this.open(l, c)) continue;
        came[m] = n;
        queue.push(m);
      }
    }
    if (came[g] === -1) return [from, to];
    const cells: Cell[] = [];
    for (let n = g; ; n = came[n] as number) {
      cells.push([Math.floor(n / across), n % across]);
      if (n === s) break;
    }
    cells.reverse();
    // The first and the last are where they really are. Right beside the post of a door they may have to go to its middle first.
    const chain: Cell[] = [
      this.onPlan(from),
      ...cells.slice(start.inside && !clear ? 1 : 0, goal.inside && !clear ? -1 : undefined),
      this.onPlan(to),
    ];
    const last = chain.length - 1;
    const spot = (k: number): Point => {
      const [line, column] = chain[k] as Cell;
      return k === 0 ? from : k === last ? to : spotOf(this.plan, this.site, line, column);
    };
    const known = new Set([s, g]);
    const goes = (k: number, next: number) =>
      this.clear(chain[k] as Cell, chain[next] as Cell, known) &&
      (!clear || clear(spot(k), spot(next)));
    const out: Point[] = [from];
    for (let k = 0; k < last; ) {
      // Straight to the furthest one they can walk to.
      let next = last;
      while (next > k + 1 && !goes(k, next)) next--;
      out.push(spot(next));
      k = next;
    }
    return out;
  };

  /** The place on the floor somebody is at, or the closest one. `inside`: they really are in it. */
  private enter(p: Point, clear?: Parameters<FindWay>[2]): { cell: number; inside: boolean } {
    const [line, column] = this.cellOf(p);
    const { across, down, plan } = this;
    const c = plan[line]?.[column];
    if (c !== undefined && !SOLID.includes(c)) {
      return { cell: line * across + column, inside: true };
    }
    // Before a door they come in by that door. Who knows the walls measures in metres from where they really stand: from the middle of the
    // wall they lean against, the floor behind it is just as close, and then they went right through (feedback 366). A round only goes
    // from stop to stop, and keeps the way that it always had.
    const [own, beside] = clear ? this.onPlan(p) : [line, column];
    const [deep, wide] = clear ? [this.site.deep / down, this.site.wide / across] : [1, 1];
    let [best, least] = [-1, Number.POSITIVE_INFINITY];
    for (let l = 0; l < down; l++) {
      for (let k = 0; k < across; k++) {
        const far = Math.hypot((l - own) * deep, (k - beside) * wide);
        if (far >= least || !this.open(l, k)) continue;
        // With a cupboard on this side, the floor behind the wall can be the closest one.
        if (clear && !clear(p, spotOf(plan, this.site, l, k))) continue;
        [best, least] = [l * across + k, far];
      }
    }
    // In the wall itself nothing is clear, so then they take the closest one after all.
    if (best < 0) return clear ? this.enter(p) : { cell: 0, inside: false };
    return { cell: best, inside: false };
  }

  /** Whether somebody can walk straight from one spot to another, with room for their shoulders. */
  private clear(from: Cell, to: Cell, known: ReadonlySet<number>): boolean {
    const [dl, dc] = [to[0] - from[0], to[1] - from[1]];
    const far = Math.hypot(dl, dc);
    if (far < 0.01) return true;
    const steps = Math.ceil(far / 0.2);
    for (let k = 0; k <= steps; k++) {
      for (const side of [-SHOULDERS, 0, SHOULDERS]) {
        const line = Math.round(from[0] + (dl * k) / steps - (dc / far) * side);
        const column = Math.round(from[1] + (dc * k) / steps + (dl / far) * side);
        if (!this.open(line, column) && !known.has(line * this.across + column)) return false;
      }
    }
    return true;
  }
}
