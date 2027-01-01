/** What a player knows of the ships: a way on board. */
import type { Loose } from "../../play/loose";

/** A way on board: where they come down, how high that is, and the boat itself. */
export interface Way {
  x: number;
  y: number;
  h: number;
  label: string;
  /** Just over the side, and not up a ladder. */
  low: boolean;
  get: () => Loose;
}
