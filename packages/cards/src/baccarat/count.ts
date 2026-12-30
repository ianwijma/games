/**
 * What cards are worth in baccarat, when a third one comes, and how often each side wins with what can be known so
 * far. Closest to 9 wins, and only the last digit counts. Pure.
 *
 * It knows cards by their kind: 0 is a picture, 1 to 9, and 10 a ten. A ten and a picture are both worth nothing, but
 * the edge of the card shows which of the two it is.
 */
import { rankOf } from "../cards";

export const PICTURE = 0;
export const TEN = 10;
export const KINDS: readonly number[] = Array.from({ length: 11 }, (_, kind) => kind);
/** So many of every thirteen cards are of this kind. */
export const often = (kind: number): number => (kind === PICTURE ? 3 : 1);

export const kindOf = (card: number): number => (rankOf(card) > 9 ? PICTURE : rankOf(card) + 1);
/** What a kind counts for. */
export const worth = (kind: number): number => kind % 10;
/** The number of a hand. */
export const digit = (cards: readonly number[]): number =>
  cards.reduce((sum, card) => sum + worth(kindOf(card)), 0) % 10;

/** With this number a hand of two cards is over at once. */
export const isNatural = (total: number): boolean => total >= 8;
/** With so much or less a hand gets a third card. The same for both sides, so both win just as often. */
export const DRAWS = 5;
export const takesThird = (total: number): boolean => total <= DRAWS;

/** What a card can be, as kinds. One: you know it. All of them: you know nothing. */
export type May = readonly number[];
export const ANY: May = KINDS;
export const known = (card: number): May => [kindOf(card)];

/** How often every number from 0 to 9 comes. */
export type Spread = readonly number[];
const TENS = Array.from({ length: 10 }, (_, k) => k);
const only = (total: number): Spread => TENS.map((d) => (d === total ? 1 : 0));
/** What comes out when one of these cards comes with it. */
function plus(from: Spread, may: May): Spread {
  const all = may.reduce((sum, kind) => sum + often(kind), 0);
  const out = TENS.map(() => 0);
  for (const [d, part] of from.entries()) {
    if (part === 0) continue;
    for (const kind of may) {
      const to = (d + worth(kind)) % 10;
      out[to] = (out[to] ?? 0) + (part * often(kind)) / all;
    }
  }
  return out;
}
const TWO = plus(plus(only(0), ANY), ANY);
/** With what a hand ends that began with this number. */
const endsWith = (total: number, third: May): Spread =>
  takesThird(total) ? plus(only(total), third) : only(total);
/** How often a hand ends on every number, when nothing of it is known and only its own rule counts. */
export const ENDS: Spread = TENS.map((d) =>
  TWO.reduce((sum, part, two) => sum + part * (endsWith(two, ANY)[d] ?? 0), 0),
);

export interface Chances {
  win: number;
  tie: number;
}
/** How often the first number is higher than the second, and how often they are the same. */
function against(mine: Spread, theirs: Spread): Chances {
  let [win, tie, under] = [0, 0, 0];
  for (const d of TENS) {
    win += (mine[d] ?? 0) * under;
    tie += (mine[d] ?? 0) * (theirs[d] ?? 0);
    under += theirs[d] ?? 0;
  }
  return { win, tie };
}

/**
 * How often `mine` wins, for somebody who knows this much of the cards. Both sides take a third card by the same rule,
 * unless one of them has an 8 or a 9. What is left out nobody has seen yet.
 */
export function chancesOf(mine: readonly May[], theirs: readonly May[]): Chances {
  const two = (hand: readonly May[]) => plus(plus(only(0), hand[0] ?? ANY), hand[1] ?? ANY);
  const [m, t] = [two(mine), two(theirs)];
  const [ends, their] = [mine, theirs].map((hand) => TENS.map((d) => endsWith(d, hand[2] ?? ANY)));
  let [win, tie] = [0, 0];
  for (const [a, pa] of m.entries()) {
    for (const [b, pb] of t.entries()) {
      const part = pa * pb;
      if (part === 0) continue;
      const over = isNatural(a) || isNatural(b);
      const end = over
        ? { win: a > b ? 1 : 0, tie: a === b ? 1 : 0 }
        : against(ends?.[a] ?? [], their?.[b] ?? []);
      win += part * end.win;
      tie += part * end.tie;
    }
  }
  return { win, tie };
}
/** What a dollar on a side is worth with these chances: two when it wins, and one when nobody does. */
export const priceOf = ({ win, tie }: Chances): number => 2 * win + tie;
/** What a dollar wins that goes on it now, besides itself, so that it is exactly fair. Null: it is decided already. */
export const paysNow = ({ win, tie }: Chances): number | null =>
  win < 0.005 || win + tie > 0.995 ? null : (1 - tie) / win - 1;

// ---- the old form, in which both sides choose

/** What the bank does best by the table of the casinos, as good as always. `third`: what the others took, or null. */
export function bankTakes(bank: number, third: number | null): boolean {
  if (third === null) return bank <= 5;
  if (bank <= 2) return true;
  if (bank === 3) return third !== 8;
  if (bank === 4) return third >= 2 && third <= 7;
  if (bank === 5) return third >= 4 && third <= 7;
  return bank === 6 && (third === 6 || third === 7);
}
/** Who has five takes a card so often. Only then it is a real question for who plays against the bank. */
export const TAKES_AT_FIVE = 0.8;
export interface Choices {
  card: Chances;
  stay: Chances;
}
/** With an 8 or a 9 nobody chooses any more. */
const PLAIN: Spread = (() => {
  const all = TWO.reduce((sum, part, d) => sum + (isNatural(d) ? 0 : part), 0);
  return TWO.map((part, d) => (isNatural(d) ? 0 : part / all));
})();

/** The bank has this, and saw what the others took, or that they stayed. How good is one more card, and how good is none? */
export function bankChoice(bank: number, third: number | null): Choices {
  const does = (d: number) => {
    const takes = d < 5 ? 1 : d === 5 ? TAKES_AT_FIVE : 0;
    return third === null ? 1 - takes : takes;
  };
  const out = TENS.map(() => 0);
  let all = 0;
  for (const [d, part] of PLAIN.entries()) {
    const to = (d + (third ?? 0)) % 10;
    out[to] = (out[to] ?? 0) + part * does(d);
    all += part * does(d);
  }
  const theirs = out.map((part) => part / all);
  return {
    card: against(plus(only(bank), ANY), theirs),
    stay: against(only(bank), theirs),
  };
}
/** You have this against a bank that plays well. */
export function sideChoice(mine: number): Choices {
  const meets = (end: number, third: number | null) => {
    const theirs = TENS.map(() => 0);
    for (const [b, part] of PLAIN.entries()) {
      const ends = bankTakes(b, third) ? plus(only(b), ANY) : only(b);
      for (const [d, p] of ends.entries()) theirs[d] = (theirs[d] ?? 0) + part * p;
    }
    return against(only(end), theirs);
  };
  const card = { win: 0, tie: 0 };
  for (const kind of KINDS) {
    const { win, tie } = meets((mine + worth(kind)) % 10, worth(kind));
    card.win += (win * often(kind)) / 13;
    card.tie += (tie * often(kind)) / 13;
  }
  return { card, stay: meets(mine, null) };
}
