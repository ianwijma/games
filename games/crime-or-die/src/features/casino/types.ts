/** What others may know of the casino house: where somebody sits, and what they see of who works there. */
import type { Place } from "../../casino/seats";
import type { Unit } from "../../shops/unit";

/** Where they sit: in which shop or on which floor, at which thing in it, and on which stool. */
export interface Sits {
  unit: Unit;
  place: Place;
  stool: number;
}

/** What somebody in a casino sees of how much they are suspected: see `rules-eyes.ts`. */
export interface Watched {
  nerves: 0 | 1 | 2;
  blind: boolean;
  /** Behind a table of blackjack: the hidden card, or -1 when there is none now. Null: they do not stand there. */
  card: number | null;
  /** They told the table already. */
  told: boolean;
}
