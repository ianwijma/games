/**
 * Where a land comes into a town that lies in the middle of it. The land decides the gates, and the town is built to fit: see `fieldedge.ts`.
 * The `Gate` in `types.ts` is another thing: that is where a plane stands.
 *
 * Every gate has a kind. Only roads exist now. A river and a railway come later, each as a kind of its own, and the edge of the town already
 * runs through every gate, whatever its kind.
 */

/** A main road of the land, that goes on as a main road of the town. */
export interface RoadGate {
  kind: "road";
  /** In metres, counted from the middle of the town. */
  x: number;
  y: number;
  /** A road class: `ROAD`. That of the main road in the town can be another one, as at a bridge: it follows from the road plan. */
  road: number;
}
export type TownGate = RoadGate;

/** What a land has to keep to, or a gate may lose its main road. The map maker does not check it: who plans the gates does. */
export const GATE_RULES = {
  /** At least so many degrees from one gate to the next, seen from the middle of the town. */
  apart: 45,
  /** How far from the middle a gate lies, as a part of how wide the town is. */
  near: 0.35,
  far: 0.55,
} as const;

/**
 * The kind of shore of such a town: the land goes on there, and no water lies. Not in `SHORE`, so who goes over all shores does not come by
 * it, and a level file refuses such a town. A new kind in `SHORE` has to skip this number.
 */
export const FIELD_EDGE = 7;
