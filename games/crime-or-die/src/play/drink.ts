/**
 * What a drink does to you (L2 of the feedback): you feel less of what hits you, and you do not go where you want to go. On
 * foot, behind a wheel and with a gun. Every one lasts a while, and with one too many you fall over. Pure.
 */

/** Seconds that one of them lasts, and the most that count at the same time. */
export const [LASTS, MOST] = [45, 3] as const;
/** Radians that one of them takes you off your way at most on foot, and which part of that for a car and for a gun. */
const [OFF, DRIVES, AIMS] = [0.2, 0.6, 0.25] as const;
/** What every one of them takes away of what hurts. */
const NUMB = 0.1;

/** How many of them somebody feels now. `sober`: when it is over. */
export const feels = (sober: number, now: number): number =>
  Math.min(MOST, Math.max(0, (sober - now) / LASTS));
/** One more: when it is over then. */
export const oneMore = (sober: number, now: number): number =>
  Math.min(now + MOST * LASTS, Math.max(sober, now) + LASTS);
/** With so many already, one more is too much. */
export const isTooMuch = (sober: number, now: number): boolean => feels(sober, now) > MOST - 0.4;

/** How far off they go now, in radians to the right. It comes and goes, and never the same twice. */
export const swayAt = (drinks: number, now: number): number =>
  drinks === 0
    ? 0
    : drinks * OFF * (0.65 * Math.sin(now * 1.3) + 0.35 * Math.sin(now * 2.33 + 1.3));
export const drivesOff = (sway: number): number => sway * DRIVES;
export const aimsOff = (sway: number): number => sway * AIMS;
/** Which part they still feel of what hurts. */
export const feltOf = (drinks: number): number => 1 - drinks * NUMB;
