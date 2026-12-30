/**
 * How one bonk feels. All of it is numbers, so it can be compared. The hammer may take about 50 ms: with the time that a screen
 * needs, the picture is then still within the 85 ms in which people call a tap and its answer one moment.
 */
import type { Voice } from "./sound";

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
  /** What you hear, and how loud. */
  sound: Readonly<Partial<Record<Voice, number>>>;
}

const feel = (
  [swing, stop, squash, spring, shake, stars]: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
  ],
  sound: Feel["sound"],
): Feel => ({ swing, stop, squash, spring, shake, stars, sound });

/** The rubber one is in the middle, and the one that the owner chose to begin with. */
export const RUBBER = feel([0.055, 0.075, 0.42, 1.25, 0.6, 5], {
  thud: 0.5,
  bonk: 0.8,
  boing: 0.24,
});
export const SQUEAKY = feel([0.045, 0.05, 0.5, 0.6, 0.35, 4], {
  thud: 0.32,
  bonk: 0.3,
  squeak: 0.42,
});
export const HEAVY = feel([0.07, 0.125, 0.3, 0.35, 1.5, 8], { thud: 0.95, bonk: 0.6 });
/** Metal: it stops at once, and it rings. */
export const METAL = feel([0.055, 0.09, 0.4, 0.5, 1, 6], { thud: 0.45, clang: 0.6 });
export const CRUST = feel([0.05, 0.06, 0.5, 0.3, 0.5, 5], { thud: 0.5, crunch: 0.6 });
export const WET = feel([0.05, 0.07, 0.46, 1.6, 0.5, 5], { thud: 0.35, slap: 0.75 });
export const WOOD = feel([0.05, 0.07, 0.44, 0.4, 0.7, 5], { thud: 0.4, knock: 0.8 });
export const DOUGH = feel([0.055, 0.095, 0.36, 1.5, 0.4, 6], { thud: 0.6, bonk: 0.45, boing: 0.3 });
export const PUNCH = feel([0.045, 0.11, 0.32, 1.9, 1.2, 7], { thud: 0.85, slap: 0.35, boing: 0.3 });
export const QUACK = feel([0.05, 0.06, 0.48, 1, 0.4, 5], { thud: 0.35, quack: 0.6 });
export const GOLD = feel([0.06, 0.11, 0.34, 0.6, 1.2, 10], { thud: 0.6, bonk: 0.4, chime: 0.5 });
