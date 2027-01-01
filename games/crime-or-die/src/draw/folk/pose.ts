/** How somebody stands, walks or lies at one moment, and the blow they deal. Only types. */
import type { Tool } from "../../people/temper";
import type { Colour } from "../solids";

export interface Pose {
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** How high above the ground. */
  z: number;
  /** Metres walked, for the legs, and metres per second. */
  steps: number;
  pace: number;
  state:
    | "stand"
    | "walk"
    | "run"
    // Runs for their life, with both arms in the air.
    | "panic"
    | "fly"
    | "flail"
    | "lie"
    | "hands"
    // The same, with a gun before their nose.
    | "surrender"
    | "sit"
    | "phone"
    | "kneel"
    | "climb"
    // At work: both hands on something, arms crossed, hands on the back, at a desk, and flat in a bed.
    | "busy"
    // Before a toilet, with both hands where you would expect them.
    | "relief"
    | "cross"
    | "cuffs"
    | "desk"
    | "sleep"
    // In a hospital: under a blanket, and on an operating table with more or less to see.
    | "bed"
    | "cloth"
    | "spot"
    | "open"
    // In the water, and in the sun on the deck of a boat.
    | "swim"
    | "sun"
    // Out of sight from somebody with a gun, as small as they can be.
    | "cower";
  /** For who climbs over a fence: how far they are, from 0 to 1. */
  part?: number;
  /** Seconds on the clock. */
  clock: number;
  /** Only the main boxes. */
  plain?: boolean;
  /** Hurt so badly that they wait for an ambulance. */
  out?: boolean;
  /** For a player: what is in their hands, by its number in `ARMS`, and the blow they deal now. */
  arm?: number;
  blow?: Blow | null;
  /** Something hit them just now: from 1 at that moment to 0. */
  flinch?: number;
  /** For who does not play and hits back: what with. */
  tool?: Tool;
  /** For a player in a hospital bed: their own colour, so you find them. */
  blanket?: Colour;
}
/** A blow, from 0 when it begins to 1, and with which hand. */
export interface Blow {
  part: number;
  side: 1 | -1;
}
