/** Where in its building a bank, a public building, a warehouse or a safehouse lies. */
import type { BankStyle } from "./bankplans";
import type { CivicPlan } from "./civicplan";
import type { Fit, Scale } from "./plan";
import type { Rect } from "./spots";

export interface BankSite extends Scale {
  style: BankStyle;
  /** The left end of its front on the map. */
  x: number;
  y: number;
  /** The drawing, made to fit. */
  plan: readonly string[];
}
export interface CivicSite extends Scale {
  id: string;
  what: CivicPlan["what"];
  /** The left end of its front on the map. */
  x: number;
  y: number;
  /** Every floor as it is in this building, with the porch under it. A space is outside. */
  plans: readonly (readonly string[])[];
  /** For every floor which line and column of the drawing each of those was. */
  fits: readonly Fit[];
  /** For every floor what lies between its walls but is outside, such as the ground beside the porch. */
  outside: readonly (readonly Rect[])[];
}

/** One big room behind the front, in metres from its left end. */
export interface WarehouseSite {
  /** The left end of its front on the map. */
  x: number;
  y: number;
  wide: number;
  deep: number;
  /** The middle of the big door and of the small one beside it. */
  gate: number;
  door: number;
  /** Whether there is a way out in the wall on its left too. */
  side: boolean;
}

/** A hall for cars, a metro station that is on no map, what is behind a launderette, and a boathouse. */
export const DENS = ["hall", "platform", "laundry", "boathouse"] as const;
export type DenStyle = (typeof DENS)[number];

export interface DenSite {
  style: DenStyle;
  /** The left end of its front on the map. Its front door is in the middle of the house, whatever its size. */
  x: number;
  y: number;
  /** Built the other way round, because its garage door lies on the right of the front door (feedback 237). */
  flip: boolean;
}
