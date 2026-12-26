/**
 * The numbers of the police, and what the screen of one player has to know about them: see
 * docs/crime-or-die/police.md. Every number is a first guess, to be tuned by playing. No screen.
 */

/** How strong the police are is a setting of the world (rows 92 and 323). */
export const STRENGTHS = ["off", "low", "normal", "high"] as const;
export type Strength = (typeof STRENGTHS)[number];

export interface Force {
  /** Which part of what somebody sees they call for, from 0 to 1. */
  calls: number;
  /** Patrol cars that look around after a call. */
  sent: number;
  /** Patrol cars after one player at heat 1 and 2, and the most of all of them together. */
  cars: readonly [number, number];
  most: number;
  /** Seconds before the first one leaves. */
  wait: number;
  /** Metres from the middle to the side of the circle they search, at heat 1 and 2. */
  circle: readonly [number, number];
}
export const FORCES: Record<Exclude<Strength, "off">, Force> = {
  low: { calls: 0.25, sent: 1, cars: [1, 2], most: 4, wait: 6, circle: [90, 135] },
  normal: { calls: 0.5, sent: 1, cars: [1, 3], most: 6, wait: 3, circle: [120, 180] },
  high: { calls: 0.75, sent: 2, cars: [2, 4], most: 8, wait: 1.5, circle: [150, 225] },
};
/** As high as heat gets for now (row 320). */
export const MOST_HEAT = 2;

/** What somebody can do wrong on the street. */
export type Crime = "theft" | "jacking" | "blow" | "shots" | "blast";
export const CRIMES: Record<
  Crime,
  {
    heat: number;
    /** Metres from there that somebody calls. 0: nobody does. */
    call: number;
    /** The police turn round for it, so they do not have to look that way. */
    loud: boolean;
  }
> = {
  theft: { heat: 1, call: 0, loud: false },
  jacking: { heat: 1, call: 24, loud: false },
  blow: { heat: 1, call: 24, loud: false },
  shots: { heat: 2, call: 45, loud: true },
  blast: { heat: 2, call: 60, loud: true },
};
/** So many more things at heat 1, seen by the police, make it 2. And seconds in which the same thing counts once. */
export const [AGAIN_IS_WORSE, ONCE] = [3, 2.5];

/** Seconds somebody stands there with their phone before the police know. */
export const CALL = 3;
/** Seconds that nobody of the police sees somebody, before they begin to search. */
export const UNSEEN = 1.5;
/** Seconds the police know a car after they lost it (row 122), and what another colour costs (row 84). */
export const [KNOWN, RESPRAY] = [180, 500];
/**
 * Seconds an officer has to hold on to somebody: on their feet, on the ground, and in a car that stands still. Of who runs
 * they only get this part of a grip, from this many metres per second on.
 */
export const HOLD = { stands: 1.5, lies: 0.7, sits: 3 };
export const [SLIPS, RUNS] = [0.35, 5.5];
/** Metres from an officer to who they hold, and to the side of the car somebody sits in. */
export const [ARM, WINDOW] = [1.25, 1.7];
/** The most seconds that the drive to the station takes: as long as friends have to stop it (row 135). */
export const RIDE = 40;
/**
 * This much more damage to the car on the way, of 100, and whoever sits in the back of it is free. In one that is worse than
 * the second number already they bring nobody anywhere.
 */
export const [FREES, WORN] = [45, 40];

/** How far and how wide somebody of the police sees: metres, and the angle to each side. */
export interface Sight {
  far: number;
  wide: number;
}
export const FROM_CAR: Sight = { far: 55, wide: 1.05 };
export const ON_FOOT: Sight = { far: 32, wide: 1.3 };
/** Metres within which they notice somebody on every side. */
export const ALL_ROUND = 10;

/** What somebody who plays knows about the police: their own device shows it. */
export interface Law {
  /** From 0 to 5. In a car it is that of whoever in there has the most (row 100). */
  heat: number;
  /** One of the police sees them now. */
  seen: boolean;
  /** Where they are looked for, when nobody sees them. */
  circle: { x: number; y: number; r: number } | null;
  /** How far an officer has them, from 0 to 1. */
  grip: number;
  /** Somebody calls because of them: where, and how many seconds they still need. */
  caller: { x: number; y: number; left: number } | null;
  /** Seconds that the police still know the car they sit in. 0: they do not. */
  known: number;
  /** In the back of a patrol car, on the way to the station. */
  cuffs: boolean;
}
export const noLaw = (): Law => {
  const none = { circle: null, grip: 0, caller: null, known: 0, cuffs: false };
  return { heat: 0, seen: false, ...none };
};
