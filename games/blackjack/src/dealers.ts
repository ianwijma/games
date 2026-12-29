/**
 * The dealers that you meet in one evening, each with more chips than the one before and a rule of
 * their own. How often good players get past each of them is in `docs/blackjack/README.md`: a rule
 * that sounds hard can be a present, so measure it before you change one.
 */
import { RULES, type Rules } from "@games/cards";

export interface Dealer {
  name: string;
  /** Their own rule, in a few words. Null: they play it straight. */
  rule: string | null;
  /** The chips in their tray, for everybody who sits at the table. */
  bank: number;
  /** The most on one hand, before you double or split. */
  most: number;
  rules: Rules;
}

/** What everybody begins with. */
export const PURSE = 200;
/** The least on a hand. With less than that you may put in all you have. */
export const LEAST = 5;

export const DEALERS: readonly Dealer[] = [
  {
    name: "Ruth",
    rule: null,
    ...{ bank: 100, most: 50, rules: RULES },
  },
  {
    // Goes over 21 a lot more often, and then all of you win.
    name: "Stella",
    rule: "I go on until I have 18",
    ...{ bank: 400, most: 100, rules: { ...RULES, stands: 18 } },
  },
  {
    name: "Otto",
    rule: "Five cards win",
    ...{ bank: 1000, most: 250, rules: { ...RULES, many: 5 } },
  },
  {
    name: "Vera",
    rule: "Both my cards lie open, but a draw is mine",
    ...{ bank: 2500, most: 750, rules: { ...RULES, open: true, draws: false } },
  },
  {
    // The hardest one by far: about one hand in twelve is a draw.
    name: "Bruno",
    rule: "A draw is mine",
    ...{ bank: 4000, most: 1500, rules: { ...RULES, draws: false } },
  },
];
