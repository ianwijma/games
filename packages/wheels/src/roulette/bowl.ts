/**
 * The wheel as it is made: the order of the numbers, and its sizes in centimetres. The ball bounces on
 * exactly this, and it is drawn from the same numbers. Pure.
 */

/** The order of the numbers on a wheel with one zero, clockwise. */
export const WHEEL = [
  ...[0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10],
  ...[5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26],
] as const;
export const POCKETS = WHEEL.length;

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export type Sign = "red" | "black" | "green";
export const signOf = (n: number): Sign => (n === 0 ? "green" : REDS.has(n) ? "red" : "black");
/** The pocket that a number has. */
export const pocketOf = (n: number): number => (WHEEL as readonly number[]).indexOf(n);

/** The radius of the ball. */
export const BALL = 1;
/** How far the wood of the bowl goes out. */
export const OUT = 47;

/** What the ball hits, and so what you hear. */
export type Stuff = "wood" | "ring" | "pocket" | "fret" | "pin";

/** A part of the wheel, seen from the side: a line that goes round. `[how far from the middle, how high]`. */
export interface Ring {
  from: readonly [number, number];
  to: readonly [number, number];
  stuff: Stuff;
  /** It turns with the numbers. */
  turns: boolean;
}
/** From the outside to the middle. */
export const RINGS = {
  wall: { from: [41, 11], to: [41, 6.9], stuff: "wood", turns: false },
  slope: { from: [41, 6.9], to: [29, 2.3], stuff: "wood", turns: false },
  numbers: { from: [29, 2.2], to: [23.7, 1.1], stuff: "ring", turns: true },
  edge: { from: [23.7, 1.1], to: [23.5, 0], stuff: "ring", turns: true },
  floor: { from: [23.5, 0], to: [18.6, 0.14], stuff: "pocket", turns: true },
  cone: { from: [18.6, 0.14], to: [5, 5.2], stuff: "ring", turns: true },
  tower: { from: [5, 5.2], to: [4, 12], stuff: "pin", turns: true },
} as const satisfies Record<string, Ring>;

/** The walls between the pockets. `thick`: half of it, and as round as that on top. */
export const FRETS = { from: 18.6, to: 23.6, high: 0.6, thick: 0.12 } as const;

/**
 * Eight pins of brass on the slope, that knock the ball off its way. One points to the middle, the next one
 * lies across, and so on. `long`: half of it.
 */
export const PINS = { many: 8, at: 34.6, long: 1.9, thick: 0.62, sunk: 0.18 } as const;
