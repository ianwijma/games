/**
 * Money: the three ways to play, which chips there are, and which chips an amount is. All of it is play money. Pure.
 */

/**
 * - new: new money for every spin. What you win is your score, and you cannot bet it.
 * - add: the same, and you may bet what you won too.
 * - own: money for the whole evening. When it is gone, it is gone.
 */
export const MODES = ["new", "add", "own"] as const;
export type Mode = (typeof MODES)[number];

/** For every spin, or for the whole evening. */
export const EACH = [50, 100, 250, 500, 1000] as const;
export const PURSES = [500, 1000, 2500, 5000, 10000] as const;

/** What the owner of the room chose about it. */
export interface Money {
  mode: Mode;
  /** New money for every spin, for `new` and `add`. */
  each: (typeof EACH)[number];
  /** What everybody begins with, for `own`. */
  purse: (typeof PURSES)[number];
}

/** So many times more new money there is in the last spin. */
export const LAST = 3;

/** Every chip there is, the smallest first. */
export const CHIPS = [
  ...[5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000, 25_000, 50_000, 100_000],
] as const;

/** The smallest chip at a table: a tenth of what is new, or a hundredth of a purse. $10 as it always is. */
export const smallest = ({ mode, each, purse }: Money): number =>
  mode === "own" ? purse / 100 : each / 10;
/** Every amount is so many times this. With chips of 10 and 25 there are also amounts such as 35. */
export const grainOf = (money: Money): number => {
  const least = smallest(money);
  return CHIPS.every((c) => c < least || c % least === 0) ? least : least / 2;
};
/** The chips that somebody with so much can choose from, the smallest first. */
export const chipsAt = (money: Money, has: number): number[] => {
  const least = smallest(money);
  return CHIPS.filter((c) => c >= least && c <= Math.max(has, least));
};

/** What everybody gets for this spin. */
export const newIn = ({ mode, each }: Money, round: number, spins: number): number =>
  mode === "own" ? 0 : each * (round >= spins ? LAST : 1);
/** What a number with your name brings: about what two spins do. */
export const prizeOf = (money: Money, round: number, spins: number): number =>
  money.mode === "own" ? money.purse / 5 : 2 * newIn(money, round, spins);

/** What somebody can bet in this spin, with so much of their own. */
export const canBet = (money: Money, own: number, round: number, spins: number): number =>
  newIn(money, round, spins) + (money.mode === "new" ? 0 : own);
/** How much of a bet comes out of their own money: the new money goes first. */
export const costs = (money: Money, bet: number, round: number, spins: number): number =>
  money.mode === "new" ? 0 : Math.max(0, bet - newIn(money, round, spins));

/**
 * The chips that make this amount, the biggest first, and at most so many: then the smallest ones are left out. What is
 * less than the smallest chip becomes one chip of what is left.
 */
export function chipsOf(amount: number, least: number, most = 99): number[] {
  const values = CHIPS.filter((c) => c >= least).reverse();
  /** Whether this can still be made. With chips of 10 and 25 that is everything but 5 and 15. */
  const good = (rest: number) => {
    if (rest === 0 || rest % least === 0) return true;
    // One of 25 makes it even again.
    const odd = CHIPS.find((c) => c > least && c % least !== 0);
    return odd !== undefined && rest >= odd;
  };
  const chips: number[] = [];
  let left = amount;
  for (const value of values) {
    while (left >= value && (good(left - value) || !good(left))) {
      chips.push(value);
      left -= value;
    }
  }
  if (left > 0) chips.push(left);
  return chips.slice(0, most);
}

/** Your stack is at most so many chips high, and that of somebody else. With more it becomes bigger chips. */
const [HIGH, LOW] = [8, 4] as const;
/** The chips of a stack, from the cloth up. `taps`: what you put there, one after the other. Null: it is of somebody else. */
export function pileOf(much: number, least: number, taps: readonly number[] | null): number[] {
  if (!taps) return chipsOf(much, least, LOW);
  const tapped = taps.flatMap((one) => chipsOf(one, least));
  const right = tapped.reduce((a, b) => a + b, 0) === much;
  return right && tapped.length <= HIGH ? tapped : chipsOf(much, least, HIGH);
}
