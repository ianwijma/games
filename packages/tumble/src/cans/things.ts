/**
 * What stands on the shelf of a shooting stall, and what you throw and shoot with. The first can and the ball are
 * those of a real fair. Centimetre and gram. Pure.
 */

interface Can {
  can: true;
  wide: number;
  high: number;
  weight: number;
  hollow: boolean;
}
interface Wood {
  can: false;
  size: readonly [wide: number, high: number, deep: number];
  weight: number;
}
const can = (wide: number, high: number, weight: number, hollow = true): Can => ({
  ...{ can: true, wide, high, weight, hollow },
});
const wood = (wide: number, high: number, deep: number, weight: number): Wood => ({
  ...{ can: false, size: [wide, high, deep] as const, weight },
});

export const THINGS = {
  /** Of thick tin, wide and low: the can of a fair. */
  fair: can(10, 11.8, 145),
  /** A light one. */
  drink: can(6.6, 11.5, 15),
  /** Nobody ate what is in it yet. It says so. */
  full: can(10, 11.8, 700, false),
  short: wood(27, 1.8, 12, 300),
  plank: wood(40, 1.8, 12, 450),
  long: wood(62, 1.8, 12, 650),
  /** It stays where it is: what stands behind it is hard to hit. */
  crate: wood(14, 14, 13, 2600),
} as const satisfies Record<string, Can | Wood>;
export type ThingName = keyof typeof THINGS;

/** What tin and wood feel like. A little `rolls`, or a can rolls on for ever. */
export const TIN = { round: 0.3, grip: 0.35, bounce: 0.3, rolls: 0.012 } as const;
export const WOOD = { round: 0.12, grip: 0.4, bounce: 0.2, rolls: 0 } as const;

export interface Ball {
  radius: number;
  weight: number;
  grip: number;
  bounce: number;
  rolls: number;
  /** Centimetres a second. */
  speed: number;
}
/** Each does something of its own: `docs/uncanny/tools.md` has what was measured. */
export const BALLS = {
  /** Good at everything. */
  leather: { radius: 4, weight: 120, grip: 0.5, bounce: 0.35, rolls: 0.02, speed: 1250 },
  /** Small and fast: through a wall of light cans. */
  golf: { radius: 2.15, weight: 46, grip: 0.4, bounce: 0.6, rolls: 0.01, speed: 2300 },
  /** Wide and soft: takes many light cans along, and does little to thick tin. */
  beach: { radius: 14, weight: 130, grip: 0.7, bounce: 0.6, rolls: 0.02, speed: 1000 },
  /** Slow and heavy: thick tin, and the only one that moves a full can. */
  iron: { radius: 5, weight: 1100, grip: 0.4, bounce: 0.05, rolls: 0.02, speed: 850 },
} as const satisfies Record<string, Ball>;
export type BallName = keyof typeof BALLS;

export interface Gun {
  /** What every piece of it pushes, in gram times centimetres a second. A light can never flies faster than `LIGHTEST`. */
  push: number;
  /** Where the pieces go, in centimetres beside what you aim at. */
  pieces: readonly (readonly [x: number, y: number])[];
}
/** Six places in a ring, without sines: those are not the same on every device. */
const RING = [
  [9, 0],
  [4.5, 7.8],
  [-4.5, 7.8],
  [-9, 0],
  [-4.5, -7.8],
  [4.5, -7.8],
] as const;
export const GUNS = {
  /** One can, exactly. */
  cork: { push: 15000, pieces: [[0, 0]] },
  /** Many light cans at once. */
  shot: { push: 6500, pieces: [[0, 0], ...RING] },
} as const satisfies Record<string, Gun>;
export type GunName = keyof typeof GUNS;
/** The most that a shot gives, in centimetres a second. */
export const LIGHTEST = 700;
