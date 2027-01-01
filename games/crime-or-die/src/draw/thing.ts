/** What a drawing of something in a shop, a casino, a bank or a hospital is, and what it gets. Only types, and it knows none of them. */
import type { Colour, Solids } from "./solids";

/**
 * What a drawing gets. `o` stands in the middle of the thing with its direction to the right for who stands
 * before it, so the front is at -b. `tone` picks one colour of the shop, or a mix of them.
 */
export interface Ask {
  o: Solids;
  /** Half its length and half its depth. */
  l: number;
  d: number;
  dice: number;
  tone: (k: number) => Colour;
  clock: number;
}
export type Drawing = (ask: Ask) => void;
/** Some of them, each under its name in `shops/kind.ts`. */
export type Things = Readonly<Record<string, Drawing>>;
