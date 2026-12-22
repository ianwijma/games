/** What the map maker makes. Metres; x runs east and y runs south; (0, 0) is the main island. */
import type { PolySet } from "./poly";

/** Road classes, also the tags on the edges of blocks. */
export const ROAD = { none: 0, highway: 1, boulevard: 2, avenue: 3, street: 4 } as const;

/** What the shore looks like at a point of the coast. */
export const SHORE = { grass: 0, sand: 1, quay: 2 } as const;

/** Numbers per building in `Island.buildings`: see `BUILDING`. */
export const BUILDING_STRIDE = 8;
/**
 * x, y: the centre. ux, uy: the direction of the front, so the front faces (uy, -ux).
 * width: along the front. depth, height: metres. dice: 0 to 1, for small differences.
 */
export const BUILDING = {
  x: 0,
  y: 1,
  ux: 2,
  uy: 3,
  width: 4,
  depth: 5,
  height: 6,
  dice: 7,
} as const;

export interface Label {
  text: string;
  x: number;
  y: number;
  /** An island's own name is drawn bigger than a zone name. */
  big: boolean;
}

/** The outline of an island, known before anything on it. */
export interface Coast {
  index: number;
  name: string;
  x: number;
  y: number;
  /** Points of the water line, as x, y pairs. */
  shore: Float32Array;
  /** Per point of `shore`: a `SHORE` value. */
  shoreKind: Uint8Array;
  /** Points of the outer edge of the city, as x, y pairs; the same count and order as `shore`. */
  city: Float32Array;
}

/** Streets are not stored as shapes: whatever is city and not a block is road. */
export interface Ground {
  index: number;
  /** One polygon per block, up to the kerb. Kind = zone. Tag = the road along that edge. */
  blocks: PolySet;
  labels: Label[];
}

export interface Built {
  index: number;
  /** Kind = zone; a pocket park is a lot of the zone "parks". */
  lots: PolySet;
  /** Per lot: which building stands on it, or -1. */
  lotBuilding: Int32Array;
  buildings: Float32Array;
  /** Per building: its zone, which decides what it looks like. */
  buildingKind: Uint8Array;
}

export type Island = Coast & Ground & Built;

export interface Bridge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  road: number;
}

/** Road widths in metres by road class. */
export type Widths = number[];

export interface City {
  islands: Island[];
  bridges: Bridge[];
  widths: Widths;
  pavement: number;
  /** For street things: the seed of that step and how many of each kind. */
  thingSeed: number;
  thingCounts: number[];
  /** Same code on two devices = exactly the same map. */
  code: string;
}

/** What the generator hands out while it works, in this order. */
export type Step =
  | { type: "coast"; coasts: Coast[]; bridges: Bridge[]; widths: Widths; pavement: number }
  | { type: "ground"; ground: Ground }
  | { type: "built"; built: Built }
  | { type: "done"; city: City };
