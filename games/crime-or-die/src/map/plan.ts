/** The plan of one island, that every step adds to, and how far its water and its city reach. */
import { RAYS, type Shoreline, type Sides } from "./coast";
import type { FarPart } from "./farparts";
import { TAU } from "./num";
import type { Hill, RoadPlan, Route, Site, Town } from "./onplan";
import { numberOf, type Settings } from "./settings";
import type { TownGate } from "./towngate";

/** A road from the centre to the coast at this angle, because a bridge lands there. */
export interface Anchor {
  angle: number;
  road: number;
}

/** `Sides`: where the port, the beach, the rich side, the poor side and the hills lie. */
export interface Plan extends Sides {
  index: number;
  name: string;
  x: number;
  y: number;
  coast: Shoreline;
  /** An islet is one zone all over, such as a rich side full of villas. -1 for a normal island. */
  theme: number;
  /** Average distance from the centre to the water. */
  mean: number;
  anchors: Anchor[];
  roads: RoadPlan;
  /** The river, the storm channel and the cutting of the railway. */
  routes: Route[];
  airport: Site | null;
  hill: Hill | null;
  /** A second city and towns, far from downtown. */
  towns: Town[];
  /** An island without a bridge: what is on it, and on which side the ferry lies, as an angle. See `farislands.ts`. */
  far?: { parts: FarPart[]; dock: number };
  /** Only of a town in the middle of a land: where that comes in. See `fieldedge.ts`. */
  gates?: TownGate[];
}

export function rayAt(rays: ArrayLike<number>, angle: number): number {
  const t = (angle / TAU - Math.floor(angle / TAU)) * RAYS;
  const i = Math.floor(t);
  const a = rays[i % RAYS] as number;
  const b = rays[(i + 1) % RAYS] as number;
  return a + (b - a) * (t - i);
}

/** Distance from the centre to the water. */
export const radiusAt = (plan: Plan, angle: number): number => rayAt(plan.coast.water, angle);
/** Distance from the centre to the outer edge of the city, where the coast road runs. */
export const cityRadiusAt = (plan: Plan, angle: number): number => rayAt(plan.coast.road, angle);

/** Bends the whole map a little, the same way everywhere, so long straight lines become curves. */
export type Warp = (x: number, y: number) => [number, number];
/** The most metres that it moves a spot along x, and along y too. With more the map would fold over itself. */
export const bendOf = (settings: Settings): number =>
  Math.min(numberOf(settings, "road-bend"), numberOf(settings, "road-bend-length") * 0.3);

/** Distance from the centre to the coast road. */
export function edgeOf(plan: Plan): (angle: number) => number {
  if (plan.theme < 0) return (angle) => cityRadiusAt(plan, angle);
  // The blocks take a point every 30 m or so. On an islet a dent can lie between two of them.
  const near = [-12, -6, 0, 6, 12].map((m) => m / plan.mean);
  return (angle) => near.reduce((a, b) => Math.min(a, cityRadiusAt(plan, angle + b)), Infinity);
}
