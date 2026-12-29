/**
 * Somebody whom the computer plays. They see what anybody on that chair would see, and nothing else:
 * give them the view of their own seat. Everybody has habits, so you can learn to read them. Pure.
 */
import { type Dice, HIDDEN } from "../cards";
import { handWorth } from "./ranks";
import { alive, type PokerChoice, type PokerView, pokerSeat } from "./table";

export interface Habits {
  /** From -1 to 1: how gladly they put chips in. */
  brave: number;
  /** How often they double with nothing, from 0 to 1. */
  lies: number;
  /** From -1 to 1: how hard it is to chase them away. */
  stubborn: number;
  /** From 0 to 1: how badly they judge what their cards are worth. */
  dull?: number;
}
export const PLAIN: Habits = { brave: 0, lies: 0.09, stubborn: 0 };

/** The chance to have the best hand against so many others, whatever cards they have. */
export function chanceToWin(
  own: readonly number[],
  board: readonly number[],
  others: number,
  dice: Dice,
  tries = 120,
): number {
  const known = new Set([...own, ...board]);
  const rest = Array.from({ length: 52 }, (_, k) => k).filter((c) => !known.has(c));
  const need = 5 - board.length + others * 2;
  let sum = 0;
  for (let t = 0; t < tries; t++) {
    // Only as many as we need of them are shuffled.
    for (let k = 0; k < need; k++) {
      const other = k + dice.int(rest.length - k);
      [rest[k], rest[other]] = [rest[other] as number, rest[k] as number];
    }
    const all = [...board, ...rest.slice(others * 2, need)];
    const mine = handWorth([...own, ...all]).score;
    let [best, same] = [true, 1];
    for (let o = 0; o < others && best; o++) {
      const theirs = handWorth([...rest.slice(o * 2, o * 2 + 2), ...all]).score;
      if (theirs > mine) best = false;
      else if (theirs === mine) same++;
    }
    sum += best ? 1 / same : 0;
  }
  return sum / tries;
}

/** From this many times their fair share of the chances on they stay, and double. For every step. */
const STAYS = [0.86, 0.84, 0.8] as const;
const DOUBLES = [1.12, 1.3, 1.5] as const;
/** The same to follow somebody who doubled: that says that they have something. */
const FOLLOWS = [0.8, 0.95, 1.05] as const;

export function guestPicks(
  view: PokerView,
  seat: number,
  { brave, lies, stubborn, dull = 0 }: Habits,
  dice: Dice,
): PokerChoice {
  const own = pokerSeat(view, seat);
  if (!own || own.cards.length < 2 || own.cards.includes(HIDDEN)) return "out";
  const others = alive(view).length - 1;
  const { step, phase, board } = view;
  // Who judges badly sees something in every hand: a guess, and not what it is worth.
  const guess = 0.35 + (dice.int(1000) / 1000) * 1.5;
  // With many at the table every try is more work, so there are fewer.
  const tries = Math.max(60, Math.round(480 / (others + 1)));
  const real = chanceToWin(own.cards, board, others, dice, tries) * (others + 1);
  /** 1: as good as anybody. */
  const good = real * (1 - dull) + guess * dull;
  const roll = dice.int(1000) / 1000;
  // Habits have to be strong enough that somebody can learn them in an evening.
  if (phase === "follow") {
    return good > (FOLLOWS[step] ?? 1) * (1 - stubborn * 0.65) ? "stay" : "out";
  }
  // Who never lies does not double on a guess either.
  const sure = lies > 0 ? good : Math.min(good, real);
  if (sure > (DOUBLES[step] ?? 1.3) * (1 - brave * 0.22)) return "double";
  if (roll < lies) return "double";
  return good > (STAYS[step] ?? 0.85) * (1 - stubborn * 0.5 - brave * 0.15) ? "stay" : "out";
}
