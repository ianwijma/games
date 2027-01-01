/**
 * One patch of oil on the sea: how wide it is by now, and how high its flames are. What the rules of the oil ask, and the ships that lie in
 * it, the light of the fire and its sound.
 */
import type { Guest } from "./guest";

const { max, min } = Math;

export interface Patch {
  /** Its number on the wire, and another one for all that everybody has to hear of it. Two bytes each. */
  id: number;
  stamp: number;
  x: number;
  y: number;
  /** Metres from its middle to its edge, once it is as wide as it gets. */
  wide: number;
  /** Seconds since it came out. */
  old: number;
  /** Seconds that it burns by now, or below zero: it does not. */
  lit: number;
  /** Seconds that it burns in all. */
  burns: number;
  /** Who lit it. */
  by: Guest | null;
}

/** Seconds until a patch is as wide as it gets, and which part of that it is at first. */
const [SPREADS, FIRST] = [18, 0.4] as const;
/** Seconds that a fire needs to come up, and to go out. */
const [COMES, DIES] = [1.6, 12] as const;

/** How far it reaches now, in metres. */
export const reachOf = ({ wide, old }: Pick<Patch, "wide" | "old">): number =>
  wide * (FIRST + (1 - FIRST) * min(1, old / SPREADS));
/** How high its flames are, from 0 to 1. */
export const flameOf = ({ lit, burns }: Pick<Patch, "lit" | "burns">): number =>
  lit < 0 ? 0 : max(0, min(1, 0.15 + lit / COMES, (burns - lit) / DIES));
