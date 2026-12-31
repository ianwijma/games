/** What the design of a building is made of. The designs are in `designs.ts`. */
import type { ZoneName } from "./settings";

/** One box. Places are parts of the building's own width and depth, seen from the street. */
export interface Part {
  /** Left, right, front, back: 0 to 1 over the footprint. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** From and to, as a part of the height. */
  z0: number;
  z1: number;
  /** Starts this many metres up: a canopy, or a sign on a wall. */
  low?: number;
  /** Extra metres on top of `z1`. */
  up?: number;
  /** At most this many metres high. */
  cap?: number;
  /** Metres the ridge of a pitched roof stands above the walls. It runs along the street. */
  ridge?: number;
  /** The ridge runs away from the street instead. */
  turned?: boolean;
  /** 0 the design's own wall, 1 plain concrete, 2 dark metal, 4 glass. */
  skin?: number;
  /** Shop windows along the street on the ground floor. */
  shop?: boolean;
  /** Only when the building is at least this many metres high. */
  from?: number;
}

export interface Design {
  name: string;
  /** How often it stands in a zone, compared with the other designs there. */
  zones: Partial<Record<ZoneName, number>>;
  /** Needs a footprint of at least this width and depth. */
  room?: [number, number];
  /** Looks silly on a footprint wider than this. */
  widest?: number;
  /** Never higher than this many floors. */
  most?: number;
  /** Compared with the height the zone gives it. */
  tall?: number;
  /** The flat piece of roof where a terrace fits: on top of part number `part`. */
  deck?: Pick<Part, "x0" | "x1" | "y0" | "y1"> & { part: number };
  /** The front of the footprint is a car park for the shops behind it. 0 to 1 of the depth. */
  park?: number;
  parts: Part[];
}
