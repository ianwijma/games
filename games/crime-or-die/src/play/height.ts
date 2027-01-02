/**
 * How high somebody or something is. The street is 0, a storm drain lies below it, a ramp goes up. Over a
 * bridge there are two floors, and which one is yours follows from where you are now. Nothing here has a
 * screen.
 */
import { STEP } from "../drive/car";
import type { Surface } from "../drive/surface";
import type { Garages } from "../shops/garages";
import type { Decks } from "../traffic/decks";
import type { Hollows } from "../traffic/hollows";
import type { Overpasses } from "../traffic/overpasses";

/** Metres higher or lower than this, two things do not touch. */
export const APART = 1.5;
/** A step up you still take, in metres, and a slope that is a wall. */
const [STEP_UP, WALL] = [0.7, 1.6];
const GRAVITY = 9.8;
const STREET: Surface = { z: 0, gx: 0, gy: 0 };

/** A ramp that goes up along its own way: from `a0` metres at `z0` to `a1` metres at `z1`. */
export interface Ramp {
  x: number;
  y: number;
  dx: number;
  dy: number;
  a0: number;
  a1: number;
  z0: number;
  z1: number;
  half: number;
}
/** The back of a ramp truck, as `draw/vehicles/trucks.ts` draws it, and a smooth heap of earth. */
export const TRUCK_RAMP = { a0: -8.25, a1: 5.25, z0: 0.3, z1: 3.2, half: 1.6 } as const;
export const EARTH_RAMP = { a0: -6, a1: 3.4, z0: 0.1, z1: 2.45, half: 3 } as const;

/** Something that can stand, fall and land. */
export interface Falls {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Metres above the street, and metres per second up. */
  h: number;
  vh: number;
}

/** Where something is, and how high above the street. */
export type Spot = Pick<Falls, "x" | "y" | "h">;

/** Metres above somebody from where it is a roof, and not what they stand on. */
const HANGS = 1.6;

export class Floors {
  ramps: Ramp[] = [];
  constructor(
    private readonly hollows: Hollows,
    private readonly decks: Decks,
    private readonly garages: Garages | null = null,
    private readonly highways: Overpasses | null = null,
  ) {}

  /** Something hangs over whoever is at this height here: a bridge, a highway on legs, or the next floor of a car park. */
  covered(x: number, y: number, h: number): boolean {
    if (h < -HANGS && this.decks.over(x, y)) return true;
    const over = [
      ...(this.garages?.at(x, y)?.surfaces(x, y) ?? []),
      ...(this.highways?.surfaces(x, y) ?? []),
    ];
    return over.some((s) => s.z > h + HANGS);
  }
  /**
   * Whether a deck keeps two spots apart: that of a bridge or a highway, or a floor of a car park. Then a bang at one of them does nothing at
   * the other (decision 600). Not when the other is only further down the same deck, such as on its ramp.
   */
  keepsApart(a: Spot, b: Spot): boolean {
    const [low, high] = a.h < b.h ? [a, b] : [b, a];
    if (high.h - low.h <= APART) return false;
    const isShut = [a, b].some(({ x, y }) =>
      this.decksAt(x, y).some((z) => z > low.h + HANGS && z < high.h + STEP_UP),
    );
    return isShut && !this.leads(high, low);
  }
  /** How high every deck lies over the ground there. */
  private decksAt(x: number, y: number): number[] {
    const all = [
      ...(this.decks.over(x, y) ? [STREET] : []),
      ...(this.garages?.at(x, y)?.surfaces(x, y) ?? []),
      ...(this.highways?.surfaces(x, y) ?? []),
    ];
    return all.map(({ z }) => z);
  }
  /** Whether somebody gets straight from one to the other over the floor, without a fall. */
  private leads(from: Spot, to: Spot): boolean {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const steps = Math.ceil(Math.hypot(dx, dy));
    // From the floor below them: a rocket goes off a bit over it.
    let z = this.at(from.x, from.y, from.h)?.z ?? from.h;
    for (let k = 0; k <= steps; k++) {
      const part = steps === 0 ? 0 : k / steps;
      const floor = this.at(from.x + dx * part, from.y + dy * part, z);
      if (!floor || z - floor.z > APART) return false;
      z = floor.z;
    }
    return z - to.h <= APART;
  }

  /** What carries you there when you are at height `h`. Null: a wall you cannot get up. */
  at(x: number, y: number, h: number): Surface | null {
    const low = this.hollows.at(x, y);
    const all = low ? [low] : [STREET];
    if (low && this.decks.over(x, y)) all.push(STREET);
    for (const r of this.ramps) {
      const [ex, ey] = [x - r.x, y - r.y];
      const [a, b] = [ex * r.dx + ey * r.dy, ey * r.dx - ex * r.dy];
      if (a < r.a0 || a > r.a1 || Math.abs(b) > r.half) continue;
      const rise = (r.z1 - r.z0) / (r.a1 - r.a0);
      all.push({ z: r.z0 + (a - r.a0) * rise, gx: rise * r.dx, gy: rise * r.dy });
    }
    const garage = this.garages?.at(x, y);
    if (garage) all.push(...garage.surfaces(x, y));
    if (this.highways) all.push(...this.highways.surfaces(x, y));
    let best: Surface | null = null;
    for (const s of all) if (s.z <= h + STEP_UP && (!best || s.z > best.z)) best = s;
    return best;
  }

  /**
   * One step of standing or falling, after it moved on from `(fx, fy)`. Gives back how hard it landed, or
   * ran into a wall, in metres per second.
   */
  settle(o: Falls, fx: number, fy: number): number {
    const f = this.at(o.x, o.y, o.h);
    const up = f ? o.vx * f.gx + o.vy * f.gy : 0;
    const steep = f ? Math.hypot(f.gx, f.gy) > WALL && up > 0 && o.h - f.z < 0.3 : false;
    if (!f || steep) {
      const v = Math.hypot(o.vx, o.vy);
      [o.x, o.y] = [fx, fy];
      [o.vx, o.vy] = [-o.vx * 0.2, -o.vy * 0.2];
      return v;
    }
    const before = o.vh;
    const falls = o.vh - GRAVITY * STEP;
    const next = o.h + falls * STEP;
    if (next > f.z + 1e-3) {
      [o.h, o.vh] = [next, falls];
      return 0;
    }
    // Uphill it gets slower, downhill faster. What stands still stays where it is.
    if (Math.hypot(o.vx, o.vy) > 0.5) {
      o.vx -= GRAVITY * f.gx * STEP;
      o.vy -= GRAVITY * f.gy * STEP;
    }
    [o.h, o.vh] = [f.z, up];
    return Math.max(0, up - before);
  }

  /** It has nothing below it right now. */
  flies(o: Falls): boolean {
    const f = this.at(o.x, o.y, o.h);
    return f !== null && o.h - f.z > 0.25;
  }
}
