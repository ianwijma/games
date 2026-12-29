/**
 * Chances at blackjack, worked out with a shoe that never gets empty. For three things: what the house
 * keeps, what a good player does, and how much hangs on the next card.
 *
 * Only from what lies open. So whoever sees how long the dealer waits still knows nothing.
 */
import { countOf } from "./count";
import { type Choice, type Hand, RULES, type Rules } from "./table";

/** How often a card counts for 1 (an ace) up to 10. */
const OFTEN = Array.from({ length: 10 }, (_, k) => (k === 9 ? 4 : 1) / 13);

/** What a hand counts with aces as 1, and whether there is an ace in it. */
interface Sum {
  low: number;
  ace: boolean;
}
const plus = ({ low, ace }: Sum, worth: number): Sum => ({
  low: low + worth,
  ace: ace || worth === 1,
});
const bestOf = ({ low, ace }: Sum): number => (ace && low + 10 <= 21 ? low + 10 : low);
function sumOf(cards: readonly number[]): Sum {
  const open = cards.filter((c) => c >= 0);
  return open.reduce<Sum>((sum, c) => plus(sum, countOf([c]).sum % 10 || 10), {
    low: 0,
    ace: false,
  });
}

/** Chances that the dealer ends on 17, 18, 19, 20, 21, and over it. */
type Ends = readonly number[];
const ends = new Map<number, Ends>();

/** What can come after the first card: with 21 the dealer would have said so already. */
const canCome = (sum: Sum, first: boolean): [worth: number, chance: number][] => {
  const never = !first ? 0 : sum.ace ? 10 : sum.low === 10 ? 1 : 0;
  const all = OFTEN.flatMap((often, k): [number, number][] =>
    k + 1 === never ? [] : [[k + 1, often]],
  );
  const total = all.reduce((t, [, often]) => t + often, 0);
  return all.map(([worth, often]) => [worth, often / total]);
};

function endsOf(sum: Sum, first: boolean, stands: number): Ends {
  const best = bestOf(sum);
  if (best >= stands) {
    return Array.from({ length: 6 }, (_, k) => (k === Math.min(best, 22) - 17 ? 1 : 0));
  }
  const key = (sum.low * 4 + (sum.ace ? 2 : 0) + (first ? 1 : 0)) * 32 + stands;
  const known = ends.get(key);
  if (known) return known;
  const out = [0, 0, 0, 0, 0, 0];
  for (const [worth, chance] of canCome(sum, first)) {
    for (const [k, p] of endsOf(plus(sum, worth), false, stands).entries()) {
      out[k] = (out[k] as number) + p * chance;
    }
  }
  ends.set(key, out);
  return out;
}

/** What standing on this brings on average, for a bet of 1: from -1 (surely lost) to 1. */
function standing(own: number, dealer: Ends, { draws }: Pick<Rules, "draws">): number {
  if (own > 21) return -1;
  const against = (other: number) => Math.sign(own - other) || (draws ? 0 : -1);
  return dealer.reduce((sum, p, k) => sum + p * (k === 5 ? 1 : against(17 + k)), 0);
}

const onlyOpen = (dealer: readonly number[]) => dealer.filter((c) => c >= 0);

/** What this hand is worth now, for a bet of 1, when it takes no more cards. */
export function chanceOf(
  hand: Pick<Hand, "cards" | "outcome">,
  dealer: readonly number[],
  rules: Pick<Rules, "stands" | "draws"> = RULES,
): number {
  if (hand.outcome) return { lost: -1, draw: 0, won: 1, natural: 1, many: 1 }[hand.outcome];
  const open = onlyOpen(dealer);
  const then = endsOf(sumOf(open), open.length === 1, rules.stands);
  return standing(countOf(hand.cards).sum, then, rules);
}

/**
 * How much hangs on the next card of the dealer for this hand, from 0 (nothing can change) to 1 (all
 * or nothing, with even chances). It is how far apart the chances are that the card can bring.
 */
export function tensionOf(
  hand: Pick<Hand, "cards" | "outcome">,
  dealer: readonly number[],
  rules: Pick<Rules, "stands" | "draws"> = RULES,
): number {
  const { stands } = rules;
  const open = onlyOpen(dealer);
  const sum = sumOf(open);
  const own = countOf(hand.cards).sum;
  if (hand.outcome || open.length === 0 || bestOf(sum) >= stands) return 0;
  const first = open.length === 1;
  const now = standing(own, endsOf(sum, first, stands), rules);
  let apart = 0;
  for (const [worth, chance] of canCome(sum, first)) {
    const then = standing(own, endsOf(plus(sum, worth), false, stands), rules);
    apart += chance * (then - now) ** 2;
  }
  return Math.sqrt(apart);
}

/** What every choice brings on average, for the bet that lies there now. */
export type Worth = Partial<Record<Choice, number>>;
/** The part of the rules that says what is wise. */
type Wise = Pick<Rules, "double" | "split" | "many" | "stands" | "draws">;

interface Asked {
  rules: Wise;
  dealer: Ends;
  /** What hitting is worth with this sum and so many cards. */
  known: Map<number, number>;
}
/** The same questions come back all the time: a dealer has few open cards, and a game few rules. */
const asks = new Map<string, Asked>();
function askOf(open: readonly number[], rules: Wise): Asked {
  const sum = sumOf(open);
  const { double, split, many, stands, draws } = rules;
  const key = [sum.low, sum.ace, open.length === 1, double, split, many, stands, draws].join();
  const known = asks.get(key);
  if (known) return known;
  const fresh: Asked = {
    rules: { double, split, many, stands, draws },
    dealer: endsOf(sum, open.length === 1, stands),
    known: new Map(),
  };
  asks.set(key, fresh);
  return fresh;
}

function hitting(asked: Asked, sum: Sum, cards: number): number {
  const key = (sum.low * 2 + (sum.ace ? 1 : 0)) * 32 + cards;
  const known = asked.known.get(key);
  if (known !== undefined) return known;
  let much = 0;
  for (const [k, often] of OFTEN.entries()) {
    much += often * after(asked, plus(sum, k + 1), cards + 1);
  }
  asked.known.set(key, much);
  return much;
}
/** With this many cards, and from here on the best play. */
function after(asked: Asked, sum: Sum, cards: number): number {
  const best = bestOf(sum);
  if (best > 21) return -1;
  if (asked.rules.many > 0 && cards >= asked.rules.many) return 1;
  const stand = standing(best, asked.dealer, asked.rules);
  return best === 21 ? stand : Math.max(stand, hitting(asked, sum, cards));
}
function doubling({ dealer, rules }: Asked, sum: Sum): number {
  return OFTEN.reduce(
    (much, often, k) => much + 2 * often * standing(bestOf(plus(sum, k + 1)), dealer, rules),
    0,
  );
}

/** For the hand somebody has now. `dealer`: what lies open there, one card or two. */
export function worthOfChoices(
  hand: Pick<Hand, "cards" | "split">,
  dealer: number | readonly number[],
  rules: Wise,
): Worth {
  const asked = askOf(onlyOpen(typeof dealer === "number" ? [dealer] : dealer), rules);
  const sum = sumOf(hand.cards);
  const out: Worth = {
    stand: standing(bestOf(sum), asked.dealer, rules),
    hit: hitting(asked, sum, hand.cards.length),
  };
  if (hand.cards.length !== 2) return out;
  if (rules.double) out.double = doubling(asked, sum);
  const [a, b] = hand.cards.map((c) => countOf([c]).sum) as [number, number];
  if (rules.split && !hand.split && a === b) {
    const one = sumOf(hand.cards.slice(0, 1));
    out.split = OFTEN.reduce((much, often, k) => {
      const two = plus(one, k + 1);
      const best = Math.max(after(asked, two, 2), rules.double ? doubling(asked, two) : -2);
      return much + 2 * often * (bestOf(two) === 21 ? after(asked, two, 2) : best);
    }, 0);
  }
  return out;
}

/** What a good player does. */
export function bestChoice(
  hand: Pick<Hand, "cards" | "split">,
  dealer: number | readonly number[],
  rules: Wise,
): Choice {
  const all = Object.entries(worthOfChoices(hand, dealer, rules)) as [Choice, number][];
  return all.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}
