/**
 * Everywhere a road goes over water. There the map has two levels: the deck with its cars, and the water
 * below it with boats and swimmers. Everything else asks here which spots lie on a deck.
 */
import { type City, type Crossing, ROAD, type Widths } from "../map/types";

/** A straight piece of deck. The ends can be slanted, when the banks are not square to the road. */
export interface Deck {
  x: number;
  y: number;
  /** The way it runs, and how long it is. */
  dx: number;
  dy: number;
  long: number;
  /** Half its width with the pavements, up to the railing. */
  half: number;
  /** Metres further along for every metre to the side. */
  skew: number;
  /** From how many metres to how many there is a railing on both sides. */
  rail: [number, number];
}

/** The pavement beside the road, as `map/banks.ts` and `draw/bridges.ts` make it. */
const sideOf = (road: number) => (road === ROAD.highway ? 1.6 : 3);
/** Metres a deck reaches onto the land, so there is no gap in between. */
const ASHORE = 3;
/** Metres from the middle of the coast road where the railing of a big bridge begins. */
const OPEN = 24;
const CELL = 120;

function acrossRiver(c: Crossing, widths: Widths): Deck {
  const [ex, ey] = [c.bx - c.ax, c.by - c.ay];
  const long = Math.hypot(ex, ey) || 1;
  const half = (widths[c.road] as number) / 2 + sideOf(c.road);
  const [dx, dy] = [ex / long, ey / long];
  return { x: c.ax, y: c.ay, dx, dy, long, half, skew: c.skew, rail: [1, long - 1] };
}

export class Decks {
  readonly all: Deck[] = [];
  private readonly cells = new Map<string, Deck[]>();

  constructor(city: City) {
    for (const island of city.islands) {
      for (const c of island.crossings) this.all.push(acrossRiver(c, city.widths));
    }
    // Between the islands: from the middle of one coast road to that of the other.
    for (const { line } of city.bridges) {
      const n = line.length / 3;
      const at = (p: number, k: number) => line[p * 3 + k] as number;
      let total = 0;
      for (let i = 0; i + 1 < n; i++) {
        total += Math.hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1));
      }
      let start = 0;
      for (let i = 0; i + 1 < n; i++) {
        const [ex, ey] = [at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)];
        const long = Math.hypot(ex, ey);
        if (long < 0.01) continue;
        const half = Math.max(at(i, 2), at(i + 1, 2)) + 2.5;
        const rail: [number, number] = [
          Math.max(0, OPEN - start),
          Math.min(long, total - OPEN - start),
        ];
        const [dx, dy] = [ex / long, ey / long];
        this.all.push({ x: at(i, 0), y: at(i, 1), dx, dy, long, half, skew: 0, rail });
        start += long;
      }
    }
    for (const d of this.all) {
      const reach = d.half + ASHORE + Math.abs(d.skew) * d.half;
      const [ax, ay, bx, by] = [d.x, d.y, d.x + d.dx * d.long, d.y + d.dy * d.long];
      const box = [
        Math.min(ax, bx) - reach,
        Math.min(ay, by) - reach,
        Math.max(ax, bx) + reach,
        Math.max(ay, by) + reach,
      ].map((v) => Math.floor(v / CELL)) as [number, number, number, number];
      for (let i = box[0]; i <= box[2]; i++) {
        for (let j = box[1]; j <= box[3]; j++) {
          const key = `${i},${j}`;
          const list = this.cells.get(key);
          if (list) list.push(d);
          else this.cells.set(key, [d]);
        }
      }
    }
  }

  /** The deck over a spot, if there is one. `more` metres wider. */
  over(x: number, y: number, more = 0): Deck | null {
    const list = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    return list?.find((d) => covers(d, x, y, more)) ?? null;
  }

  /** Whether one really is over a spot, or less than so many metres beside it. */
  beside(x: number, y: number, reach: number): boolean {
    return this.near(x, y, reach).some((d) => covers(d, x, y, 0) || farFrom(d, x, y) < reach);
  }
  /** Every deck that can come within so many metres of a spot: by squares of the map, so some are further away. */
  near(x: number, y: number, reach: number): Deck[] {
    const out = new Set<Deck>();
    const cell = (v: number) => Math.floor(v / CELL);
    for (let i = cell(x - reach); i <= cell(x + reach); i++) {
      for (let j = cell(y - reach); j <= cell(y + reach); j++) {
        for (const d of this.cells.get(`${i},${j}`) ?? []) out.add(d);
      }
    }
    return [...out];
  }
}

/** Metres from a spot to the closest edge of a deck. */
function farFrom(d: Deck, x: number, y: number): number {
  const corners = [
    [-ASHORE, -d.half],
    [d.long + ASHORE, -d.half],
    [d.long + ASHORE, d.half],
    [-ASHORE, d.half],
  ].map(([s = 0, off = 0]) => {
    const along = s + off * d.skew;
    return { x: d.x + d.dx * along - d.dy * off, y: d.y + d.dy * along + d.dx * off };
  });
  const edges = corners.map((a, k) => {
    const b = corners[(k + 1) % 4] ?? a;
    const [ex, ey] = [b.x - a.x, b.y - a.y];
    const part = ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1);
    const on = Math.max(0, Math.min(1, part));
    return Math.hypot(a.x + ex * on - x, a.y + ey * on - y);
  });
  return Math.min(...edges);
}
function covers(d: Deck, x: number, y: number, more: number): boolean {
  const [px, py] = [x - d.x, y - d.y];
  const off = py * d.dx - px * d.dy;
  if (Math.abs(off) > d.half + more) return false;
  const along = px * d.dx + py * d.dy - off * d.skew;
  return along > -ASHORE - more && along < d.long + ASHORE + more;
}
