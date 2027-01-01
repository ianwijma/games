/** What else decides how a vehicle looks: its colour, its damage, who sits on it. And the colours that all of them share. */
import type { Rgb, Vehicle } from "../../drive/vehicles";
import type { Look } from "../../people/look";
import type { Colour, Solids } from "../solids";

/** Somebody who plays, on a bike. */
export interface Sitter {
  look: Look;
  /** They have a gun in their hands, so those are drawn with that. */
  shoots: boolean;
}

export interface Dress {
  colour: Rgb;
  /** 0 to 1, for the small differences: a roof rack, a load. */
  dice: number;
  braking?: boolean;
  /** Whoever drives it turned its lamps off. */
  dim?: boolean;
  /** Seconds on the clock, for sirens and things that turn. Not given: it stands parked. */
  clock?: number;
  /** Only the main boxes, for from far away. */
  plain?: boolean;
  /** A boat that lies tied up, and nobody took it yet. */
  moored?: boolean;
  /** 0 is new, 100 is a wreck. */
  damage?: number;
  /** How far the front wheels are turned, in radians. */
  steer?: number;
  /** Somebody sits on it, for what has no roof. Who that is, when they play: they look the same as on foot (feedback 244). */
  rider?: boolean | Sitter;
  /** And another one sits behind them. */
  pillion?: boolean | Sitter;
  /** How far the arm of a digger is turned, in radians. */
  arm?: number | undefined;
  /** How many stolen supplies lie on it, instead of what it had on it already. */
  load?: number | undefined;
}
export const GLASS: Colour = [30, 38, 56];
/** The windscreen catches the sky. Only the front has it, so you see which way something looks. */
export const SCREEN: Colour = [122, 164, 196];
export const TYRE: Colour = [24, 21, 30];
export const FRAME: Colour = [48, 44, 58];
export const CHROME: Colour = [176, 176, 188];
export const LAMP: Colour = [255, 236, 186];
export const [BRAKE, TAIL]: [Colour, Colour] = [
  [255, 62, 46],
  [128, 34, 34],
];
export const AMBER: Colour = [255, 176, 48];
export const [WHITE, WOOD, SKIN]: [Colour, Colour, Colour] = [
  [232, 228, 220],
  [138, 100, 66],
  [208, 158, 118],
];
export const dark = (c: Rgb, by = 0.72): Colour => [c[0] * by, c[1] * by, c[2] * by];
export const pale = (c: Rgb, by = 0.3): Colour => [
  c[0] + (255 - c[0]) * by,
  c[1] + (255 - c[1]) * by,
  c[2] + (255 - c[2]) * by,
];

export type Draw = (s: Solids, v: Vehicle, d: Dress, c: Colour) => void;
