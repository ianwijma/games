/**
 * What the class that a page has of a system knows of its page: the town that this page shows, and the line to the owner's device. Only
 * types. `PageHost` in `part.ts` is this and the systems of the page.
 *
 * It is apart because those classes are in the list of `pagesystems.ts`, and `part.ts` knows that list. With `PageHost` in its place every
 * feature would be in one circle of types with the whole network.
 */
import type { Strength } from "../play/law";
import type { Loose } from "../play/loose";
import type { Town } from "../play/town";
import type { World } from "../play/world";
import type { Report } from "./wire/report";

export type PageTown = Town & {
  /** Who plays on it. Null: they are not in the city yet. */
  readonly me: World | null;
  /** Gives the number of the report. */
  send(r: Report): number;
  /** Whether this was not asked in the last two seconds: for what somebody can do over and over, and the town has to hear once. */
  once(what: unknown): boolean;
  /**
   * What a car is called on the owner's device. And its number there, or 0 as long as only this page knows of it. The other way round, the car
   * with a number, is `numbered` of every town.
   */
  refTo(car: Loose): string;
  numberOf(car: Loose): number;
  /**
   * Nobody holds it any more: from now on it moves by itself here for so many seconds, and then it slides to where the owner's device has
   * it. Nothing happens when this page does not know it any more.
   */
  releases(car: Loose, seconds: number): void;
  /** The number of the last report about money. News from before the town had that one is old. */
  paid: number;
  /** How strong the police are in this world: there are none on a page that could say so. */
  strength: Strength;
};
