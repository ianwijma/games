/**
 * What one line of the list of police cars is: something that the police, the FBI or the army drive. Only types, and it knows none of the
 * lines: the list of them is in `policecars.ts`. How big one is stands in the lists of `drive/vehicles/`, and how it looks in
 * `draw/vehicles/services.ts`, and for the boat in `draw/boats.ts`, all under the same name. How fast it goes is in
 * `drive/vehicles/drives.ts`.
 */
import type { CREW } from "../people/folk";

/**
 * Those that come over the road with their crew in it, by their name in `FLEET`. Written by hand, so that whoever sends one does not need the
 * list for it. **One more car is one more name here:** the compiler refuses a name without a line in `policecars.ts`, and a line without a name.
 * What that car is stands in `features/police/rules-cars.ts`, or in the rules of its own feature as for the army.
 */
export type PatrolName =
  | "army-tank"
  | "army-carrier"
  | "patrol-riot"
  | "patrol-van"
  | "patrol-fbi"
  | "patrol";

/** Whose it is. That also says who shoots out of its window. */
export type Side = "police" | "fbi" | "army";

interface Theirs {
  /** As in `FLEET`. */
  name: string;
  side: Side;
  /** Which part of a blow, a bullet or an explosion gets through. Without it: all of it. */
  armour?: number;
  /** The same for an explosion alone, where that is another part. */
  blast?: number;
  /** It goes on driving into somebody, and does not wait for its turn. */
  rams?: true;
}
/** One that comes over the road. */
interface Sent extends Theirs {
  name: PatrolName;
  /** Who sits in it then. The first one drives. */
  crew: readonly (keyof typeof CREW)[];
  /**
   * How many of these are after one player at this heat. Of the list the first one is sent that there are not enough of. Without it: it does
   * not come by itself, and something else sends it.
   */
  many?: (heat: number) => number;
}
/** One that something else puts there, with its own crew. So it cannot have a `many`: it would come over the road without anybody in it. */
interface Put extends Theirs {
  crew?: never;
  many?: never;
}
export type PoliceCar = Sent | Put;
