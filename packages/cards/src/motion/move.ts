/**
 * How things on a table move: every move is a function of time, so it looks the same at every speed
 * of a screen, on every device, and it can start in the middle. Centimetres and seconds. Pure.
 *
 * x is to the right, y up, and z to the player.
 */

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Turned on the table, in radians: to the left is more. */
  turn: number;
  /** Rolled over its long side: 0 is face up, pi is face down. */
  roll: number;
  /** Leaning, for a chip that has not come to rest: how far, and to which side. */
  lean: number;
  leans: number;
  /** How far a card is bent over its width, from edge to edge in radians. Up is more. */
  bend: number;
  /** A card that is picked up at the edge near you and turned over from there: 0 not yet, 1 done. */
  peel: number;
  /** 1 is a real card. */
  size: number;
}

/** Where something lies when it lies still. */
export interface Spot {
  x: number;
  z: number;
  /** What is under it: the table is 0. */
  y?: number;
  turn?: number;
  size?: number;
  faceDown?: boolean;
}

/**
 * Something that is heard. `pull`: a card leaves the shoe. `land`: it falls on the cloth. `turn`: it
 * is turned over there. `chip`: a chip on another one. `felt`: a chip on the cloth. `slide`: chips
 * are pushed over it. `sweep`: cards are taken away. `cup`: a brass cup is put down. `lift`: it goes up.
 */
export type Noise = "pull" | "land" | "turn" | "chip" | "felt" | "slide" | "sweep" | "cup" | "lift";
export interface Hit {
  what: Noise;
  /** Seconds after the beginning of the move. */
  after: number;
  /** 0 to 1. */
  loud: number;
  /** 1 is as it is, 2 is twice as high. */
  pitch?: number;
}

export interface Move {
  /** Seconds. After that it lies still as it was at the end. */
  lasts: number;
  /** When it lies where it has to be, apart from what still trembles. */
  there: number;
  /** Where it lies then: the next move begins there. */
  ends: Spot;
  at(seconds: number): Pose;
  hits: readonly Hit[];
}

export const { PI, abs, cos, exp, hypot, max, min, sin } = Math;
export const clamp = (v: number, lo = 0, hi = 1): number => min(hi, max(lo, v));
export const mix = (a: number, b: number, part: number): number => a + (b - a) * part;
export const smooth = (t: number): number => {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
};

/** The part of the way after this part of the time, for a push that lasts until `push` and then only friction. */
export function glide(t: number, push = 0.14): number {
  const u = clamp(t);
  if (u < push) return (u * u) / push;
  return push + 2 * (u - push) - (u - push) ** 2 / (1 - push);
}

/** Something that trembles and dies out: 1 at the start. */
export const tremble = (seconds: number, fades: number, beat: number): number =>
  seconds < 0 ? 0 : exp(-seconds / fades) * cos((2 * PI * seconds) / beat);

export const lie = ({ x, z, y = 0, turn = 0, size = 1, faceDown = false }: Spot): Pose => ({
  ...{ x, y, z, turn, size, roll: faceDown ? PI : 0 },
  ...{ lean: 0, leans: 0, bend: 0, peel: 0 },
});

/** Lies there from the beginning. */
export const still = (spot: Spot): Move => ({
  ...{ lasts: 0, there: 0, ends: spot, hits: [] },
  at: () => lie(spot),
});

/** The shortest way round. */
export const turnTo = (from: number, to: number): number => {
  const way = (((to - from) % (2 * PI)) + 3 * PI) % (2 * PI);
  return from + way - PI;
};

/** The same number for the same place in the list, from -1 to 1: no two cards lie exactly alike. */
export function quirk(n: number, which = 0): number {
  const v = sin(n * 127.1 + which * 311.7 + 74.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}
