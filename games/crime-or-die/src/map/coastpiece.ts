/** The coast as `shore.ts` walks along it, to put things there. */
import type { Point } from "./extras";

/** One point of the coast. */
export interface Piece {
  i: number;
  /** Metres to the next point, and from the road to the water. */
  long: number;
  deep: number;
  sand: number;
  rock: number;
  drop: number;
  /** Along the coast, and out to sea. */
  ax: number;
  ay: number;
  ox: number;
  oy: number;
  /** A spot so many metres inland from the water, and so many further along the coast. */
  at: (inland: number, along?: number) => Point;
}
