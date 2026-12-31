/** What lies on the ground for whoever walks over it. */
import type { Find } from "../shops/finds";
import type { Guest } from "./guest";

export interface Drop {
  /** Two bytes on the wire. */
  id: number;
  what: Find;
  x: number;
  y: number;
  h: number;
  /** Dollars, for what is money. */
  much: number;
  /** The part of the city that it belongs to. Empty: somebody dropped it. */
  from: string;
  /** The shop it lies in, or 0. */
  shop: number;
  /** For a bag: who left it there. As long as the police are after them, it is a risk to take it (feedback 256). */
  of?: Guest | null;
  /** The same as `Guest.id`: that is still known after a save. */
  whose?: string | undefined;
}
/** A bag with cash as whoever plays knows of it, however far away it lies (feedback 185 and 277). */
export interface BagMark {
  id: number;
  x: number;
  y: number;
  much: number;
  /** They dropped it themselves. */
  mine: boolean;
}
