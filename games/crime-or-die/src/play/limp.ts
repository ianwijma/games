/**
 * What others know of somebody who is limp: which point of the body is which, what something is that stops it, and what there is to draw.
 * It takes nothing from anywhere. Who is limp, and how that body falls, is up to the ragdolls.
 */

/** The points, by their number. `L` is the side of `b` above zero, as in `draw/folk/figure.ts`. */
export const PART = {
  head: 0,
  shoulderL: 1,
  shoulderR: 2,
  elbowL: 3,
  elbowR: 4,
  handL: 5,
  handR: 6,
  hipL: 7,
  hipR: 8,
  kneeL: 9,
  kneeR: 10,
  footL: 11,
  footR: 12,
} as const;
/** What something is that stops a body. The front of a car is lower than the rest, so it takes somebody by the legs. */
export const [WALL, THING, CAR] = [0, 1, 2];
/** How high the floor of a shop is drawn. */
export const SHOP_FLOOR = 0.05;

/** One body, as far as a drawing needs it. */
export interface LimpBody {
  /** Where every point is: three numbers for each of `PART`. Heights count from the street. */
  readonly p: ArrayLike<number>;
  /** The middle of the trunk, and how high the floor below it is. */
  readonly x: number;
  readonly y: number;
  readonly floor: { readonly z: number };
  /** Nothing holds it up, a blow goes through somebody who stays up, or it gets up. */
  readonly mode: "limp" | "flinch" | "rise";
  /** It lies still. */
  readonly asleep: boolean;
}
/** Who is limp now. */
export interface Limps {
  /** The body to draw for somebody, or null when they are on their own feet. */
  of(who: object): LimpBody | null;
}
