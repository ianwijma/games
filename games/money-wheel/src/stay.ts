/**
 * "Stay on": what is on the wheel, and what a stop does. Every wedge that it stopped on turns red, so everybody sees it getting
 * worse. Pure.
 */
import type { Random } from "@games/game";

export const WEDGES = 24;
/**
 * What is on a fresh wheel, for up to about four people. The red ones take the place of the smallest. Two, three and four of you
 * can share each of them without a rest.
 */
const PRIZES = [
  ...[120, 120, 120, 120, 120, 120, 120, 120, 120, 120],
  ...[180, 180, 180, 180, 180, 180, 240, 240, 240, 240, 360, 360, 360, 960],
] as const;
export const GOLD = 960;

/** Later rounds are worth more, and the last one the most. `round` begins at 1. */
export const timesIn = (round: number, rounds: number): number =>
  round >= rounds ? 3 : round > rounds / 2 ? 2 : 1;
/** With more of you there is more to share. */
export const shareOf = (seats: number): number => Math.max(1, Math.round(seats / 4));

/** 0 is red. */
export function freshWheel(reds: number, worth: number, random: Random): number[] {
  const wedges = random.shuffle([...PRIZES.slice(reds)]).map((prize) => prize * worth);
  // As far from each other as they can be.
  const first = random.int(WEDGES);
  const at = Array.from(
    { length: reds },
    (_, k) => (first + Math.round((k * WEDGES) / reds)) % WEDGES,
  );
  for (const place of at.sort((a, b) => a - b)) wedges.splice(place, 0, 0);
  return wedges;
}
export const redsOf = (wedges: readonly number[]): number => wedges.filter((w) => w === 0).length;
/** What everybody who is on gets of it. In whole dollars, and never less than their part. */
export const eachOf = (prize: number, riders: number): number =>
  Math.ceil(prize / Math.max(1, riders));

/**
 * Whether a computer player stays on. It weighs what another swing brings against what it can lose, and guesses that not all of
 * the others stay.
 */
export function stays(
  { wedges, pot, riders }: { wedges: readonly number[]; pot: number; riders: number },
  nerve: number,
  random: Random,
): boolean {
  const reds = redsOf(wedges);
  const mean = wedges.reduce((a, b) => a + b, 0) / Math.max(1, WEDGES - reds);
  const brings = ((WEDGES - reds) * mean) / (1 + (riders - 1) * 0.7);
  return brings * nerve * (0.75 + random.next() * 0.5) > reds * pot;
}
