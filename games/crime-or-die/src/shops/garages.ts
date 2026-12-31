/**
 * Car park buildings you can drive into. Every floor is flat, with rows of places and lanes between them. At
 * the back lies one strip with all the ramps above each other, all the same way up: you come up at the one
 * end, and the next ramp begins at the other. The roof is open. All of it follows from the size of the
 * building, so nothing has to be stored.
 */
import type { Box } from "../drive/car";
import type { Surface } from "../drive/surface";
import { DESIGNS } from "../map/designs";
import { type Finder, finderOf, type House } from "../map/finder";
import { hash, unit } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import { BUILDING_STRIDE, type City } from "../map/types";

/** A place where a car stands: `a` metres along the front, `b` metres inwards. */
export interface Bay {
  key: string;
  floor: number;
  a: number;
  b: number;
  /** Its nose looks inwards, or to the street. */
  inward: boolean;
  dice: number;
}
export interface GarageWall extends Box {
  h: number;
  /** A low wall on an upper floor: fast enough you go through, and down. */
  low: boolean;
  /** The bar over the way in: only what is too high touches it. */
  bar?: boolean;
}

/** The smallest building that has room for it, in metres wide and deep. */
const [LEAST_WIDE, LEAST_DEEP] = [33, 28];
/** Metres: about one storey, the strip with the ramps, the lanes at both ends, a row, a lane, a place. */
const [STOREY, STRIP, END, ROW, LANE, PLACE] = [3.3, 8.6, 6, 5, 6, 2.7];
export const EDGE = 0.4;
/** How many places have a car. */
const TAKEN = 0.46;
const RAMP = 24;

export class Garage {
  readonly floors: number;
  readonly storey: number;
  /** Where the ramps begin and end along the front, and where their strip begins inwards. */
  readonly a0 = END + EDGE;
  readonly a1: number;
  readonly strip: number;
  /** The way in, along the front. */
  readonly door = [EDGE + 0.2, EDGE + 5.9] as const;
  /** The front of each row, inwards from the street, and which way its cars look. */
  readonly rows: { b: number; inward: boolean }[] = [];
  readonly bays: Bay[] = [];
  readonly key: string;

  constructor(
    readonly house: House,
    readonly zone: ZoneName,
    seed: number,
  ) {
    const { width, depth, height } = house;
    this.key = `garage:${house.island}:${house.index}`;
    this.floors = Math.max(1, Math.round((height - 1) / STOREY));
    this.storey = Math.max(3.1, (height - 1) / this.floors);
    this.a1 = this.a0 + Math.min(RAMP, width - 2 * (END + EDGE));
    this.strip = depth - EDGE - STRIP;
    const block = 2 * ROW + LANE;
    for (let b = EDGE; b + block <= this.strip; b += block) {
      this.rows.push({ b, inward: false }, { b: b + ROW + LANE, inward: true });
    }
    const places = Math.floor((width - 2 * (END + EDGE)) / PLACE);
    const from = (width - places * PLACE) / 2;
    for (let floor = 0; floor <= this.floors; floor++) {
      this.rows.forEach(({ b, inward }, r) => {
        for (let k = 0; k < places; k++) {
          const own = hash(seed, floor * 100 + r, k, 951);
          if (unit(own) > TAKEN) continue;
          const key = `${this.key}:${floor}:${r}:${k}`;
          const dice = unit(hash(own, 1, 2, 952));
          this.bays.push({ key, floor, a: from + (k + 0.5) * PLACE, b: b + ROW / 2, inward, dice });
        }
      });
    }
  }

  /** From its front left corner to the map, and back. */
  toMap(a: number, b: number): [number, number] {
    const { x, y, ux, uy, width, depth } = this.house;
    const [u, v] = [a - width / 2, b - depth / 2];
    return [x + u * ux - v * uy, y + u * uy + v * ux];
  }
  toPlan(x: number, y: number): [number, number] {
    const { house: h } = this;
    const [ex, ey] = [x - h.x, y - h.y];
    return [ex * h.ux + ey * h.uy + h.width / 2, ey * h.ux - ex * h.uy + h.depth / 2];
  }
  holds(x: number, y: number): boolean {
    const [a, b] = this.toPlan(x, y);
    return a > 0 && a < this.house.width && b > 0 && b < this.house.depth;
  }
  /** On which floor somebody is at a height. Halfway up a ramp the next one takes over. */
  floorAt(h: number): number {
    return Math.max(0, Math.min(this.floors, Math.round(h / this.storey)));
  }

  /** Everything you could stand on at a spot, but for the street. */
  surfaces(x: number, y: number): Surface[] {
    const [a, b] = this.toPlan(x, y);
    const { width, depth, ux, uy } = this.house;
    if (a <= 0 || a >= width || b <= 0 || b >= depth) return [];
    const { storey, floors, a0, a1 } = this;
    const count = Array.from({ length: floors }, (_, k) => k);
    if (b < this.strip || a <= a0 || a >= a1) {
      return count.map((k) => ({ z: (k + 1) * storey, gx: 0, gy: 0 }));
    }
    const rise = storey / (a1 - a0);
    return count.map((k) => ({
      z: k * storey + (a - a0) * rise,
      gx: rise * ux,
      gy: rise * uy,
    }));
  }

  /** The walls of every floor. */
  walls(): GarageWall[] {
    const { width, depth, ux, uy } = this.house;
    const { a0, a1, strip, storey, floors, door } = this;
    const out: GarageWall[] = [];
    const add = (p: [number, number], q: [number, number], h: number, low = false, bar = false) => {
      const [[ax, ay], [bx, by]] = [this.toMap(...p), this.toMap(...q)];
      const along = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]);
      const dir = along ? Math.atan2(uy, ux) : Math.atan2(ux, -uy);
      const long = Math.hypot(bx - ax, by - ay) + EDGE;
      const still = { vx: 0, vy: 0, spin: 0, mass: 0 };
      const at = { x: (ax + bx) / 2, y: (ay + by) / 2 };
      out.push({ ...at, dir, long, wide: EDGE, ...still, h, low, ...(bar ? { bar } : {}) });
    };
    const e = EDGE / 2;
    const [w, d] = [width - e, depth - e];
    for (let k = 0; k <= floors; k++) {
      const h = k * storey;
      const low = k > 0;
      if (k > 0) add([e, e], [w, e], h, low);
      else {
        add([door[1] + e, e], [w, e], h);
        add([door[0], e], [door[1], e], h, false, true);
      }
      add([e, e], [e, d], h, low);
      add([w, e], [w, d], h, low);
      // Beside a ramp it goes on between two floors.
      for (const half of k < floors ? [0, storey / 2] : [0]) {
        add([e, d], [w, d], h + half, low || half > 0);
        add([a0, strip], [a1, strip], h + half);
      }
    }
    // Below the first ramp nobody drives, and above the last one there is a hole in the roof.
    add([a1, strip], [a1, d], 0);
    add([a0, strip], [a0, d], floors * storey);
    return out;
  }
}

/** Every car park building of a city that has room for it, by its house. */
export class Garages {
  readonly all: Garage[] = [];
  private readonly byHouse = new Map<string, Garage>();
  constructor(city: City, finder: Finder) {
    for (const house of finder.everyHouse()) {
      const island = city.islands[house.island];
      if (!island || house.index * BUILDING_STRIDE >= island.buildings.length) continue;
      const design = DESIGNS[island.buildingKind[house.index] as number];
      if (design?.name !== "parking-garage") continue;
      if (house.width < LEAST_WIDE || house.depth < LEAST_DEEP) continue;
      const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
      const own = new Garage(house, zone, hash(city.thingSeed, house.island, house.index, 950));
      this.all.push(own);
      this.byHouse.set(`${house.island}:${house.index}`, own);
    }
  }
  of(house: House): Garage | null {
    return this.byKey(house.island, house.index);
  }
  byKey(island: number, index: number): Garage | null {
    return this.byHouse.get(`${island}:${index}`) ?? null;
  }
  at(x: number, y: number): Garage | null {
    return this.all.find((g) => g.holds(x, y)) ?? null;
  }
}

const known = new WeakMap<City, Garages>();
/** The same for who plays and for who draws. */
export function garagesOf(city: City, finder?: Finder): Garages {
  let own = known.get(city);
  if (!own) {
    own = new Garages(city, finder ?? finderOf(city));
    known.set(city, own);
  }
  return own;
}
