/** What others may know of a helicopter: where it flies, where its light is, and what its gun does. */

/** What a page has to know of it. */
export interface Flying {
  x: number;
  y: number;
  /** Metres above the street, and where its nose points. */
  h: number;
  dir: number;
  /** The middle of its light on the street. */
  lx: number;
  ly: number;
  /** Whether it has somebody in its light now, and what is left of it, from 0 to 1. */
  sees: boolean;
  whole: number;
  /** It was hit too often, and comes down. */
  falls: boolean;
  /** It is one of the army, with a gun: what that does now, and the spot in the street where its bullets come down. */
  army: boolean;
  gun: "off" | "aims" | "fires";
  gx: number;
  gy: number;
}
