/**
 * How one bonk feels. All of it is numbers, so it can be compared. The hammer may take about 50 ms: with the time that a screen
 * needs, the picture is then still within the 85 ms in which people call a tap and its answer one moment.
 */
export interface Feel {
  /** Seconds in which the hammer comes down. */
  swing: number;
  /** Seconds that hammer and head stand still at the hit. */
  stop: number;
  /** How high the head still is under the hammer: 1 is as before. */
  squash: number;
  /** How much the hammer and the head spring back: 0 is not. */
  spring: number;
  /** Centimetres that the picture jumps. */
  shake: number;
  /** Stars for an ordinary bonk. */
  stars: number;
  /** The cap flies up. */
  cap: boolean;
  /** How loud each sound is in it. */
  sound: { thud: number; bonk: number; squeak: number; boing: number };
}

/** A squeaking toy, a rubber mallet and a sledgehammer. */
export const FEELS = {
  squeaky: {
    ...{ swing: 0.045, stop: 0.05, squash: 0.5, spring: 0.6, shake: 0.35, stars: 4, cap: true },
    sound: { thud: 0.35, bonk: 0.35, squeak: 0.8, boing: 0 },
  },
  rubber: {
    ...{ swing: 0.055, stop: 0.075, squash: 0.42, spring: 1.25, shake: 0.6, stars: 5, cap: true },
    sound: { thud: 0.5, bonk: 0.9, squeak: 0, boing: 0.55 },
  },
  heavy: {
    ...{ swing: 0.07, stop: 0.125, squash: 0.3, spring: 0.35, shake: 1.5, stars: 8, cap: true },
    sound: { thud: 1, bonk: 0.7, squeak: 0, boing: 0 },
  },
} as const satisfies Record<string, Feel>;
export type FeelName = keyof typeof FEELS;
