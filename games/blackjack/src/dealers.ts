/**
 * The dealers that you meet in one evening, each with more chips than the one before and a rule of
 * their own. How often good players get past each of them is in `docs/blackjack/README.md`: a rule
 * that sounds hard can be a present, so measure it before you change one.
 */
import type { Rules } from "@games/cards";

export const LEVELS = ["easy", "normal", "hard"] as const;
export type Level = (typeof LEVELS)[number];

export interface Dealer {
  name: string;
  /** Their own rule, in a few words. Null: they play it straight. */
  rule: string | null;
  /**
   * The chips in their tray, for everybody who sits at the table. What counts is all banks together: to
   * get past all of them you have to win that much, whatever the steps in between are.
   */
  bank: Readonly<Record<Level, number>>;
  /** The most on one hand, before you double or split. */
  most: Readonly<Record<Level, number>>;
  /** What is different with them, whatever the table has chosen. */
  own: Partial<Rules>;
  /** How much better your odds are than those of a fair game, measured. Under 1 is worse. */
  odds: number;
}

/** The least on a hand. With less than that you may put in all you have. */
export const LEAST = 5;

const three = (easy: number, normal: number, hard: number) => ({ easy, normal, hard });
export const DEALERS: readonly Dealer[] = [
  {
    name: "Ruth",
    rule: null,
    ...{ bank: three(50, 100, 200), most: three(50, 50, 100) },
    ...{ own: {}, odds: 0.85 },
  },
  {
    // Goes over 21 a lot more often, and then all of you win.
    name: "Stella",
    rule: "I go on until I have 18",
    ...{ bank: three(150, 400, 1000), most: three(50, 100, 250) },
    ...{ own: { stands: 18 }, odds: 1.75 },
  },
  {
    name: "Otto",
    rule: "Five cards win",
    ...{ bank: three(300, 1000, 3000), most: three(100, 250, 750) },
    ...{ own: { many: 5 }, odds: 1.15 },
  },
  {
    name: "Vera",
    rule: "Both my cards lie open, but a draw is mine",
    ...{ bank: three(600, 2500, 7500), most: three(200, 750, 2000) },
    ...{ own: { open: true, draws: false }, odds: 1.15 },
  },
  {
    // The hardest one by far: about one hand in twelve is a draw.
    name: "Bruno",
    rule: "A draw is mine",
    ...{ bank: three(1000, 4000, 15000), most: three(300, 1500, 5000) },
    ...{ own: { draws: false }, odds: 0.55 },
  },
];
