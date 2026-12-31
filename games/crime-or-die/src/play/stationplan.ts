/**
 * All spots of a station where somebody can stand, and how they join: over the platforms, up the stairs and out to the street. The
 * passengers walk over it, and so do officers who come down after somebody. It takes a while to find out, so that goes a bit at a
 * time. No screen.
 */
import type { Station } from "../map/types";
import type { Stand, StationWalk } from "./stationwalk";

/** Metres between two spots. */
export const CELL = 0.6;
/** Metres in height between two floors at one spot, or it is the same one. And the highest step that somebody takes. */
const [STAIR, STEP] = [0.75, 0.55];
const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const;
/** Every square and the ones round it. */
const ROUND = [[0, 0], ...WAYS] as const;
/** Metres between two exits, or it is the same one. */
const APART = 5;
const keyOf = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;

/** A spot somebody can stand on, and where they can go from there. */
export interface Spot {
  x: number;
  y: number;
  at: Stand;
  next: number[];
  /** Where the street begins right behind it. Null: it does not. */
  out: { x: number; y: number } | null;
}
/** From every spot the next one on the shortest way to somewhere, or -1, and how many spots that way has. */
export interface Route {
  way: Int32Array;
  long: Int32Array;
}

export class StationPlan {
  readonly spots: Spot[] = [];
  /** One spot for every exit, not for every step at the top of its stairs. Only once it is ready. */
  exits: readonly number[] = [];
  /** All of it is known. */
  ready = false;
  /** By square: how high the floors there are, and which spot that is. */
  private readonly known = new Map<number, { z: number; n: number }[]>();
  /** How many of the spots had a look round them. */
  private done = 0;

  constructor(readonly walk: StationWalk) {
    for (const s of walk.stations) {
      s.floors.forEach((f, floor) => {
        if (f.kind !== "platform") return;
        const free = walk.onPlatform(s, floor, s.x, s.y);
        const { a, b } = this.squareOf(free.x, free.y);
        for (const [da, db] of ROUND) this.add(a + da, b + db, free.at);
      });
    }
  }

  private get axis(): Station {
    return this.walk.stations[0] as Station;
  }
  private squareOf(x: number, y: number): { a: number; b: number } {
    const { x: sx, y: sy, dx, dy } = this.axis;
    const [ex, ey] = [x - sx, y - sy];
    return {
      a: Math.round((ex * dx + ey * dy) / CELL),
      b: Math.round((ey * dx - ex * dy) / CELL),
    };
  }
  private middleOf(i: number, j: number): [number, number] {
    const { x, y, dx, dy } = this.axis;
    return [x + (i * dx - j * dy) * CELL, y + (i * dy + j * dx) * CELL];
  }
  /** The spot in a square, for who comes from beside it. -1: nobody can stand there. -2: that is the street. */
  private add(i: number, j: number, from: Stand): number {
    // Most of them were found from the other side already, and to look at the floor is what costs time.
    const key = keyOf(i, j);
    const own = this.known.get(key) ?? [];
    for (const found of own) if (Math.abs(found.z - from.z) < STAIR) return found.n;
    const [x, y] = this.middleOf(i, j);
    const at = this.walk.fits(x, y, from);
    let n = this.spots.length;
    if (!at || at.on.kind === "rails") n = -1;
    else if (at.on.kind === "street") n = -2;
    else this.spots.push({ x, y, at, next: [], out: null });
    own.push({ z: n < 0 ? from.z : (at as Stand).z, n });
    this.known.set(key, own);
    return n;
  }
  /** Looks round so many spots more. */
  explore(many: number) {
    if (this.ready) return;
    for (let k = 0; k < many && this.done < this.spots.length; k++) {
      const spot = this.spots[this.done++] as Spot;
      const { a, b } = this.squareOf(spot.x, spot.y);
      for (const [da, db] of WAYS) {
        const to = this.add(a + da, b + db, spot.at);
        if (to >= 0) spot.next.push(to);
        else if (to === -2) {
          const [x, y] = this.middleOf(a + da, b + db);
          spot.out ??= { x, y };
        }
      }
    }
    if (this.done < this.spots.length) return;
    // Sideways onto a stair is too high a step, and what you can only do one way is no way back.
    const { spots } = this;
    const steps = spots.map(({ at: { z }, next }) =>
      next.filter((m) => Math.abs((spots[m] as Spot).at.z - z) <= STEP),
    );
    spots.forEach((spot, n) => {
      spot.next = (steps[n] as number[]).filter((m) => (steps[m] as number[]).includes(n));
    });
    const exits: number[] = [];
    this.spots.forEach(({ x, y, out }, n) => {
      if (!out) return;
      const again = exits.some((k) => {
        const o = this.spots[k] as Spot;
        return Math.hypot(o.x - x, o.y - y) < APART;
      });
      if (!again) exits.push(n);
    });
    this.exits = exits;
    this.ready = true;
  }

  /** From everywhere the shortest way to this spot. `until`: no further than this one. */
  routeTo(goal: number, until = -1): Route {
    const way = new Int32Array(this.spots.length).fill(-1);
    const long = new Int32Array(this.spots.length);
    way[goal] = goal;
    const queue = [goal];
    for (let head = 0; head < queue.length; head++) {
      const n = queue[head] as number;
      if (n === until) break;
      for (const m of (this.spots[n] as Spot).next) {
        if (way[m] !== -1) continue;
        way[m] = n;
        long[m] = (long[n] as number) + 1;
        queue.push(m);
      }
    }
    return { way, long };
  }
  private readonly outs = new Map<number, Route>();
  /** The way to an exit from everywhere. */
  wayOut(exit: number): Route {
    let own = this.outs.get(exit);
    if (!own) {
      own = this.routeTo(exit);
      this.outs.set(exit, own);
    }
    return own;
  }
  /** The spot somebody is on, so high above the sea. -1: none. */
  at(x: number, y: number, z: number): number {
    const { a, b } = this.squareOf(x, y);
    let [best, least] = [-1, Number.POSITIVE_INFINITY];
    for (const [da, db] of ROUND) {
      for (const { z: high, n } of this.known.get(keyOf(a + da, b + db)) ?? []) {
        const up = Math.abs(high - z);
        if (n < 0 || up >= STAIR) continue;
        const own = this.spots[n] as Spot;
        // Beside a stair the floor below it is just as close, but not where they stand.
        const off = Math.hypot(own.x - x, own.y - y) + 3 * up;
        if (off < least) [best, least] = [n, off];
      }
    }
    return best;
  }
  /** The one closest to somewhere, also for who stands between the rails. -1: nothing within so many metres. */
  nearest(x: number, y: number, z: number, far = 6): number {
    const own = this.at(x, y, z);
    if (own >= 0) return own;
    let [best, least] = [-1, far];
    this.spots.forEach((s, n) => {
      const off = Math.hypot(s.x - x, s.y - y) + 2 * Math.abs(s.at.z - z);
      if (off < least) [best, least] = [n, off];
    });
    return best;
  }
}

const plans = new WeakMap<StationWalk, StationPlan>();
/** The one of a station, for everybody who walks there. */
export function planOf(walk: StationWalk): StationPlan {
  let own = plans.get(walk);
  if (!own) {
    own = new StationPlan(walk);
    plans.set(walk, own);
  }
  return own;
}
