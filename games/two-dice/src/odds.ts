/**
 * What two dice are worth. The bets, and how much your money grows, are shared with Crime or Die: `@games/tumble/craps`. Here is
 * what only this game has: chips that are a part of the new money, and the board that you fill together. Pure.
 */
import { BOXES, SEVEN, waysOf } from "@games/tumble/craps";

export {
  BOXES,
  type BoxNumber,
  boxField,
  boxOf,
  FIELDS,
  FIRST,
  growsBy,
  isBox,
  isOpen,
  type Landed,
  landsOn,
  ONCE,
  paysOf,
  SEVEN,
  type Stake,
  waysOf,
} from "@games/tumble/craps";

/** The smallest chip: a tenth of what is new. Everything that is paid is then a whole number of dollars. */
export const smallest = (each: number): number => each / 10;
/** With one chip on the 7 you win one chip, so there you put down more: it comes more often than the number. */
export const unitOf = (field: number, point: number, chip: number): number =>
  field === SEVEN ? (chip * 6) / waysOf(point) : chip;

/** Fill up: so many turns with the dice there are for one board. With the best play you win 40 of 100. */
export const BOARD_TURNS = 5;

const ALL = (1 << BOXES.length) - 1;
const maskOf = (boxes: readonly number[]) =>
  BOXES.reduce((mask, n, k) => (boxes.includes(n) ? mask | (1 << k) : mask), 0);
const known = new Map<number, number>();
/** How many of all these boards get full when they throw once more now, and always do what is best after that. */
function onward(kept: number, lit: number, left: number): number {
  // The turns are over.
  if (left < 0) return 0;
  const key = (left * (ALL + 1) + kept) * (ALL + 1) + lit;
  const was = known.get(key);
  if (was !== undefined) return was;
  // A 7 puts out what is lit, and then it is the turn of the next one.
  let [sum, ways] = [6 * onward(kept, 0, left - 1), 6];
  for (const [k, n] of BOXES.entries()) {
    const more = lit | (1 << k);
    if ((kept | lit) & (1 << k)) continue;
    const full = (kept | more) === ALL;
    const best = full ? 1 : Math.max(onward(kept, more, left), onward(kept | more, 0, left - 1));
    sum += waysOf(n) * best;
    ways += waysOf(n);
  }
  known.set(key, sum / ways);
  return sum / ways;
}
/** Fill up: how often a board gets full from here, for each of the two choices. `left`: turns after this one. */
export function fillsWith(
  kept: readonly number[],
  lit: readonly number[],
  left: number,
): { on: number; lock: number } {
  const [safe, fresh] = [maskOf(kept), maskOf(lit)];
  return { on: onward(safe, fresh, left), lock: onward(safe | fresh, 0, left - 1) };
}
