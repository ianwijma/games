/**
 * What one line of the list of actions is: something that somebody can do where they are, besides walking, driving and hitting. Only
 * types, and it knows none of the lines: the list of them is in `actions.ts`.
 *
 * - **A line gives one action, or null** when it is not there now. Two that can be there together are two lines, each at its own place.
 * - **It is asked at every look at the game,** some eight times a second, and once more when they press something. So it only looks: what
 *   changes something is in `act`.
 * - **What it asks and does goes through `me`.** On a page the town of that is a `Mirror`, which sends a report instead.
 * - **A question that more lines want to know** is asked with `look.once`: see there.
 */
import type { World } from "./world";

/** With the clock, from the top. Weapons are always there, and open a wheel of their own. */
export const PLACES = [
  "weapons",
  "transit",
  "vehicle",
  "deal",
  "pick up",
  "put down",
  "friend",
  "machine",
] as const;
export type Place = (typeof PLACES)[number];

/** `Sign`: the name of its picture. */
export interface ActionOf<Sign extends string> {
  place: Exclude<Place, "weapons">;
  sign: Sign;
  /** What it says in full, and what fits below its picture on the wheel. */
  label: string;
  short: string;
  act: () => void;
  /** The key that does it, for who has a keyboard: see `keys.ts`. */
  key?: "use" | "deal" | "arms" | "drop" | "rob" | "wear" | "moor";
  /**
   * More than one of the same, such as a train on each side of a platform. They open a wheel of their own. **Only one action at a time
   * can have this:** with two of them the wheel opens that of the first, whichever they choose.
   */
  more?: { label: string; act: () => void }[];
  /** It is there, but not now: the label says why. */
  off?: boolean;
  /** Never by a short tap: it is rare, or they would be sorry. */
  rare?: boolean;
}

/** What one look at the list knows so far. */
export interface Look {
  /** What the lines before this one gave. */
  readonly before: readonly ActionOf<string>[];
  /**
   * Asks this once in a look, at the first line that wants to know, and gives the same answer to the others. It is remembered by the
   * function, so that one stands outside of the lines: `const ladder = (me: World) => me.ladder()`.
   */
  once<T>(ask: (me: World) => T): T;
}

/** One line. `Sign`: the pictures that it can have, so nobody forgets to draw one. */
export type ActionPart<Sign extends string> = (me: World, look: Look) => ActionOf<Sign> | null;
/** Whether they can hold on to something here with the key "use". Then no action gets that key. */
export type HoldPart = (me: World, look: Look) => boolean;
