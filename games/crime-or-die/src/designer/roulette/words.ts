/** What the roulette table of a casino says, and which chips lie there. Pure. */
import { chipsFor } from "@games/cards";
import { FIELDS, signOf, worth } from "@games/wheels";
import type { Pile } from "@games/wheels/table";
import type { Stake } from "../../casino/boardview";
import { valuesOf } from "../cardlook";
import { dollars, sumText } from "../casinoparts";

export const total = (all: readonly Stake[]): number =>
  all.reduce((sum, [, much]) => sum + much, 0);
/** Together, by field, in the order in which they got their first chip. */
export function heap(all: readonly Stake[]): Stake[] {
  const sums = new Map<number, number>();
  for (const [field, much] of all) sums.set(field, (sums.get(field) ?? 0) + much);
  return [...sums];
}
export const on = (all: readonly Stake[], field: number): number =>
  total(all.filter(([f]) => f === field));
/** Whether as much lies on every field. */
export const alike = (a: readonly Stake[], b: readonly Stake[]): boolean =>
  a.length === b.length && a.every(([field, much]) => on(b, field) === much);

/** Your own stack is at most so many chips high, and that of a friend. With more it becomes bigger chips. */
const [HIGH, LOW] = [6, 3] as const;
/** Which chips an amount is in this house: those that you tapped, as long as the stack is not too high. */
export function pileOf(chips: readonly number[]): Pile {
  const values = valuesOf(chips);
  return (much, own, taps) => {
    const tapped = taps.flatMap((one) => chipsFor(one, HIGH, values));
    const right = own && tapped.length <= HIGH && tapped.reduce((a, b) => a + b, 0) === much;
    return right ? tapped : chipsFor(much, own ? HIGH : LOW, values);
  };
}

/** "17" or "Red": as short as it can be. */
export const nameOf = (field: number): string =>
  field === 0 ? "Zero" : (FIELDS[field]?.says.split(",")[0] ?? "");
/** The number in words, for on the screen and for who cannot see its colour. */
export const resultText = (n: number): string => (n === 0 ? "Zero" : `${n}, ${signOf(n)}`);
/** What this number brings: all that comes back, with their own bets in it. */
export const wonOf = (mine: readonly Stake[], n: number): number =>
  mine.reduce((sum, [field, much]) => sum + much * worth(field, n), 0);
export function endText(mine: readonly Stake[], n: number): string {
  const put = total(mine);
  if (put === 0) return resultText(n);
  const net = wonOf(mine, n) - put;
  // On zero nobody loses anything.
  const end =
    net === 0
      ? `You keep ${dollars(put)}`
      : net > 0
        ? `You win ${sumText(net)}`
        : `You lose ${dollars(net)}`;
  return `${resultText(n)}. ${end}`;
}
/** "Mo", "Mo and Jo", or "Mo and 3 more". */
export function whoText(names: readonly string[]): string {
  const [first = "", second = ""] = names;
  if (names.length > 2) return `${first} and ${names.length - 1} more`;
  return names.length === 2 ? `${first} and ${second}` : first;
}
