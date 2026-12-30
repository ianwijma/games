/** "By hand": nothing is drawn. One wedge is gold, and it is better to be close than far. Pure. */
import type { Random } from "@games/game";
import { WEDGES } from "./stay";

/** What it brings to be so many wedges off. */
export const RINGS = [100, 50, 25] as const;
/** The last swing counts so many times. */
export const LAST = 3;

/** How many wedges from the gold: less than 0 is before it, seen the way the wheel shows them. */
export const offBy = (wedge: number, gold: number): number =>
  ((wedge - gold + WEDGES * 1.5) % WEDGES) - WEDGES / 2;
export const bringsAt = (wedge: number, gold: number): number =>
  RINGS[Math.abs(offBy(wedge, gold))] ?? 0;

/** The gold is never close to where the wheel hangs: then a whole turn would be enough. */
export function goldFrom(under: number, random: Random): number {
  return (under + 5 + random.int(WEDGES - 9)) % WEDGES;
}

/** Where a computer player ends. Three times luck is about how a hand misses: mostly a little. */
export function guestLands(gold: number, aim: number, random: Random): number {
  const bell = random.next() + random.next() + random.next() - 1.5;
  return (gold + Math.round(bell * 2 * aim) + WEDGES * 4) % WEDGES;
}
