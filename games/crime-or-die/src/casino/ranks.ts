/** What a hand of poker is worth: the best five of all the cards somebody can use. Pure. */
import { rankOf, suitOf } from "./cards";

const NAMES = [
  "High card",
  "A pair",
  "Two pair",
  "Three of a kind",
  "A straight",
  "A flush",
  "A full house",
  "Four of a kind",
  "A straight flush",
] as const;
export interface Worth {
  /** A higher one wins. Two the same are a draw. */
  score: number;
  /** From 0, a high card, to 8, a straight flush. */
  kind: number;
  name: string;
}

/** From 2 to 14: the ace is the highest one. */
export const heightOf = (card: number): number => {
  const rank = rankOf(card);
  return rank === 0 ? 14 : rank + 1;
};
/** The top of the best straight in here, or 0. An ace can also lie below the two. */
function straightIn(heights: ReadonlySet<number>): number {
  for (let top = 14; top >= 5; top--) {
    const all = [0, 1, 2, 3, 4].every((k) => {
      const h = top - k;
      return heights.has(h === 1 ? 14 : h);
    });
    if (all) return top;
  }
  return 0;
}
const worth = (kind: number, order: readonly number[]): Worth => {
  // Five places behind the kind, so the first card that differs decides.
  const rest = [0, 1, 2, 3, 4].reduce((sum, k) => sum * 15 + (order[k] ?? 0), 0);
  return { score: kind * 15 ** 5 + rest, kind, name: NAMES[kind] ?? "" };
};

/** Of two cards up to all seven. */
export function worthOf(cards: readonly number[]): Worth {
  const heights = cards.map(heightOf).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  for (const h of heights) counts.set(h, (counts.get(h) ?? 0) + 1);
  /** Most of the same first, and then the highest. */
  const groups = [...counts].sort(([a, n], [b, m]) => m - n || b - a);
  const [first = [0, 0], second = [0, 0]] = groups;
  const others = (but: readonly number[], many: number) =>
    [...counts.keys()]
      .filter((h) => !but.includes(h))
      .sort((a, b) => b - a)
      .slice(0, many);

  const flush = [0, 1, 2, 3]
    .map((s) => cards.filter((c) => suitOf(c) === s))
    .find((own) => own.length >= 5);
  if (flush) {
    const top = straightIn(new Set(flush.map(heightOf)));
    if (top > 0) return worth(8, [top]);
  }
  if (first[1] === 4) return worth(7, [first[0], ...others([first[0]], 1)]);
  if (first[1] === 3 && second[1] >= 2) return worth(6, [first[0], second[0]]);
  // `heights` is in order already, and so is what is left of it.
  if (flush) {
    const own = flush.map(heightOf);
    return worth(
      5,
      [...new Set(heights)].filter((h) => own.includes(h)),
    );
  }
  const top = straightIn(new Set(heights));
  if (top > 0) return worth(4, [top]);
  if (first[1] === 3) return worth(3, [first[0], ...others([first[0]], 2)]);
  if (first[1] === 2 && second[1] === 2) {
    return worth(2, [first[0], second[0], ...others([first[0], second[0]], 1)]);
  }
  if (first[1] === 2) return worth(1, [first[0], ...others([first[0]], 3)]);
  return worth(0, heights.slice(0, 5));
}
