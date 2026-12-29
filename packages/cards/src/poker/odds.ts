/**
 * How often everybody wins, by what somebody can know: their own cards, and what lies open. Whoever still
 * hides their cards may have any two. It is a lot to count for a phone, so it goes in small pieces. Pure.
 */
import type { Dice } from "../cards";
import { handWorth } from "./ranks";

/** With so many cards still to come, or less, every way it can go on is counted. */
const COUNTED = 2;
/** Else it tries so many of them: mostly less than 2 in 100 beside the truth. */
const TRIES = 2400;

export interface Odds {
  /** Works on for so many ways it can go on. True: there is nothing left to do. */
  more(ways: number): boolean;
  /** How often each of them wins, in hundreds, in the order of the hands. A draw is shared. */
  often(): number[];
}

/**
 * `hands`: of everybody who still plays, and null where nobody can see them. `gone`: other cards that lie
 * open, but do not play any more.
 */
export function openOdds(
  hands: readonly (readonly number[] | null)[],
  board: readonly number[],
  dice: Dice,
  gone: readonly number[] = [],
): Odds {
  const known = new Set([...hands.flatMap((h) => h ?? []), ...board, ...gone]);
  const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.has(c));
  const come = 5 - board.length;
  const hidden = hands.filter((h) => h === null).length;
  const won = hands.map(() => 0);
  let done = 0;

  const count = (cards: readonly number[], theirs: readonly number[]) => {
    let next = 0;
    const scores = hands.map((own) => {
      const two = own ?? [theirs[next++] as number, theirs[next++] as number];
      return handWorth([...two, ...board, ...cards]).score;
    });
    const best = Math.max(...scores);
    const many = scores.filter((s) => s === best).length;
    for (const [k, s] of scores.entries()) if (s === best) won[k] = (won[k] ?? 0) + 1 / many;
    done++;
  };

  let step: () => void;
  let all = TRIES;
  if (hidden === 0 && come <= COUNTED) {
    // The two cards that come, as places in what is left: the second one always after the first.
    let [a, b] = [0, 1];
    all = come === 0 ? 1 : come === 1 ? rest.length : (rest.length * (rest.length - 1)) / 2;
    step = () => {
      if (come < 2) return count(come === 0 ? [] : [rest[a++] as number], []);
      count([rest[a] as number, rest[b] as number], []);
      if (++b < rest.length) return;
      a++;
      b = a + 1;
    };
  } else {
    const need = come + hidden * 2;
    step = () => {
      // Only as many as we need of them are shuffled.
      for (let k = 0; k < need; k++) {
        const other = k + dice.int(rest.length - k);
        [rest[k], rest[other]] = [rest[other] as number, rest[k] as number];
      }
      count(rest.slice(0, come), rest.slice(come, need));
    };
  }
  return {
    more(ways) {
      for (let k = 0; k < ways && done < all; k++) step();
      return done >= all;
    },
    often: () => won.map((w) => (done === 0 ? 0 : (100 * w) / done)),
  };
}
