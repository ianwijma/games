/** What a hand of poker is worth: the best five of all the cards that somebody can use. Pure. */
import { rankOf, suitOf } from "../cards";

export const KINDS = [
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

export interface HandWorth {
  /** A higher one wins. Two the same are a draw. */
  score: number;
  /** Its place in `KINDS`: from 0, a high card, to 8, a straight flush. */
  kind: number;
  name: string;
  /** The cards that make it, at most five: the ones that count first. */
  best: number[];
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
const straightFrom = (cards: readonly number[], top: number): number[] =>
  [0, 1, 2, 3, 4].flatMap((k) => {
    const h = top - k === 1 ? 14 : top - k;
    const card = cards.find((c) => heightOf(c) === h);
    return card === undefined ? [] : [card];
  });

/** `count`: only these heights say which one is better, the first one the most. */
function worth(kind: number, count: readonly number[], best: number[]): HandWorth {
  // Five places behind the kind, so the first card that differs decides.
  const rest = [0, 1, 2, 3, 4].reduce((sum, k) => sum * 15 + (count[k] ?? 0), 0);
  return { score: kind * 15 ** 5 + rest, kind, name: KINDS[kind] ?? "", best };
}

/** Of two cards up to all seven. */
export function handWorth(cards: readonly number[]): HandWorth {
  const high = [...cards].sort((a, b) => heightOf(b) - heightOf(a));
  const suited = [0, 1, 2, 3].map((s) => high.filter((c) => suitOf(c) === s));
  const flush = suited.find((own) => own.length >= 5);
  if (flush) {
    const top = straightIn(new Set(flush.map(heightOf)));
    if (top > 0) return worth(8, [top], straightFrom(flush, top));
  }
  const groups = new Map<number, number[]>();
  for (const c of high) groups.set(heightOf(c), [...(groups.get(heightOf(c)) ?? []), c]);
  /** Most of the same first, and then the highest. */
  const [one = [], two = []] = [...groups.values()].sort(
    (a, b) => b.length - a.length || heightOf(b[0] as number) - heightOf(a[0] as number),
  );
  /** The highest cards beside these, until there are five. */
  const filled = (...own: number[]): number[] => [
    ...own,
    ...high.filter((c) => !own.includes(c)).slice(0, 5 - own.length),
  ];
  /** With `many` that belong together: those count once. */
  const by = (kind: number, best: number[], many: readonly number[]) => {
    const heights = best.map(heightOf);
    let at = 0;
    const count = many.map((n) => {
      const h = heights[at] as number;
      at += n;
      return h;
    });
    return worth(kind, [...count, ...heights.slice(at)], best);
  };
  if (one.length === 4) return by(7, filled(...one), [4]);
  if (one.length === 3 && two.length >= 2) return by(6, [...one, ...two.slice(0, 2)], [3, 2]);
  if (flush) return by(5, flush.slice(0, 5), []);
  const top = straightIn(new Set(high.map(heightOf)));
  if (top > 0) return worth(4, [top], straightFrom(high, top));
  if (one.length === 3) return by(3, filled(...one), [3]);
  if (one.length === 2 && two.length === 2) return by(2, filled(...one, ...two), [2, 2]);
  if (one.length === 2) return by(1, filled(...one), [2]);
  return by(0, high.slice(0, 5), []);
}

const MANY: Record<number, string> = { 11: "jacks", 12: "queens", 13: "kings", 14: "aces" };
const ONE: Record<number, string> = { 11: "jack", 12: "queen", 13: "king", 14: "ace" };
const many = (h: number) => MANY[h] ?? `${h}s`;
const one = (h: number) => ONE[h] ?? String(h);

/** In words, with the cards that count: "Two pair, kings and 7s". */
export function handText({ kind, name, best }: HandWorth): string {
  const [a = 0, , c = 0, d = 0] = best.map(heightOf);
  if (best.length === 0) return "";
  if (kind === 1) return `A pair of ${many(a)}`;
  if (kind === 2) return `${name}, ${many(a)} and ${many(c)}`;
  if (kind === 3) return `Three ${many(a)}`;
  if (kind === 6) return `${name}, ${many(a)} and ${many(d)}`;
  if (kind === 7) return `Four ${many(a)}`;
  if (kind === 0) return `${one(a).replace(/^./, (l) => l.toUpperCase())} high`;
  return `${name} to the ${one(a)}`;
}
