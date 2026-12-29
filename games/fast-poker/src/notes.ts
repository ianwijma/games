/**
 * What is written down in an evening, for everybody at the table: how the chips went up and down, and
 * who did what. Some of it is a secret until the evening is over: who lied, and how often. Pure.
 */
import {
  alive,
  chanceToWin,
  type Dice,
  handWorth,
  type PokerChoice,
  type PokerTable,
  pokerSeat,
} from "@games/cards/poker";

/** Something that happened in one hand. */
export interface Peak {
  much: number;
  /** In which hand it was. */
  hand: number;
}
export interface Hand {
  /** From 0, a high card, to 8, a straight flush. */
  kind: number;
  score: number;
  /** The five cards that make it. */
  best: number[];
}
/** What only comes out when the evening is over. */
export interface Secrets {
  /** They doubled with cards that were worth little. */
  lies: number;
  /** And everybody else went. */
  worked: number;
  /** And somebody with better cards stayed. */
  caught: number;
  /** The best hand they ever had, also when nobody saw it. */
  top: Hand | null;
}
export interface Notes {
  /** They got cards in so many hands, and won so many. */
  hands: number;
  won: number;
  /** So many times it came to showing the cards, and so many of those they won. */
  shown: number;
  shownWon: number;
  doubles: number;
  follows: number;
  outs: number;
  /** They went before there was one card on the table. */
  early: number;
  /** The most they won and lost in one hand. */
  best: Peak | null;
  worst: Peak | null;
  /** What they have more or less than what they began with, after every hand. The newest one last. */
  line: number[];
  /** Null in what others see, for as long as the evening lasts. */
  secrets: Secrets | null;
}

/** What somebody did in the hand that is going on. It never leaves this device before the hand is over. */
export interface Tally {
  doubles: number;
  follows: number;
  lied: boolean;
  /** How many cards lay on the table when they went. Null: they did not. */
  went: number | null;
}

/** A line does not get longer than this: a very long evening forgets how it began. */
export const LONGEST = 200;
/** Doubling with less than this chance against one other is a lie. */
const LIE = 0.42;

export const freshNotes = (): Notes => ({
  ...{ hands: 0, won: 0, shown: 0, shownWon: 0, doubles: 0, follows: 0, outs: 0, early: 0 },
  ...{ best: null, worst: null, line: [] },
  secrets: { lies: 0, worked: 0, caught: 0, top: null },
});
export const freshTally = (): Tally => ({ doubles: 0, follows: 0, lied: false, went: null });

/** They are about to put this under their cup. */
export function tallies(
  table: PokerTable,
  seat: number,
  choice: PokerChoice,
  tally: Tally,
  dice: Dice,
): void {
  if (choice === "out") tally.went = table.board.length;
  else if (table.phase === "follow") tally.follows++;
  else if (choice === "double") {
    tally.doubles++;
    const cards = pokerSeat(table, seat)?.cards ?? [];
    if (chanceToWin(cards, table.board, 1, dice, 60) < LIE) tally.lied = true;
  }
}

/** A hand is over: `won` is what they have more than before it, and `now` more than at the beginning. */
export function writes(
  table: PokerTable,
  seat: number,
  notes: Notes,
  tally: Tally,
  now: number,
): void {
  notes.line.push(now);
  if (notes.line.length > LONGEST) notes.line.shift();
  const own = pokerSeat(table, seat);
  if (!own?.plays) return;
  const still = alive(table);
  const won = own.got - own.put;
  notes.hands++;
  notes.doubles += tally.doubles;
  notes.follows += tally.follows;
  if (tally.went !== null) {
    notes.outs++;
    if (tally.went === 0) notes.early++;
  }
  const { hand } = table;
  if (own.got > 0) notes.won++;
  if (won > (notes.best?.much ?? 0)) notes.best = { much: won, hand };
  if (won < -(notes.worst?.much ?? 0)) notes.worst = { much: -won, hand };
  const showed = !own.out && still.length > 1;
  if (showed) {
    notes.shown++;
    if (own.got > 0) notes.shownWon++;
  }
  const { secrets } = notes;
  if (!secrets) return;
  if (tally.lied) {
    secrets.lies++;
    if (still.length === 1 && !own.out) secrets.worked++;
    else if (own.got === 0) secrets.caught++;
  }
  // Two cards alone are not a hand yet.
  if (table.board.length < 3) return;
  const { kind, score, best } = handWorth([...own.cards, ...table.board]);
  if (score > (secrets.top?.score ?? -1)) secrets.top = { kind, score, best };
}
