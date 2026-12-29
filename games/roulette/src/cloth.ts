/**
 * The cloth of a roulette table, as real ones are: the zero at the wheel, three numbers in a row, the dozens and the even
 * bets beside them. Where every field is, in centimetres, and where chips lie on it. The middle is at 0, 0. Pure.
 */
import { BLACK, COLUMNS, DOZENS, EVEN, FIELDS, HIGH, LOW, ODD, RED } from "@games/wheels";

/** How wide the columns are, and how high a row. On a small phone that is still 80 by 38 dots for a number. */
const [SIDE, WIDE, ROW] = [8.8, 16, 7] as const;
export const CLOTH = { x: SIDE + WIDE * 1.5, z: ROW * 7 } as const;
const LEFT = -CLOTH.x;
const FAR = -CLOTH.z;
const NUMBERS = LEFT + 2 * SIDE;

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
const box = (x0: number, z0: number, wide: number, deep: number): Box => ({
  ...{ x0, x1: x0 + wide, z0, z1: z0 + deep },
});
/** The even bets from the zero to you, as on every table. */
const SIMPLE = [LOW, EVEN, RED, BLACK, ODD, HIGH] as const;

export const BOXES: readonly Box[] = FIELDS.map((_, field) => {
  if (field === 0) return box(NUMBERS, FAR, WIDE * 3, ROW);
  if (field <= 36) {
    const [row, column] = [Math.floor((field - 1) / 3), (field - 1) % 3];
    return box(NUMBERS + column * WIDE, FAR + ROW * (1 + row), WIDE, ROW);
  }
  const column = (COLUMNS as readonly number[]).indexOf(field);
  if (column >= 0) return box(NUMBERS + column * WIDE, FAR + ROW * 13, WIDE, ROW);
  const dozen = (DOZENS as readonly number[]).indexOf(field);
  if (dozen >= 0) return box(LEFT + SIDE, FAR + ROW * (1 + dozen * 4), SIDE, ROW * 4);
  const simple = (SIMPLE as readonly number[]).indexOf(field);
  return box(LEFT, FAR + ROW * (1 + simple * 2), SIDE, ROW * 2);
});
/** Fields beside the numbers have their words along them. */
export const isTall = (field: number): boolean => {
  const { x0, x1, z0, z1 } = BOXES[field] as Box;
  return z1 - z0 > x1 - x0;
};

/** Your own chips are big, with what they are worth on them. Those of others are small, so they fit beside yours. */
export const [BIG, SMALL] = [1.5, 0.62] as const;
/** What is printed on a number stands a bit to the left, so your chips do not lie on it. */
export const ASIDE = -1.3;
/** Where your stack stands on a field, and the places for the stacks of others. */
export interface Places {
  own: { x: number; z: number };
  others: readonly { x: number; z: number }[];
}
export const PLACES: readonly Places[] = BOXES.map((own, field) => {
  const [x, z] = [(own.x0 + own.x1) / 2, (own.z0 + own.z1) / 2];
  if (isTall(field)) {
    // Yours below the word, and theirs in two rows along the far end.
    const far = [-1.95, 1.95].flatMap((dx) =>
      [0, 1].map((k) => ({ x: x + dx, z: own.z0 + 2 + k * 2.6 })),
    );
    return { own: { x, z: own.z1 - 3.1 }, others: far };
  }
  // The number stays free: yours to the right of it, theirs along the edges, the first ones far from it.
  const rows = [own.z0 + 1.5, own.z1 - 1.5];
  const others = rows.flatMap((dz) => [-6.65, -4.3].map((dx) => ({ x: x + dx, z: dz })));
  return { own: { x: x + (field === 0 ? 7 : 5.1), z }, others };
});
