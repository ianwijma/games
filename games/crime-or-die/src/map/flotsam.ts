/** What lies on the beaches without towels: see `beaches.ts`. Worked out per beach, from the finished map. */
import { type Bay, duneFrom } from "./beaches";
import type { Piece } from "./coastpiece";
import { cos, hash, sin, TAU, unit } from "./num";
import { holds, type Poly, polyAt } from "./poly";
import { pieceOf } from "./shore";
import { type City, type Island, PATH } from "./types";

/** `size`: 1 is normal. Of a plank path it is half of how long that is. */
export interface Flotsam {
  /** Its name, for when a car drove through it. */
  key: string;
  what:
    | ("tuft" | "shrub" | "fence" | "walk")
    | ("log" | "weed" | "stone")
    | ("hull" | "net" | "hut" | "pots");
  x: number;
  y: number;
  /** Along the coast, or which way it lies. */
  dx: number;
  dy: number;
  size: number;
  dice: number;
}
type What = Flotsam["what"];

/** Metres of one piece of a fence in the dunes, and of a net between its posts. */
export const FENCE = 3;
/** How long and how wide something is that nobody drives or walks through. Null: that is no obstacle, or it breaks. */
export function bulkOf({ what, size: k }: Flotsam): readonly [number, number] | null {
  if (what === "hut") return [3.4 * k, 4 * k];
  if (what === "hull") return [5.2 * k, 1.9 * k];
  // Over a small one you step, and a car drives over it.
  if (what === "log") return k > 1 ? [4.8 * k, 0.6 * k] : null;
  if (what === "stone") return k > 0.9 ? [1.5 * k, 1.15 * k] : null;
  return null;
}

/** Metres of a square, and how far round itself something in it still counts. */
const [SQUARE, ROUND] = [32, 9];
/** Things by the squares they are in or close to. */
class Squares<T> {
  private readonly all = new Map<number, T[]>();
  private key(x: number, y: number): number {
    return Math.floor(x / SQUARE) * 1e5 + Math.floor(y / SQUARE);
  }
  add(one: T, x0: number, y0: number, x1: number, y1: number) {
    for (let i = Math.floor((x0 - ROUND) / SQUARE); i <= Math.floor((x1 + ROUND) / SQUARE); i++) {
      for (let j = Math.floor((y0 - ROUND) / SQUARE); j <= Math.floor((y1 + ROUND) / SQUARE); j++) {
        const list = this.all.get(i * 1e5 + j);
        if (list) list.push(one);
        else this.all.set(i * 1e5 + j, [one]);
      }
    }
  }
  at(x: number, y: number): readonly T[] {
    return this.all.get(this.key(x, y)) ?? [];
  }
}

/** Stairs, piers and car parks along the shore of an island: nothing lies on those. */
const paved = new WeakMap<Island, Squares<Poly>>();
function pavedOf(island: Island): Squares<Poly> {
  const old = paved.get(island);
  if (old) return old;
  const out = new Squares<Poly>();
  paved.set(island, out);
  const { paths, shorePaths } = island;
  for (let k = 0; k < shorePaths; k++) {
    if (paths.kind[k] === PATH.grass) continue;
    const p = polyAt(paths, k);
    out.add(p, Math.min(...p.x), Math.min(...p.y), Math.max(...p.x), Math.max(...p.y));
  }
  return out;
}

/** Lays things on one beach, always the same ones. */
class Strewer {
  readonly out: Flotsam[] = [];
  private dices = 0;
  private readonly paved: Squares<Poly>;
  constructor(
    private readonly island: Island,
    private readonly bay: Bay,
  ) {
    this.paved = pavedOf(island);
  }
  roll(): number {
    return unit(hash(this.bay.seed, this.dices++, 7, 2));
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.roll();
  }
  /** Whether nothing is built within so many metres. */
  free(x: number, y: number, r: number): boolean {
    return this.paved
      .at(x, y)
      .every(
        (p) =>
          !holds(p, x, y) &&
          !holds(p, x + r, y) &&
          !holds(p, x - r, y) &&
          !holds(p, x, y + r) &&
          !holds(p, x, y - r),
      );
  }
  add(what: What, [x, y]: readonly [number, number], dx: number, dy: number, size: number) {
    const key = `bay:${this.island.index}:${this.bay.points[0]}:${this.out.length}`;
    this.out.push({ key, what, x, y, dx, dy, size, dice: this.roll() });
  }
  /** One thing, turned so far away from the coast, with so many metres of room round its middle. */
  put(what: What, p: Piece, at: readonly [number, number], size: number, turn: number, room = 1.5) {
    const spot = p.at(...at);
    if (!this.free(...spot, room)) return;
    const [c, s] = [cos(turn), sin(turn)];
    this.add(what, spot, p.ax * c - p.ay * s, p.ay * c + p.ax * s, size);
  }
  /** Pieces of a fence, one behind the other. */
  row(what: "fence" | "net", p: Piece, at: readonly [number, number], many: number) {
    const turn = this.range(-0.14, 0.14);
    const [c, s] = [cos(turn), sin(turn)];
    const [dx, dy] = [p.ax * c - p.ay * s, p.ay * c + p.ax * s];
    const [x, y] = p.at(...at);
    if (!this.free(x, y, (many * FENCE) / 2 + 1)) return;
    for (let k = 0; k < many; k++) {
      const far = (k - (many - 1) / 2) * FENCE;
      this.add(what, [x + dx * far, y + dy * far], dx, dy, 1);
    }
  }
  /** Visits the beach every so many metres. */
  every(step: number, visit: (p: Piece, along: number) => void) {
    let next = step * this.range(0.3, 0.7);
    for (const i of this.bay.points) {
      const p = pieceOf(this.island, i);
      for (; next < p.long; next += step) visit(p, next);
      next -= p.long;
    }
  }
}

function dunes(s: Strewer) {
  /** Where the dunes begin and end there, in metres from the water. */
  const from = (p: Piece) => duneFrom(p.sand) + 5;
  const till = (p: Piece) => p.deep - 6.5;
  const walks = new Squares<readonly [number, number]>();
  s.every(130, (p, along) => {
    const [a, b] = [Math.max(6, from(p) - 5), p.deep - 4.6];
    if (b - a < 8) return;
    const middle = p.at((a + b) / 2, along);
    if (![a, (a + b) / 2, b].every((d) => s.free(...p.at(d, along), 1.4))) return;
    s.add("walk", middle, p.ox, p.oy, (b - a) / 2);
    for (let d = a; d <= b; d += 2) {
      const spot = p.at(d, along);
      walks.add(spot, ...spot, ...spot);
    }
  });
  const offWalks = (p: Piece, at: readonly [number, number], r: number) => {
    const [x, y] = p.at(...at);
    return walks.at(x, y).every(([a, b]) => (x - a) * (x - a) + (y - b) * (y - b) > r * r);
  };
  s.every(4.2, (p, along) => {
    for (let d = from(p); d < till(p); d += 4.6) {
      const at = [d + s.range(-2, 2), along + s.range(-2, 2)] as const;
      if (!offWalks(p, at, 2.4)) continue;
      // Close to the sea only grass grows. Bushes stand behind the first dunes.
      const far = (at[0] - from(p)) / Math.max(1, till(p) - from(p));
      const what = s.roll();
      if (what < 0.44) s.put("tuft", p, at, s.range(0.7, 1.35), s.range(0, TAU), 0.6);
      else if (what < 0.44 + 0.15 * far) {
        s.put("shrub", p, at, s.range(0.8, 1.5), s.range(0, TAU), 1.8);
      }
    }
  });
  // Fences along the front, some way apart.
  let nth = 0;
  s.every(3 * FENCE + 0.5, (p, along) => {
    if (nth++ % 8 > 3 || p.deep - from(p) < 12) return;
    const at = [from(p) - 1.5 + (nth % 2) * 0.7, along] as const;
    if (offWalks(p, at, 7)) s.row("fence", p, at, 3);
  });
  s.every(46, (p, along) => {
    const at = [s.range(4, Math.max(5, p.sand * 0.4)), along] as const;
    s.put("log", p, at, s.range(0.5, 0.9), s.range(-0.6, 0.6));
  });
}

function wild(s: Strewer) {
  // The line where the last high water left everything.
  s.every(3.4, (p, along) => {
    if (s.roll() > 0.62) return;
    const at = [Math.min(p.sand * 0.5, 7.5) + s.range(-1.1, 1.1), along] as const;
    s.put("weed", p, at, s.range(0.6, 1.5), s.range(-0.3, 0.3), 0.5);
  });
  s.every(15, (p, along) => {
    const at = [s.range(4, Math.max(5, p.sand * 0.8)), along] as const;
    s.put("log", p, at, s.range(0.7, 1.7), s.range(-0.9, 0.9));
  });
  s.every(11, (p, along) => {
    s.put("stone", p, [s.range(-3, p.sand + p.rock), along], s.range(0.5, 1.7), s.range(0, TAU));
  });
  s.every(6, (p, along) => {
    const edge = p.sand + p.rock;
    if (p.deep - edge < 9) return;
    const at = [edge + s.range(-6, p.deep - edge - 6), along] as const;
    s.put("tuft", p, at, s.range(0.8, 1.5), s.range(0, TAU), 0.5);
  });
}

function boats(s: Strewer) {
  s.every(13, (p, along) => {
    if (p.sand < 9 || s.roll() < 0.25) return;
    const at = [s.range(6, Math.min(16, p.sand - 2)), along] as const;
    s.put("hull", p, at, s.range(0.85, 1.25), TAU / 4 + s.range(-0.3, 0.3), 3);
  });
  s.every(34, (p, along) => {
    if (p.sand < 16) return;
    s.row("net", p, [p.sand * s.range(0.62, 0.8), along], s.roll() < 0.5 ? 3 : 4);
  });
  s.every(24, (p, along) => {
    s.put("pots", p, [p.sand * s.range(0.5, 0.95), along], s.range(0.8, 1.2), s.range(0, TAU));
  });
  s.every(29, (p, along) => {
    if (p.deep - p.sand - p.rock < 14) return;
    // Its door looks at the sea, whichever way round the coast runs.
    const turn = p.ax * p.oy - p.ay * p.ox > 0 ? TAU / 2 : 0;
    s.put("hut", p, [p.deep - s.range(10.5, 12.5), along], s.range(0.9, 1.15), turn, 4);
  });
}

const lying = new WeakMap<Bay, Flotsam[]>();
/** Everything that lies on one beach. Nothing on one with towels: the map has that itself. */
export function flotsamOf(city: City, bay: Bay): Flotsam[] {
  const old = lying.get(bay);
  if (old) return old;
  const s = new Strewer(city.islands[bay.island] as Island, bay);
  if (bay.kind === "dunes") dunes(s);
  if (bay.kind === "wild") wild(s);
  if (bay.kind === "boats") boats(s);
  lying.set(bay, s.out);
  return s.out;
}
