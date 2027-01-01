/** What others know of a hit list: a job on it, which kinds there are, and what can become of one. */
import type { Rgb } from "../../drive/vehicles";

/**
 * - wreck: destroy this car. parcel: bring something somewhere in time. boat: the same over water, and without a clock.
 * - store: empty the till of this shop. escape: have the police after you with four lights, and lose them.
 * - supply: bring a coffee shop, the other kind, what it sells. Without a clock, but nobody of the police may want you (L1).
 */
export const KINDS = ["wreck", "parcel", "boat", "store", "escape", "supply"] as const;
export type HitKind = (typeof KINDS)[number];

export interface Hit {
  kind: HitKind;
  /** Which of its texts. */
  text: number;
  /** What it pays, the same however it goes. */
  pays: number;
  /** Where the car, what they have to pick up, or the door of the shop is. For an escape there is no such spot. */
  x: number;
  y: number;
  /** Where it has to go. */
  to?: readonly [x: number, y: number];
  /** The model of the car, or what the shop is called. */
  name?: string;
  /** What the city knows that car or shop by. */
  key?: string;
  colour?: Rgb;
  /** How long they have for it. */
  seconds?: number;
  /** open: to do. on: they have it with them, or four lights on. */
  state: "open" | "on" | "done";
  /** On the clock of the city: until when, or since when it is done. */
  until: number;
}
export interface HitList {
  /** The day this is the list of. */
  nr: number;
  hits: readonly Hit[];
}
/**
 * on: it began. late: the time is over. lost: they went down or were caught. gone: somebody or something else was first. heat:
 * the police want them, so they threw it away.
 */
export type What = "on" | "done" | "late" | "lost" | "gone" | "heat";
