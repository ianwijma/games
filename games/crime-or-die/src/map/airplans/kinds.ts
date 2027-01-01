/** What a plan of an airport is made of. Metres, and which way x and y run: see `airplans.ts`. */

export type Spot = readonly [x: number, y: number];
/** The middle, how wide and how deep it is, and how many degrees it is turned from x towards y. */
export type Box = readonly [x: number, y: number, wide: number, deep: number, turn?: number];

/** Everything that can lie on an airport. */
export interface Parts {
  /** The middle lines of taxiways, and of the narrower lanes between parked planes. */
  ways?: readonly (readonly Spot[])[];
  lanes?: readonly (readonly Spot[])[];
  /** Concrete where planes stand. */
  aprons?: readonly (readonly Spot[])[];
  /** The halls of the terminal. Their front is the side of the road. */
  halls?: readonly Box[];
  /** Long buildings with gates, from end to end. */
  piers?: readonly (readonly [Spot, Spot])[];
  /** Where a plane parks: the middle, and where the nose points, in degrees like `turn`. */
  stands?: readonly (readonly [x: number, y: number, nose: number])[];
  /** Rows of small planes: y, and from where to where. */
  rows?: readonly (readonly [y: number, from: number, to: number])[];
  towers?: readonly Box[];
  hangars?: readonly Box[];
  cargo?: readonly Box[];
  fire?: readonly Box[];
  garages?: readonly Box[];
  /** Other buildings, by the name of their design. */
  others?: readonly (readonly [Box, string, high: number])[];
  carParks?: readonly Box[];
  fuel?: readonly Spot[];
  roads?: readonly (readonly Spot[])[];
  /** Between the road and the planes. */
  fences?: readonly (readonly Spot[])[];
}

export interface AirPlan extends Parts {
  name: string;
  /** The length of the main runway as drawn, and how far the plan may be stretched. */
  length: number;
  least: number;
  most: number;
  /** The edge of the ground, starting at the sea and going round by the side of +x. */
  outline: readonly Spot[];
  runways: readonly { from: Spot; to: Spot; wide: number; grass?: boolean }[];
  /** For small planes only: narrow taxiways, no jets. */
  small?: boolean;
  /** Parts that move as one piece when the plan is stretched: `by` metres per length it gains. */
  moving?: readonly (Parts & { by: number })[];
  /** New land in the sea, for a runway there. What lies below this y moves out to it. */
  strip?: { below: number; land: readonly Spot[]; bridges: readonly (readonly Spot[])[] };
}
