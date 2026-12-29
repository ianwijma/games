/**
 * What a player wears on top and on their legs, in the colour that they pick at the till (feedback 270). Pure: which colours
 * there are, and what each thing in a shop is worn as.
 */
import type { Effect, Rgb } from "./kinds";

/** Where it goes. */
export type Worn = "top" | "legs";
export const wornAs = (does: Effect): Worn | null =>
  does === "clothes" ? "top" : does === "trousers" ? "legs" : null;

/** What somebody wears who never bought anything. In a room their top has the colour the others know them by. */
export const OWN: Readonly<Record<Worn, Rgb>> = { top: [240, 196, 60], legs: [48, 52, 76] };

export interface Shade {
  name: string;
  /** Null: what they had on when they began. */
  rgb: Rgb | null;
}
/** None of them is the dark blue of the police, or your friends could not tell you from an officer (feedback 271). */
export const SHADES: readonly Shade[] = [
  { name: "Your own", rgb: null },
  { name: "White", rgb: [236, 234, 240] },
  { name: "Grey", rgb: [142, 142, 154] },
  { name: "Black", rgb: [44, 40, 46] },
  { name: "Red", rgb: [216, 56, 52] },
  { name: "Orange", rgb: [240, 138, 44] },
  { name: "Yellow", rgb: [246, 214, 76] },
  { name: "Green", rgb: [70, 168, 88] },
  { name: "Mint", rgb: [120, 226, 200] },
  { name: "Sky", rgb: [92, 186, 248] },
  { name: "Purple", rgb: [150, 98, 220] },
  { name: "Pink", rgb: [250, 132, 190] },
];

/** The place in `SHADES` of what they have on, or -1 for a colour that is not for sale any more. */
export const shadeOf = (rgb: Rgb | null): number =>
  SHADES.findIndex((s) => (s.rgb?.join() ?? "") === (rgb?.join() ?? ""));

/** What somebody at a till is choosing the colour of. */
export interface Fitting {
  name: string;
  price: number;
  worn: Worn;
  /** Which one they wear now: they cannot buy that one again. */
  now: number;
  /** What `Your own` looks like. */
  own: Rgb;
}
