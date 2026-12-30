/**
 * What is printed on the cloth, for each way to play: where every field is, in centimetres, and where chips lie on it.
 * The middle of the table is at 0, 0, and z comes to you. Pure.
 */
import { BOXES, FIELDS, FIRST, ONCE, SEVEN } from "./odds";

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
const box = (x0: number, z0: number, wide: number, deep: number): Box => ({
  ...{ x0, x1: x0 + wide, z0, z1: z0 + deep },
});
/** Half of what is printed. The cloth is a bit wider. */
const HALF = 10;
const WIDE = HALF * 2;

/** number: the bets, by their field. The six boxes at the back, as on every craps table. */
export const BETS: readonly Box[] = Array.from({ length: FIELDS }, (_, field) => {
  if (field === FIRST) return box(-HALF, 4.7, WIDE, 4.4);
  if (field === SEVEN) return box(-HALF, -8.1, WIDE, 4.4);
  if (field === ONCE) return box(-HALF, -3.1, WIDE, 7.2);
  const each = WIDE / BOXES.length;
  return box(-HALF + (field - 3) * each, -15.6, each, 6.9);
});

/** jump: five steps of the ladder, the 7, and the place where all who are still on stand. */
export const STEPS: readonly (readonly [low: number, high: number])[] = [
  ...([
    [2, 12],
    [3, 11],
    [4, 10],
    [5, 9],
    [6, 8],
  ] as const),
];
export const LADDER: readonly Box[] = STEPS.map((_, k) =>
  box(-HALF + (k * WIDE) / 5, -15.6, WIDE / 5, 6.2),
);
export const GONE: Box = box(-HALF, -8.9, WIDE, 3.4);
export const ON: Box = box(-HALF, -4.9, WIDE, 14);

/** board: the six boxes, big, and a ring for every turn. */
export const LIGHTS: readonly Box[] = BOXES.map((_, k) =>
  box(-HALF + ((k % 3) * WIDE) / 3, -15.6 + Math.floor(k / 3) * 8.2, WIDE / 3, 8.2),
);
export const ringAt = (turn: number, turns: number): { x: number; z: number } => ({
  x: (turn - (turns - 1) / 2) * 3.7,
  z: 5.6,
});

/** A chip on the cloth is flat, so the dice roll over it. Yours is big, with what it is worth on it. */
export const CHIP = { radius: 1, thick: 0.16 } as const;
export const [MINE, THEIRS] = [1.32, 0.6] as const;

export interface Spot {
  x: number;
  /** Chips that lie over each other are a bit higher every time. */
  y: number;
  z: number;
  size: number;
}
/** Where your chip lies on a bet, and the chip of the nth other one of so many. What is printed stays free. */
export function betSpot(field: number, own: boolean, nth = 0, many = 1): Spot {
  const { x0, x1, z0, z1 } = BETS[field] as Box;
  const tall = field > ONCE;
  if (own) {
    return tall
      ? { x: (x0 + x1) / 2, y: 0, z: z1 - 1.6, size: MINE }
      : { x: x1 - 1.75, y: 0, z: (z0 + z1) / 2, size: MINE };
  }
  // In a row along the edge at the back. When there are many they lie over each other.
  const [from, to] = [x0 + 0.8, tall ? x1 - 0.8 : x1 - 3.9];
  const step = Math.min(1.32, (to - from) / Math.max(1, many - 1));
  const y = step < THEIRS * 2 ? nth * 0.03 : 0;
  return { x: from + nth * step, y, z: z0 + 0.78, size: THEIRS };
}
/** Where somebody stands who is still on: you in the middle at the front, and the others in rows behind you. */
export function onSpot(own: boolean, nth: number, many: number): Spot {
  if (own) return { x: 0, y: 0, z: ON.z1 - 2.1, size: 1.75 };
  const wide = 7;
  const [row, column] = [Math.floor(nth / wide), nth % wide];
  const inRow = Math.min(wide, many - row * wide);
  return { x: (column - (inRow - 1) / 2) * 2.7, y: 0, z: ON.z0 + 3.6 + row * 2.4, size: 1.05 };
}
/** Where the marker with ON stands: at the back of the box of the number. */
export function puckAt(point: number): { x: number; z: number } {
  const own = BETS[3 + (BOXES as readonly number[]).indexOf(point)] as Box;
  return { x: (own.x0 + own.x1) / 2, z: own.z0 + 1.45 };
}
