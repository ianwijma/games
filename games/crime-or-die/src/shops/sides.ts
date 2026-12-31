/**
 * The other sides of a building. On a corner the shops go on round it, and a wall along an alley now and
 * then has a back door. They get what the shops at the front leave free.
 */
import type { Part } from "../map/designparts";
import { DESIGNS } from "../map/designs";
import { type Finder, finderOf, type House } from "../map/finder";
import { holds, type Poly, polyAt } from "../map/poly";
import { BUILDING, BUILDING_STRIDE, type City, PATH } from "../map/types";

/** One wall seen from outside, in the measures of the house: from its middle, `u` along the front. */
export interface Face {
  /** Its left end, the way along it, and the way in. */
  at: readonly [number, number];
  along: readonly [number, number];
  into: readonly [number, number];
  long: number;
  deep: number;
}
export type Side = "front" | "left" | "right" | "back";
/** A piece of floor that belongs to a shop. */
export interface Taken {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export function faceOf(side: Side, p: Part, h: House): Face {
  const [u0, u1] = [(p.x0 - 0.5) * h.width, (p.x1 - 0.5) * h.width];
  const [v0, v1] = [(p.y0 - 0.5) * h.depth, (p.y1 - 0.5) * h.depth];
  const [wide, deep] = [u1 - u0, v1 - v0];
  if (side === "left")
    return { at: [u0, v1], along: [0, -1], into: [1, 0], long: deep, deep: wide };
  if (side === "right")
    return { at: [u1, v0], along: [0, 1], into: [-1, 0], long: deep, deep: wide };
  if (side === "back") return { at: [u1, v1], along: [-1, 0], into: [0, -1], long: wide, deep };
  return { at: [u0, v0], along: [1, 0], into: [0, 1], long: wide, deep };
}

/** From a face to the house: `a` metres along it, `b` metres in. */
export const onFace = (f: Face, a: number, b: number): [number, number] => [
  f.at[0] + a * f.along[0] + b * f.into[0],
  f.at[1] + a * f.along[1] + b * f.into[1],
];
export const onHouse = (h: House, u: number, v: number): [number, number] => [
  h.x + u * h.ux - v * h.uy,
  h.y + u * h.uy + v * h.ux,
];

export function takenBy(f: Face, a: number, wide: number, deep: number): Taken {
  const [[ua, va], [ub, vb]] = [onFace(f, a, 0), onFace(f, a + wide, deep)];
  return {
    u0: Math.min(ua, ub),
    u1: Math.max(ua, ub),
    v0: Math.min(va, vb),
    v1: Math.max(va, vb),
  };
}

/** How deep a shop between two spots along a face can be before it meets another one. */
export function roomBehind(f: Face, a0: number, a1: number, taken: readonly Taken[]): number {
  let deep = f.deep;
  const strip = takenBy(f, a0, a1 - a0, f.deep);
  for (const t of taken) {
    if (t.u1 <= strip.u0 + 0.01 || t.u0 >= strip.u1 - 0.01) continue;
    if (t.v1 <= strip.v0 + 0.01 || t.v0 >= strip.v1 - 0.01) continue;
    // How far in each of its two ends lies. The closest counts.
    const to = (u: number, v: number) => (u - f.at[0]) * f.into[0] + (v - f.at[1]) * f.into[1];
    deep = Math.min(deep, Math.max(0, Math.min(to(t.u0, t.v0), to(t.u1, t.v1))));
  }
  return deep;
}

/** Which sides are on a street too: 1 the left one, 2 the right one. */
export const cornerOf = (city: City, h: House): number =>
  city.islands[h.island]?.buildings[h.index * BUILDING_STRIDE + BUILDING.corner] ?? 0;

const CELL = 60;
/** What lies round the houses, looked up once per city. */
class Around {
  readonly finder: Finder;
  private readonly alleys = new Map<string, Poly[]>();
  constructor(readonly city: City) {
    this.finder = finderOf(city);
    for (const { paths } of city.islands) {
      for (let i = 0; i < paths.kind.length; i++) {
        if (paths.kind[i] !== PATH.alley) continue;
        const shape = polyAt(paths, i);
        const [x0, x1] = [Math.min(...shape.x), Math.max(...shape.x)];
        const [y0, y1] = [Math.min(...shape.y), Math.max(...shape.y)];
        for (let p = Math.floor(x0 / CELL); p <= Math.floor(x1 / CELL); p++) {
          for (let q = Math.floor(y0 / CELL); q <= Math.floor(y1 / CELL); q++) {
            const list = this.alleys.get(`${p},${q}`);
            if (list) list.push(shape);
            else this.alleys.set(`${p},${q}`, [shape]);
          }
        }
      }
    }
  }

  inAlley(x: number, y: number): boolean {
    const list = this.alleys.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    return list?.some((s) => holds(s, x, y)) ?? false;
  }

  /** Whether its front looks at a street, not at the back of another lot. */
  onStreet(h: House): boolean {
    for (const d of [8, 18, 28, 40, 52]) {
      if (!this.finder.blockAt(...onHouse(h, 0, -h.depth / 2 - d))) return true;
    }
    return false;
  }

  /** Whether a building stands there. */
  built(x: number, y: number): boolean {
    return this.top(x, y) > 0;
  }
  /** How many metres high it is there: a part of it can be lower than the rest. 0: nothing stands there. */
  top(x: number, y: number): number {
    let most = 0;
    for (const h of this.finder.housesIn(x, y, x, y)) {
      const [dx, dy] = [x - h.x, y - h.y];
      const u = (dx * h.ux + dy * h.uy) / h.width + 0.5;
      const v = (dy * h.ux - dx * h.uy) / h.depth + 0.5;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const design = DESIGNS[this.city.islands[h.island]?.buildingKind[h.index] ?? -1];
      const inPart = (p: Part) => u > p.x0 && u < p.x1 && v > p.y0 && v < p.y1;
      for (const p of design?.parts ?? []) {
        if (p.z0 >= 0.01 || p.low || !inPart(p)) continue;
        most = Math.max(most, 1, Math.min(p.cap ?? h.height, p.z1 * h.height) + (p.up ?? 0));
      }
    }
    return most;
  }
}

const known = new WeakMap<City, Around>();
export function around(city: City): Around {
  let own = known.get(city);
  if (!own) {
    own = new Around(city);
    known.set(city, own);
  }
  return own;
}
