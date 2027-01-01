/**
 * The way along the streets to a spot, for who goes there themselves (row 281). It works out once how far every
 * corner of the city is from there. After that it knows the way from anywhere, so a wrong turn costs nothing.
 *
 * Highways on legs run above a road at street level, so the way along that road is right for who drives on top too.
 */
import { Ways } from "../map/network";
import type { City } from "../map/types";
import { SPEED } from "../traffic/pace";
import { wholeNetwork } from "../traffic/roads";

/** Pieces of road are sorted into squares of so many metres, to find the closest one. */
const CELL = 90;
const keyOf = (i: number, j: number) => i * 1_000_003 + j;

/** The spot on a road that is the closest to somewhere. */
interface Door {
  /** The piece of road, a number in `Ways`. */
  piece: number;
  x: number;
  y: number;
  /** Metres from there to that road. */
  off: number;
}

/** All roads of the city, with every small street and the bridges. */
export class Streets {
  readonly ways: Ways;
  private readonly cells = new Map<number, number[]>();

  constructor(city: City) {
    const ways = new Ways(wholeNetwork(city).net);
    this.ways = ways;
    for (let e = 0; e < ways.long.length; e++) {
      const [a, b] = this.ends(e);
      const [ax, ay, bx, by] = [ways.x(a), ways.y(a), ways.x(b), ways.y(b)];
      const [i1, j1] = [Math.max(ax, bx), Math.max(ay, by)].map((v) => Math.floor(v / CELL)) as [
        number,
        number,
      ];
      for (let i = Math.floor(Math.min(ax, bx) / CELL); i <= i1; i++) {
        for (let j = Math.floor(Math.min(ay, by) / CELL); j <= j1; j++) {
          const list = this.cells.get(keyOf(i, j));
          if (list) list.push(e);
          else this.cells.set(keyOf(i, j), [e]);
        }
      }
    }
  }

  /** The two points a piece of road lies between. */
  ends(piece: number): [number, number] {
    const { edges } = this.ways.net;
    return [edges[piece * 3] as number, edges[piece * 3 + 1] as number];
  }

  /** The closest road. Null when there is none within two kilometres. */
  door(x: number, y: number): Door | null {
    const [ci, cj] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    let best = null as Door | null;
    for (const reach of [1, 3, 8, 24]) {
      for (let i = ci - reach; i <= ci + reach; i++) {
        for (let j = cj - reach; j <= cj + reach; j++) {
          for (const e of this.cells.get(keyOf(i, j)) ?? []) {
            const d = this.on(e, x, y);
            if (!best || d.off < best.off) best = d;
          }
        }
      }
      // Further out than the squares it looked in there can be a closer one.
      if (best && best.off <= reach * CELL) return best;
    }
    return best;
  }
  /** The spot on one piece of road that is the closest. */
  private on(piece: number, x: number, y: number): Door {
    const { ways } = this;
    const [a, b] = this.ends(piece);
    const [ax, ay] = [ways.x(a), ways.y(a)];
    const [ex, ey] = [ways.x(b) - ax, ways.y(b) - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    const [px, py] = [ax + ex * t, ay + ey * t];
    return { piece, x: px, y: py, off: Math.hypot(px - x, py - y) };
  }

  /** Everything it takes to lead somebody to a spot, on foot or in a car. Null when no road is close to it. */
  to(x: number, y: number, drives: boolean): Lead | null {
    const door = this.door(x, y);
    return door && new Lead(this, { x, y }, door, drives);
  }
}

/** The way to one spot, from anywhere. */
export class Lead {
  /** The point of the network it all counts from. */
  private readonly end: number;
  private readonly far: Float64Array;
  private readonly by: Int32Array;

  constructor(
    private readonly streets: Streets,
    readonly goal: { x: number; y: number },
    /** Where the street is the closest to it. */
    readonly door: Door,
    /** Who drives takes the quickest way, who walks the shortest one. */
    readonly drives: boolean,
  ) {
    const { ways } = streets;
    const [a, b] = streets.ends(door.piece);
    this.end = this.apart(a, door) <= this.apart(b, door) ? a : b;
    ({ far: this.far, by: this.by } = ways.from(this.end, (e) => this.cost(e)));
  }
  /** What a metre of this road costs: seconds in a car, and metres on foot. */
  private cost(piece: number): number {
    return this.drives ? 1 / (SPEED[this.streets.ways.road(piece)] || 9) : 1;
  }
  private apart(k: number, { x, y }: { x: number; y: number }): number {
    const { ways } = this.streets;
    return Math.hypot(ways.x(k) - x, ways.y(k) - y);
  }

  /** The way from a spot, as x and y in pairs: from the closest street to the goal. Null when no road goes there. */
  from(x: number, y: number): number[] | null {
    const { streets, door, goal, end, far, by } = this;
    const { ways } = streets;
    const here = streets.door(x, y);
    if (!here) return null;
    const out = [here.x, here.y];
    if (here.piece !== door.piece) {
      const cost = this.cost(here.piece);
      const [a, b] = streets.ends(here.piece).map((k) => ({
        k,
        all: this.apart(k, here) * cost + (far[k] as number),
      })) as [{ k: number; all: number }, { k: number; all: number }];
      const first = a.all <= b.all ? a : b;
      if (first.all === Infinity) return null;
      const [p, q] = streets.ends(door.piece);
      const other = p === end ? q : p;
      for (let k = first.k; ; k = ways.other(by[k] as number, k)) {
        out.push(ways.x(k), ways.y(k));
        // From the other end of the last piece they do not go past the goal and back.
        if (k === end || (k === other && by[k] === door.piece)) break;
      }
    }
    out.push(door.x, door.y, goal.x, goal.y);
    return out;
  }
}
