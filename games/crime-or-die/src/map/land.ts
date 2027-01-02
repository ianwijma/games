/**
 * What a land is, for who makes one, who draws it and who walks on it. **The city is land number one, and it is not in here:** it is made
 * in one go by `generate.ts`, counts from `HOME`, and stays as it is. Every other land answers the same three questions, of a `LandMaker`:
 *
 * 1. **What is your plan?** The coast, the hills, and all that is too big for one piece, such as a river.
 * 2. **What is in this piece?** A square of it, with all that stands there.
 * 3. **How do you look from far away?** All of it, as rough as the picture is.
 *
 * Four rules keep that the same for everybody:
 *
 * - **A piece follows from the land and its place alone.** Never from what was made before it, so any order gives the same land.
 * - **It may look at the plan, and never at a piece beside it.** A thing belongs to the one piece that its middle is in, and it is whole in
 *   there. It may hang over the edge, `HANGS` at most, so whoever looks at a spot takes the pieces within that distance too. What lies over
 *   more pieces than that, such as a river, is in the plan.
 * - **All of it is plain data,** so a worker can make it and hand it over.
 * - **No place in an answer is a place in the world.** A plan counts from the middle of its land. Each part has a middle of its own, close
 *   by, and its lists count from there: see `middle.ts`.
 *
 * Which lands there are, and what is asked of them while somebody plays, is in `lands.ts`.
 */
import type { Middle } from "./middle";
import type { Terrain } from "./types";

/** What is known of a land before anybody looks at it: where it lies, and the dice for all that is on it. */
export interface Land {
  /** Its name, for ever. */
  readonly key: string;
  readonly seed: number;
  readonly middle: Middle;
  /**
   * In metres. None of it lies further from its middle, its shallow water neither, and there are at least 100 m of open sea behind its
   * shores: so far it keeps the waves away. Two lands never reach each other, and none reaches the city. All of it stays within 19,000 km
   * of the city: at `FAR` nobody is believed any more, and a boat that sails on behind the last land needs some room.
   */
  readonly reach: number;
}

/** What lies on the ground. Its number is its place in here, and it can be in what is stored: a new one goes at the end. */
export const SOILS = [
  ...(["shallow", "sand", "grass", "rock"] as const),
  // Under high trees, and where so much grows that you hardly get through. Then a river, and its wet banks.
  ...(["jungle", "dense", "river", "mud"] as const),
  // Forest that stands in dark water, up to your knees.
  "flooded",
] as const;
export type Soil = (typeof SOILS)[number];

/** What every plan has. A maker puts more in its own. */
export interface LandPlan {
  /** The water line, round the land: x and y of every point. A land of more than one piece has more of them. */
  readonly shores: readonly Float64Array[];
  /** How high it is. */
  readonly hills: Terrain;
}

/** Level 0 is squares of so many metres, and those of each next level are twice as wide. Square 0, 0 begins at the middle of the land. */
export const SQUARE = 128;
/** So many metres at most something of a piece of level 0 reaches over the edge of its square, with its shadow. */
export const HANGS = 60;
export interface Square {
  readonly level: number;
  readonly i: number;
  readonly j: number;
}

/** A part of a land for who draws it: one piece, or all of it from far away. */
export interface LandPart {
  /** From where all lists in here count. Close to what is in it: 32 bits are steps of 2 mm at 25 km, and of 3 cm at 300 km. */
  readonly from: Middle;
  /** Triangles that lie flat, in the order in which they lie over each other: x and y of each of the three points. */
  readonly ground: Float32Array;
  /** Of each triangle the number of its soil. */
  readonly soil: Uint8Array;
  /** Of each point how clearly it is there, up to 255: shallow water ends little by little. */
  readonly clear: Uint8Array;
  /** What stands there, as in a city: see `SPOT_STRIDE` in `types.ts`, and the numbers of `SPOT`. */
  readonly spots: Float32Array;
  readonly spotKind: Uint8Array;
  /** What grows there, far too much to be spots: x, y and the dice of each, from 0 to 1. And its number in `PLANTS`: see `plants.ts`. */
  readonly plants: Float32Array;
  readonly plantKind: Uint8Array;
  /** Seen from so far above that not all plants are in here: then the ground is painted as the leaves over it. */
  readonly roofed?: boolean;
}
/** Numbers of one plant in `plants`, and of one trunk in what `trunks` gives. */
export const [PLANT_STRIDE, TRUNK_STRIDE] = [3, 4];

/** Makes lands of one kind. All of it is pure, and the same on every device. */
export interface LandMaker<Plan extends LandPlan = LandPlan> {
  /**
   * For a big land: its pieces have so many levels, each half as sharp as the one before it. **Then a piece has everything that lies in its
   * square,** the ground and the water too, and `far` is only seen where one is not ready yet. Not given: there is only level 0, and its
   * pieces lie on top of `far`.
   */
  readonly levels?: number;
  plan(land: Land): Plan;
  piece(land: Land, plan: Plan, at: Square): LandPart;
  /** `metres`: so many of them go in a pixel, or more. Which ones are asked is in `draw/viewlands.ts`. */
  far(land: Land, plan: Plan, metres: number): LandPart;
  /** What lies there, counted from the middle of the land. Null: open sea. The rules ask it in every step, so from the plan alone. */
  soil(land: Land, plan: Plan, x: number, y: number): Soil | null;
  /**
   * How many metres out of its shore that is, for the waves. 0 or less: inside the water line, on a river too. Further out than 100 m any
   * number above that will do. Not given: then all its shores are filed when somebody first sails there, and that is slow for a long coast.
   */
  offShore?(land: Land, plan: Plan, x: number, y: number): number;
  /**
   * The trunks in this square that stop people and cars: x and y from the middle of the land, how thick each is from its middle, and how high
   * the tree is. The same ones as in the piece, but without the rest of it: the host needs these round every player, and never sees a leaf.
   */
  trunks?(land: Land, plan: Plan, at: Square): Float64Array;
}
