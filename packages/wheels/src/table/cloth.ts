/**
 * The cloth of a roulette table, as real ones are: the zero at the wheel, three numbers in a row, the dozens and the even
 * bets beside them. Where every field is, in centimetres, and where chips lie on it. The middle is at 0, 0. There are two
 * of them: for a picture that is high, and for one that is low. Pure.
 */
import type { Point } from "@games/stage";
import { BLACK, COLUMNS, DOZENS, EVEN, FIELDS, HIGH, LOW, ODD, RED } from "../roulette/bets";
import { OUT } from "../roulette/bowl";

/** How wide the columns are, and how high a row. On a small phone that is still 80 by 38 dots for a number. */
const [SIDE, WIDE, ROW] = [8.8, 16, 7] as const;
/** Between the cloth and the wheel. */
const GAP = 9;
/** What is printed on a number of the high cloth stands a bit to the left, so your chips do not lie on it. */
export const ASIDE = -1.3;

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
interface Flat {
  x: number;
  z: number;
}
/** Where your stack stands on a field, and the places for the stacks of others. */
export interface Places {
  own: Flat;
  others: readonly Flat[];
}
export interface ClothPlan {
  boxes: readonly Box[];
  places: readonly Places[];
  /** How big your own chips are: there is an amount on them. And those of others, so they fit beside yours. */
  sizes: { own: number; others: number };
  /** How far the cloth goes from its middle. */
  x: number;
  z: number;
  /** The middle of the wheel. */
  wheel: Point;
  /** Where your own chips come from: your side of the table. And those of somebody else, all around it. */
  hand: Flat;
  handOf(seat: number): Flat;
  /** Where a chip goes that is lost: to the wheel. */
  away(from: Flat): Flat;
}

const box = (x0: number, z0: number, wide: number, deep: number): Box => ({
  ...{ x0, x1: x0 + wide, z0, z1: z0 + deep },
});
/** The even bets from the zero to you, as on every table. */
const SIMPLE = [LOW, EVEN, RED, BLACK, ODD, HIGH] as const;
/** Fields that are deeper than wide have their words along them on the high cloth. */
export const isTall = ({ x0, x1, z0, z1 }: Box): boolean => z1 - z0 > x1 - x0;

const [HALF, LONG] = [SIDE + WIDE * 1.5, ROW * 7] as const;

function highBoxes(): Box[] {
  const [left, far] = [-HALF, -LONG];
  const numbers = left + 2 * SIDE;
  return FIELDS.map((_, field) => {
    if (field === 0) return box(numbers, far, WIDE * 3, ROW);
    if (field <= 36) {
      const [row, column] = [Math.floor((field - 1) / 3), (field - 1) % 3];
      return box(numbers + column * WIDE, far + ROW * (1 + row), WIDE, ROW);
    }
    const column = (COLUMNS as readonly number[]).indexOf(field);
    if (column >= 0) return box(numbers + column * WIDE, far + ROW * 13, WIDE, ROW);
    const dozen = (DOZENS as readonly number[]).indexOf(field);
    if (dozen >= 0) return box(left + SIDE, far + ROW * (1 + dozen * 4), SIDE, ROW * 4);
    const simple = (SIMPLE as readonly number[]).indexOf(field);
    return box(left, far + ROW * (1 + simple * 2), SIDE, ROW * 2);
  });
}
function highPlaces(own: Box, field: number): Places {
  const [x, z] = [(own.x0 + own.x1) / 2, (own.z0 + own.z1) / 2];
  if (isTall(own)) {
    // Yours below the word, and theirs in two rows along the far end.
    const others = [-1.95, 1.95].flatMap((dx) =>
      [0, 1].map((k) => ({ x: x + dx, z: own.z0 + 2 + k * 2.6 })),
    );
    return { own: { x, z: own.z1 - 3.1 }, others };
  }
  // The number stays free: yours to the right of it, theirs along the edges, the first ones far from it.
  const rows = [own.z0 + 1.5, own.z1 - 1.5];
  const others = rows.flatMap((dz) => [-6.65, -4.3].map((dx) => ({ x: x + dx, z: dz })));
  return { own: { x: x + (field === 0 ? 7 : 5.1), z }, others };
}
/** As somebody sees it who stands at the end of the table: for a phone that it can fill. */
export const HIGH_CLOTH: ClothPlan = (() => {
  const boxes = highBoxes();
  return {
    ...{ boxes, places: boxes.map(highPlaces), x: HALF, z: LONG },
    sizes: { own: 1.5, others: 0.62 },
    wheel: [0, 0, -(LONG + GAP + OUT)],
    hand: { x: -22, z: 66 },
    handOf: (seat) => ({ x: seat % 2 === 0 ? -46 : 46, z: -40 + ((seat * 17) % 84) }),
    away: ({ x }) => ({ x: x * 0.3, z: -72 }),
  };
})();

function lowPlaces(own: Box, field: number): Places {
  const { x0, x1, z0, z1 } = own;
  const x = (x0 + x1) / 2;
  if (isTall(own)) {
    // What is printed is at the far end, yours lie close to you, and theirs side by side in between.
    const z = field === 0 ? -8 : z0 + 8.1;
    const others = [-1.74, 1.74].map((dx) => ({ x: x + dx, z }));
    return { own: { x, z: field === 0 ? 7 : z1 - 3.1 }, others };
  }
  // The word along the far side, and below it theirs on the left and yours on the right.
  const others = [x0 + 2, x0 + 5.5].map((left) => ({ x: left, z: z1 - 2 }));
  return { own: { x: x1 - 3, z: z1 - 2.95 }, others };
}
/** The same table from its long side, where the seats are: for a picture that is wider than high. The wheel is on the left. */
export const LOW_CLOTH: ClothPlan = (() => {
  const boxes = HIGH_CLOTH.boxes.map(({ x0, x1, z0, z1 }) => box(z0, -x1, z1 - z0, x1 - x0));
  return {
    ...{ boxes, places: boxes.map(lowPlaces), x: LONG, z: HALF },
    // It is a small picture, so theirs are as big as fits.
    sizes: { own: 1.5, others: 0.88 },
    wheel: [-(LONG + GAP + OUT), 0, 0],
    hand: { x: 0, z: 46 },
    handOf: (seat) => ({ x: -40 + ((seat * 17) % 84), z: seat % 2 === 0 ? -46 : 46 }),
    away: ({ z }) => ({ x: -72, z: z * 0.3 }),
  };
})();
