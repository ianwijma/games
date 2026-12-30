/** What there is to bet on, to say and to guess, and how likely all of it is. Exact sums over all 216 throws. Pure. */

const EYES = [1, 2, 3, 4, 5, 6] as const;
export const sumOf = (dice: readonly number[]): number => dice.reduce((a, b) => a + b, 0);
/** Every way in which three dice can end when these are open already. All of them are as likely. */
function endsOf(open: readonly number[]): number[][] {
  let all: number[][] = [[...open]];
  for (let k = open.length; k < 3; k++) all = all.flatMap((d) => EYES.map((n) => [...d, n]));
  return all;
}
const EVERY = endsOf([]);
/** In how many of the 216 ways three dice are this together. */
export const waysOf = (total: number): number => EVERY.filter((d) => sumOf(d) === total).length;

// ---------------------------------------------------------------- open up

/** The totals on the cloth. */
export const TOTALS = Array.from({ length: 16 }, (_, k) => k + 3);
/** Fields by their number: Small, Big, the 16 totals, the six numbers of a die, and three the same. */
export const [SMALL, BIG] = [0, 1] as const;
export const totalField = (total: number): number => total - 1;
export const dieField = (eyes: number): number => 17 + eyes;
export const SAME = 24;
export const FIELDS = 25;
/** The total or the eyes that a field is about, or null. */
export const totalOn = (field: number): number | null =>
  field > BIG && field < dieField(1) ? field + 1 : null;
export const eyesOn = (field: number): number | null =>
  field >= dieField(1) && field < SAME ? field - 17 : null;
/** You put it away: nothing can happen to it any more. */
export const AWAY = -1;

const PAYS = TOTALS.map((total) => 216 / waysOf(total));
/**
 * What a dollar on this field gives back with these three dice, with the dollar itself. On average it is a dollar, for
 * every field. Three the same is nothing special for Small and Big: that rule was only there for the casino.
 */
export function gives(field: number, dice: readonly number[]): number {
  const total = sumOf(dice);
  if (field === SMALL) return total <= 10 ? 2 : 0;
  if (field === BIG) return total >= 11 ? 2 : 0;
  if (field === SAME) return dice[0] === dice[1] && dice[1] === dice[2] ? 36 : 0;
  const eyes = eyesOn(field);
  if (eyes !== null) return 2 * dice.filter((d) => d === eyes).length;
  return totalOn(field) === total ? (PAYS[total - 3] as number) : 0;
}
export interface Chance {
  /** What a dollar on it from before the first die is worth now. 0: it cannot come any more. */
  worth: number;
  /** What such a dollar gives back when it wins, at least and at most. */
  least: number;
  most: number;
  /** How likely it is that it wins at all, from 0 to 1. */
  part: number;
}
const known = new Map<string, Chance>();
/** How a field stands when these dice are open. */
export function chanceOn(field: number, open: readonly number[]): Chance {
  const key = `${field}|${[...open].sort().join("")}`;
  const before = known.get(key);
  if (before) return before;
  const all = endsOf(open).map((d) => gives(field, d));
  const wins = all.filter((n) => n > 0);
  const now: Chance = {
    worth: sumOf(all) / all.length,
    least: wins.length > 0 ? Math.min(...wins) : 0,
    most: Math.max(...all),
    part: wins.length / all.length,
  };
  known.set(key, now);
  return now;
}
/** What so much money on this field becomes when it wins now, at least. */
export const becomes = (field: number, open: readonly number[], money: number): number => {
  const { worth, least } = chanceOn(field, open);
  return worth > 0 ? (money * least) / worth : 0;
};

// ---------------------------------------------------------------- liar

/** The first one has to say more than this. */
export const FLOOR = 5;
export const TOP = 18;
/** How likely it is that there is at least so much, from 0 to 1, when these are open. */
export function atLeast(many: number, open: readonly number[]): number {
  const all = endsOf(open);
  return all.filter((d) => sumOf(d) >= many).length / all.length;
}

// ---------------------------------------------------------------- streak

/** What a guess counts for, before any die is open, after one, and after two. */
export const POINTS = [3, 2, 1] as const;
/** The same as the last one counts as right. */
export const isRight = (up: boolean, last: number, total: number): boolean =>
  up ? total >= last : total <= last;
/** How likely it is that this guess is right, from 0 to 1. */
export function guessPart(up: boolean, last: number, open: readonly number[]): number {
  const all = endsOf(open);
  return all.filter((d) => isRight(up, last, sumOf(d))).length / all.length;
}
