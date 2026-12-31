/** What a page shows of a coin pusher. */
import type { View } from "./gameview";

export type Machine = "coins" | "chips";
/** Its place, what it is (in `PRIZES`, or a playing card), a number of its own, and 1 when all lamps were on for it. */
export type Thing = [place: number, what: number, nr: number, big: 0 | 1];

export interface PusherView extends View {
  game: "pusher";
  machine: Machine;
  /** Of every one that goes in. */
  price: number;
  /** Which table this is. The page keeps it under this number, and all that lies on it follows from it. */
  seed: number;
  /** How many went in. */
  round: number;
  /** What counted for the lamps, and how often all of them were on. */
  lit: number;
  full: number;
  /** What can come then, as places in `PRIZES`. Nothing in a casino: there it is a card. */
  big: readonly number[];
  /** Chips that came out of the side. */
  gave: number;
  lies: Thing[];
  /** The jackpot of a casino. */
  pot: number;
  /** Dollars that went over the front since they sat down. */
  won: number;
  /** How many things fell over the front, what the last one was, and what a card paid. */
  things: number;
  got: number | null;
  paid: number;
}
