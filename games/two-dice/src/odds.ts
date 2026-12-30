/**
 * What two dice are worth: the bets on the cloth, and how much your money grows. Every one of them is exactly fair: a
 * dollar on it brings back a dollar, on average. The house keeps nothing. Pure.
 */

/** In how many of the 36 ways two dice are this together. */
export const waysOf = (sum: number): number => 6 - Math.abs(7 - sum);

/** The numbers with a box on every craps table. Only these can be the number. */
export const BOXES = [4, 5, 6, 8, 9, 10] as const;
export type BoxNumber = (typeof BOXES)[number];
export const isBox = (sum: number): boolean => (BOXES as readonly number[]).includes(sum);

/** The fields of the cloth: the number first, the 7 first, this throw, and then the six boxes. */
export const [FIRST, SEVEN, ONCE] = [0, 1, 2] as const;
export const boxField = (number: number): number =>
  3 + (BOXES as readonly number[]).indexOf(number);
/** The number of a box, or null for another field. */
export const boxOf = (field: number): number | null => BOXES[field - 3] ?? null;
export const FIELDS = 3 + BOXES.length;

/** So many dollars on a field. */
export type Stake = [field: number, much: number];
/** The smallest chip: a tenth of what is new. Everything that is paid is then a whole number of dollars. */
export const smallest = (each: number): number => each / 10;
/** With one chip on the 7 you win one chip, so there you put down more: it comes more often than the number. */
export const unitOf = (field: number, point: number, chip: number): number =>
  field === SEVEN ? (chip * 6) / waysOf(point) : chip;
/** Can a chip go there? The box of the number itself is the same as `FIRST`. */
export const isOpen = (field: number, point: number): boolean =>
  field >= 0 && field < FIELDS && boxOf(field) !== point;
/** What a field wins for every dollar, besides that dollar. This throw: what it mostly wins. */
export const paysOf = (field: number, point: number): number => {
  if (field === SEVEN) return waysOf(point) / 6;
  if (field === ONCE) return 1;
  return 6 / waysOf(boxOf(field) ?? point);
};

export interface Landed {
  sum: number;
  /** The number that they throw for. */
  point: number;
  /** It is the first throw after the bets. */
  first: boolean;
}
/** What a throw does with a bet: how many dollars it brings now, and whether it stays on the table. */
export function landsOn([field, much]: Stake, { sum, point, first }: Landed): [number, boolean] {
  if (field === ONCE) {
    if (!first) return [0, false];
    if (sum === 2 || sum === 12) return [much * 4, false];
    return [[3, 4, 9, 10, 11].includes(sum) ? much * 2 : 0, false];
  }
  const win = much * paysOf(field, point);
  if (sum === 7) return [field === SEVEN ? much + win : 0, false];
  if (sum === point) {
    if (field === FIRST) return [much + win, false];
    // It is over, so what lies on another box comes back.
    return [field === SEVEN ? 0 : much, false];
  }
  // A box pays every time that it comes, and the chips stay there for the next time.
  return [boxOf(field) === sum ? win : 0, true];
}

/** Jump off: so many times what you have you have after this number. All of them together make up for the 7. */
const GROWS: Readonly<Record<number, number>> = { 2: 1.75, 3: 1.5, 4: 1.2, 5: 1.1, 6: 1.05 };
export const growsBy = (sum: number): number => GROWS[Math.min(sum, 14 - sum)] ?? 0;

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
