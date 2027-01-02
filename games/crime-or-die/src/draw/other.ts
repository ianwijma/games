/** Another player, as a page shows them. */
import type { Blow, Pose } from "./folk/pose";
import type { Colour } from "./solids";

/** Another player in the same city. */
export interface Other {
  id: string;
  name: string;
  colour: Colour;
  top: Colour | null;
  hair: Colour | null;
  legs: Colour | null;
  x: number;
  y: number;
  /** How high they are above the street. */
  z: number;
  h: number;
  dir: number;
  v: number;
  steps: number;
  state:
    | Pose["state"]
    | ("swim" | "drive" | "along" | "inside" | "ride" | "station" | "crane" | "down" | "help")
    | ("gown" | "bunk" | "suit" | "caught" | "plays" | "bets" | "hauls" | "bin");
  burns: boolean;
  /** From 0 to 100, and seconds left for who is down. */
  health: number;
  left: number;
  /** What is in their hands, and the blow they deal now. */
  arm: number;
  blow: Blow | null;
  /** They shot out of the window of their car a moment ago. */
  leans?: boolean;
  /** They have cash on them, and so much that everybody sees it. */
  cash?: boolean;
  flashy?: boolean;
  helmet?: boolean;
  /** They wear the suit of `play/boiler.ts`. */
  boiler?: boolean;
  /** The shop they are in, as a number. */
  shop: number;
  /** The number of the car they sit in, or 0. */
  car: number;
  /** They lean on the horn of the car they drive, and the number of the station on its radio. */
  horn?: boolean;
  radio?: number;
}
