/**
 * The guests of a casino who fill up a table of fast poker. Each of them has habits of their own, so whoever plays with them for
 * a while can learn to read them. How well they play depends on the house. Pure.
 */
import type { Habits } from "@games/cards/poker";
import type { Rng } from "../map/index";
import type { Level } from "./house";

interface Guest {
  name: string;
  habits: Omit<Habits, "dull">;
}
const who = (name: string, brave: number, lies: number, stubborn: number): Guest => ({
  ...{ name, habits: { brave, lies, stubborn } },
});
/** Their place in the list is their number. Strong habits, or nobody sees them in one night. */
export const GUESTS: readonly Guest[] = [
  who("Lefty", 0.4, 0.32, 0),
  who("Dolores", 0, 0, 1),
  who("Moe", -0.7, 0, -0.9),
  who("The Vicar", -0.4, 0.26, -0.1),
  who("Mrs. Finch", 0, 0.03, 0.9),
  who("Sal", 0.9, 0.14, 0.3),
  who("Two Tone", 0.2, 0.08, 0.6),
  who("Birdie", -0.4, 0, 0),
  who("Gus", 0, 0.12, -0.5),
  who("Velvet", 0.3, 0.1, 0.4),
];
/**
 * From a back room to a grand casino: how badly they judge what their cards are worth, and how much of their habits you see. A
 * habit costs more than a bad eye, so whoever plays for a lot has less of it. Measured, see docs/crime-or-die/casino.md.
 */
const DULL = [0.7, 0.45, 0.2, 0] as const;
const SHOWS = [1, 0.85, 0.6, 0.35] as const;
export function habitsOf(guest: number, level: Level): Habits {
  const { brave, lies, stubborn } = (GUESTS[guest] ?? (GUESTS[0] as Guest)).habits;
  const much = SHOWS[level];
  // Everybody lies now and then in a good house, or you know what they have.
  const lie = lies * much + 0.09 * (1 - much);
  return { brave: brave * much, lies: lie, stubborn: stubborn * much, dull: DULL[level] };
}
/** The same people under a dome: how easily they lie there and doubt, from 0 to 1. */
export function liarOf(guest: number): { brave: number } {
  const { lies } = (GUESTS[guest] ?? (GUESTS[0] as Guest)).habits;
  return { brave: Math.min(1, 0.1 + lies * 2.7) };
}
/** Somebody who does not sit there yet. */
export function nextGuest(there: readonly number[], rng: Rng): number {
  const free = GUESTS.map((_, k) => k).filter((k) => !there.includes(k));
  return free[rng.int(free.length)] ?? 0;
}
