/**
 * Where a land comes into a town that lies in the middle of it. The land decides the gates, and the town is built to fit: see `fieldedge.ts`.
 * The `Gate` in `types.ts` is another thing: that is where a plane stands.
 *
 * Every gate has a kind, and the edge of the town runs through all of them, whatever their kind. **The town only builds roads now:** `atField`
 * takes no other gate yet. A land already says where its river and its railway want to come through.
 */

interface AnyGate {
  /** In metres, counted from the middle of the town. */
  x: number;
  y: number;
}
/** A main road of the land, that goes on as a main road of the town. */
export interface RoadGate extends AnyGate {
  kind: "road";
  /** A road class: `ROAD`. That of the main road in the town can be another one, as at a bridge: it follows from the road plan. */
  road: number;
}
/** Where a river of the land comes in or goes out. A town has none of these, or two: first where the water comes in, and then where it goes. */
export interface RiverGate extends AnyGate {
  kind: "river";
  /** Metres from bank to bank. */
  wide: number;
  /** Metres from the ground down to the water, as in `Water`. 0 in a land: there the water lies level with its banks. */
  deep: number;
}
/** Where a railway of the land comes in. A town where it ends has one, and a town on its way has two. */
export interface RailGate extends AnyGate {
  kind: "railway";
  /** Metres that the rails lie below the ground. 0 in a land: there they lie on it. */
  deep: number;
}
export type TownGate = RoadGate | RiverGate | RailGate;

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
