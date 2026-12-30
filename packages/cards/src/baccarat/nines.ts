/**
 * Nine cards in a square of three by three. Every row and column is a hand against one bank, and what is higher wins.
 * How good a place is for a card, also when you only know its edges. Pure.
 */
import { digit, ENDS, KINDS, type May, often, worth } from "./count";

/** The places are numbered as you read them. First the rows, and then the columns. */
export const LINES: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
];
export const CELLS = 9;
/** What lies in every place: a card, or null. */
export type Square = readonly (number | null)[];

const cardsOn = (square: Square, line: readonly number[]): number[] =>
  line.flatMap((cell) => square[cell] ?? []);
/** How many cards lie on every line, and what they are together. */
export const linesOf = (square: Square): { cards: number; total: number }[] =>
  LINES.map((line) => {
    const cards = cardsOn(square, line);
    return { cards: cards.length, total: digit(cards) };
  });
/** So many lines are higher than the bank. */
export const winsOf = (square: Square, bank: number): number =>
  linesOf(square).filter(({ cards, total }) => cards === 3 && total > bank).length;

/** How often a line wins that has so many cards and this number, when what comes next is luck. */
const HOPE: readonly (readonly number[])[] = (() => {
  const full = ENDS.map((_, total) => ENDS.slice(0, total).reduce((sum, part) => sum + part, 0));
  const all = [full];
  for (let cards = 2; cards >= 0; cards--) {
    const next = all[0] ?? [];
    all.unshift(
      ENDS.map((_, total) =>
        KINDS.reduce(
          (sum, kind) => sum + (often(kind) / 13) * (next[(total + worth(kind)) % 10] ?? 0),
          0,
        ),
      ),
    );
  }
  return all;
})();

/** So many more lines you may hope for with this card in that place. */
export function gainOf(square: Square, cell: number, may: May): number {
  const all = may.reduce((sum, kind) => sum + often(kind), 0);
  let gain = 0;
  for (const line of LINES) {
    if (!line.includes(cell)) continue;
    const cards = cardsOn(square, line);
    const total = digit(cards);
    const then = may.reduce(
      (sum, kind) =>
        sum + (often(kind) / all) * (HOPE[cards.length + 1]?.[(total + worth(kind)) % 10] ?? 0),
      0,
    );
    gain += then - (HOPE[cards.length]?.[total] ?? 0);
  }
  return gain;
}
export const freeCells = (square: Square): number[] =>
  Array.from({ length: CELLS }, (_, cell) => cell).filter(
    (cell) => (square[cell] ?? null) === null,
  );
/** Every free place with how good it is, from 0 (the worst of them) to 1 (the best). */
export function helpFor(square: Square, may: May): Map<number, number> {
  const gains = freeCells(square).map((cell): [number, number] => [
    cell,
    gainOf(square, cell, may),
  ]);
  const [low, high] = [Math.min(...gains.map(([, g]) => g)), Math.max(...gains.map(([, g]) => g))];
  // When they are all about as good, none of them has to shine.
  const wide = Math.max(0.001, high - low);
  const bright = Math.min(1, wide / 0.06);
  return new Map(gains.map(([cell, gain]) => [cell, bright * (1 - (high - gain) / wide)]));
}
/** What somebody lays who thinks. `luck`: from 0 to 1, for each place. `slips`: how much that counts, 0 for nobody better. */
export function bestCell(square: Square, may: May, slips: number, luck: () => number): number {
  let [best, at] = [Number.NEGATIVE_INFINITY, 0];
  for (const cell of freeCells(square)) {
    const good = gainOf(square, cell, may) + luck() * slips;
    if (good > best) [best, at] = [good, cell];
  }
  return at;
}
