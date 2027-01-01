/** What lies on the plan of an island: its airport, main roads, rivers, hills and towns. `plan.ts` holds them together. */
import type { AirPlan } from "./airplans/kinds";
import type { Point } from "./extras";
import type { Poly } from "./poly";
import type { Water } from "./types";

/**
 * An airport on the map. `u` runs along the coast, `v` inland from the coast road. The map is not
 * bent here, only moved, or the runways would not be straight.
 */
export interface Site {
  plan: AirPlan;
  /** How much longer than drawn the plan is, and 1 or -1 when it is the other way round. */
  stretch: number;
  mirror: number;
  /** The x of the plan that lies at u = 0, and the v of its y = 0. */
  middle: number;
  front: number;
  /** How many metres further out a runway in the sea lies than drawn. */
  out: number;
  /** The spot with u = 0 and v = 0, before and after the map is bent. */
  x: number;
  y: number;
  wx: number;
  wy: number;
  /** The direction of u. The direction of v is a quarter turn further. */
  ux: number;
  uy: number;
  /** Half the length along the coast. */
  half: number;
  /** How far inland it goes, and how far out to sea. */
  deep: number;
  low: number;
  /** The edge on the land side in u and v, from low u to high u. Both ends run on out to sea. */
  edge: Point[];
}

/** The main roads of an island, before the map is bent. */
export interface RoadPlan {
  kind: string;
  /** The shapes between the main roads. They fill the whole city, up to the coast road. */
  shapes: Poly[];
  /** The whole city as one shape. */
  whole: Poly;
  /** How far the loop round downtown lies from the centre. 0 without one. */
  loop: number;
}

/** A river or channel on the plan, before the map is bent. */
export interface Route {
  kind: Water["kind"];
  /** From the far side of the island to a bit out at sea, a point every 40 m or so. */
  x: number[];
  y: number[];
  /** The water starts at this point. Before it the line is an avenue that leads to the source. */
  wet: number;
  /** The first point past the coast road. */
  coast: number;
  /** Half the width of the water at every point. */
  half: number[];
  /** From the middle of the water to the road on both banks, and to the middle of that road. */
  banks: [number, number];
  reach: [number, number];
  /** The class of that road. */
  road: number;
  deep: number;
}

/** The hills of one island, on the map before it is bent. */
export interface Hill {
  level: string;
  x: number;
  y: number;
  /** How far they reach along the coast and inland, and how high the top is. */
  along: number;
  deep: number;
  high: number;
  /** The direction from the centre of the island. */
  angle: number;
  /** The highest spot on the finished map, filled in with the grid. */
  peak: [x: number, y: number, high: number];
}

export interface Town {
  name: string;
  /** A city has a small downtown, a rich and a poor side and works of its own. A town has an old core. */
  city: boolean;
  /** Its middle on the map before it is bent, and how far its houses reach. */
  x: number;
  y: number;
  r: number;
  /** Where its rich side lies. The poor side is across. */
  rich: number;
}
