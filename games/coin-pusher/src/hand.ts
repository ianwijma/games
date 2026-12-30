/** How far you are with a full house: what the board above the pins shows. Pure. */
import { isFullHouse, RANKS } from "./game";

/** A place for a card: one you have, or the ranks that would do. None of them: any card is good. */
export type Slot = { tag: number } | { needs: readonly string[] };

/** Three places for one rank, and two for another. The ranks you have the most of come first. */
export function slotsOf(hand: readonly number[]): Slot[] {
  const ranks = new Map<number, number[]>();
  for (const tag of hand) {
    const rank = tag % RANKS.length;
    ranks.set(rank, [...(ranks.get(rank) ?? []), tag]);
  }
  // With as many of both, the one you had first.
  const [most, next] = [...ranks.entries()].sort(([, a], [, b]) => b.length - a.length);
  /** One more of these, and it is there. */
  const last = RANKS.filter((_, rank) => isFullHouse([...hand, rank]));
  const places = (own: typeof most, count: number): Slot[] =>
    Array.from({ length: count }, (_, i) => {
      const tag = own?.[1][i];
      if (tag !== undefined) return { tag };
      if (last.length > 0) return { needs: last };
      return { needs: own ? [RANKS[own[0]] as string] : [] };
    });
  return [...places(most, 3), ...places(next, 2)];
}
