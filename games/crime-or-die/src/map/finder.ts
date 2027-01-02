/** Finds the block, the zone and the buildings at a spot of a finished city, without looking at them all. */
import { holds, type Poly, polyAt } from "./poly";
import { ZONES, type ZoneName } from "./settings";
import { BUILDING, BUILDING_STRIDE, type City, type Island } from "./types";

const CELL = 90;
const keyOf = (i: number, j: number) => i * 1_000_003 + j;

export interface BlockAt {
  island: number;
  block: number;
  zone: ZoneName;
  shape: Poly;
}
/** A building as a rectangle. `ux, uy` runs along its front, which faces (uy, -ux). */
export interface House {
  island: number;
  index: number;
  x: number;
  y: number;
  ux: number;
  uy: number;
  width: number;
  depth: number;
  height: number;
}

export class Finder {
  private readonly blocks = new Map<number, BlockAt[]>();
  private readonly houses = new Map<number, House[]>();
  constructor(readonly city: City) {
    city.islands.forEach((island, n) => {
      this.addBlocks(island, n);
      this.addHouses(island, n);
    });
  }

  private put<T>(
    map: Map<number, T[]>,
    [x0, y0, x1, y1]: [number, number, number, number],
    thing: T,
  ) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const list = map.get(keyOf(i, j));
        if (list) list.push(thing);
        else map.set(keyOf(i, j), [thing]);
      }
    }
  }

  private addBlocks({ blocks }: Island, island: number) {
    for (let block = 0; block < blocks.kind.length; block++) {
      const shape = polyAt(blocks, block);
      const zone = ZONES[blocks.kind[block] as number] as ZoneName;
      const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
      shape.x.forEach((x, i) => {
        const y = shape.y[i] as number;
        [box[0], box[1]] = [Math.min(box[0], x), Math.min(box[1], y)];
        [box[2], box[3]] = [Math.max(box[2], x), Math.max(box[3], y)];
      });
      this.put(this.blocks, box, { island, block, zone, shape });
    }
  }

  private addHouses({ buildings }: Island, island: number) {
    for (let index = 0; index * BUILDING_STRIDE < buildings.length; index++) {
      const at = (k: number) => buildings[index * BUILDING_STRIDE + k] as number;
      const [x, y, width, depth] = [
        at(BUILDING.x),
        at(BUILDING.y),
        at(BUILDING.width),
        at(BUILDING.depth),
      ];
      const [ux, uy] = [at(BUILDING.ux), at(BUILDING.uy)];
      const [rx, ry] = [
        (Math.abs(ux) * width + Math.abs(uy) * depth) / 2,
        (Math.abs(uy) * width + Math.abs(ux) * depth) / 2,
      ];
      const height = at(BUILDING.height);
      const house = { island, index, x, y, ux, uy, width, depth, height };
      this.put(this.houses, [x - rx, y - ry, x + rx, y + ry], house);
    }
  }

  blockAt(x: number, y: number): BlockAt | null {
    const list = this.blocks.get(keyOf(Math.floor(x / CELL), Math.floor(y / CELL)));
    return list?.find((b) => holds(b.shape, x, y)) ?? null;
  }

  /** The blocks that lie at least partly in a rectangle, by the squares they touch. */
  blocksIn(x0: number, y0: number, x1: number, y1: number): Set<BlockAt> {
    return this.all(this.blocks, x0, y0, x1, y1);
  }
  housesIn(x0: number, y0: number, x1: number, y1: number): Set<House> {
    return this.all(this.houses, x0, y0, x1, y1);
  }
  everyHouse(): Set<House> {
    return new Set([...this.houses.values()].flat());
  }
  private all<T>(map: Map<number, T[]>, x0: number, y0: number, x1: number, y1: number): Set<T> {
    const out = new Set<T>();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        for (const t of map.get(keyOf(i, j)) ?? []) out.add(t);
      }
    }
    return out;
  }

  /** The zone at a spot. On a road that is the zone of the closest block. */
  zoneAt(x: number, y: number): ZoneName | null {
    return this.closest(x, y)?.zone ?? null;
  }
  /**
   * The part of an island with its own name at a spot, or on a road the one beside it. `far`: also from a pier or a beach. `inland`: it lies
   * in a town in the middle of a land, for `zoneLabel`.
   */
  areaAt(
    x: number,
    y: number,
    far = false,
  ): { name: string; zone: ZoneName; island: string; inland?: true } | null {
    const at = this.closest(x, y) ?? (far ? this.closest(x, y, WIDER) : null);
    const island = this.city.islands[at?.island ?? -1];
    const district = island?.districts[island.blockDistrict[at?.block ?? -1] ?? -1];
    if (!at || !island || !district) return null;
    const area = { name: district.name, zone: at.zone, island: island.name };
    return island.gates ? { ...area, inland: true } : area;
  }
  /** The block at a spot, or on a road one beside it. */
  private closest(x: number, y: number, rings = BESIDE): BlockAt | null {
    const here = this.blockAt(x, y);
    if (here) return here;
    for (const r of rings) {
      for (let k = 0; k < 8; k++) {
        // Eight ways round, without a sine: this is close enough.
        const [dx, dy] = AROUND[k] as readonly [number, number];
        const near = this.blockAt(x + dx * r, y + dy * r);
        if (near) return near;
      }
    }
    return null;
  }
}

const known = new WeakMap<City, Finder>();
/** One for everybody who looks something up in this city: it takes time and memory to make. */
export function finderOf(city: City): Finder {
  let own = known.get(city);
  if (!own) {
    own = new Finder(city);
    known.set(city, own);
  }
  return own;
}

/** Metres from a spot at which it looks for a block: beside a road, and from a pier or a beach. */
const BESIDE: readonly number[] = [9, 17, 26];
const WIDER: readonly number[] = [45, 75, 120, 190, 280];
const AROUND = [
  [1, 0],
  [0.71, 0.71],
  [0, 1],
  [-0.71, 0.71],
  [-1, 0],
  [-0.71, -0.71],
  [0, -1],
  [0.71, -0.71],
] as const;
