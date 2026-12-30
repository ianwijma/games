/**
 * The numbers of the police, and what the screen of one player has to know about them: see
 * docs/crime-or-die/police.md. Every number is a first guess, to be tuned by playing. No screen.
 */
import type { ZoneName } from "../map/index";

/** How strong the police are is a setting of the world (rows 92 and 323). */
export const STRENGTHS = ["off", "low", "normal", "high"] as const;
export type Strength = (typeof STRENGTHS)[number];

/** A number for every heat. */
type Levels = readonly [number, number, number, number, number, number];
export interface Force {
  /** Which part of what somebody sees they call for, from 0 to 1. */
  calls: number;
  /** Patrol cars that look around after a call. */
  sent: number;
  /**
   * Cars of theirs after one player at every heat, and the most of all of them together for every player they want. The last one
   * is how many carriers of the army.
   */
  cars: Levels;
  most: number;
  /** Seconds before the first one leaves. */
  wait: number;
  /** Metres from the middle to the side of the circle they search. */
  circle: Levels;
  /**
   * From heat 3 on: how often a shot hits somebody who stands still close by, and for how many of them at once that counts.
   * All of them shoot (feedback 255), but with more than this they stand in each other's way: see `crowdOf`.
   */
  aims: number;
  guns: number;
  /** Seconds from one time that they drive into somebody to the next. */
  rams: number;
  /** How many bridges they close, and seconds from one spike strip to the next. */
  closes: number;
  strips: number;
}
export const FORCES: Record<Exclude<Strength, "off">, Force> = {
  low: {
    ...{ calls: 0.25, sent: 1, cars: [1, 2, 4, 4, 5, 1], most: 5, wait: 6 },
    circle: [90, 135, 180, 200, 220, 240],
    ...{ aims: 0.2, guns: 1, rams: 9, closes: 1, strips: 50 },
  },
  normal: {
    ...{ calls: 0.5, sent: 1, cars: [1, 3, 5, 5, 6, 2], most: 7, wait: 3 },
    circle: [120, 180, 240, 260, 280, 300],
    ...{ aims: 0.3, guns: 2, rams: 6, closes: 1, strips: 32 },
  },
  high: {
    ...{ calls: 0.75, sent: 2, cars: [2, 4, 6, 7, 8, 3], most: 10, wait: 1.5 },
    circle: [150, 225, 300, 320, 340, 360],
    ...{ aims: 0.4, guns: 3, rams: 4, closes: 2, strips: 20 },
  },
};
/** The most of their cars at once, however many players they want: more do not fit in the streets around them. */
export const TEAM = 14;
/** Which part of the usual chance one of them has when so many shoot at the same player. Twice as many is not twice as bad. */
export const crowdOf = (many: number, guns: number): number =>
  many <= guns ? 1 : Math.sqrt(guns / many);
/**
 * Seconds that somebody has to stay out of sight before they give up, at every heat (feedback 259). And how many officers go
 * into one shop after them.
 */
export const HIDES: Levels = [20, 30, 45, 60, 75, 90];
/** So many times as long in a station: the stairs alone take them half of it. */
export const IN_STATION = 1.8;
export const GO_IN: Levels = [2, 3, 4, 5, 6, 6];
/** As high as heat gets. Then the army comes instead of the police and the FBI: see `army.ts` (feedback 228). */
export const MOST_HEAT = 6;
export const ARMY = 6;
/** From here on they shoot, ram and close bridges, and no tram or station lets somebody in (rows 42, 57 and 98). */
export const WAR = 3;
/**
 * From here on there is a helicopter (row 327), and whoever comes is of the FBI (feedback 249). And from the second one on riot
 * trucks come, and it pays (row 329).
 */
export const [AIR, ALL_OUT] = [4, 5];
/** At heat 3, 4 and 5: so many of their cars, helicopters and officers more, and it is one more heat. */
export const WORSE: Readonly<Record<number, number>> = { 3: 3, 4: 5, 5: 8 };
/** Seconds that they see somebody at heat 5 or more, and what that pays. */
export const [LASTS, PAYS] = [10, 150];
/** What gets through the armour of what they drive, of a blow, a bullet or an explosion. A ship hardly feels any of it. */
export const ARMOUR: Readonly<Record<string, number>> = {
  "patrol-fbi": 0.8,
  "patrol-van": 0.5,
  "patrol-riot": 0.35,
  "patrol-boat": 0.8,
  "army-carrier": 0.25,
  // A bullet is of no use against a tank.
  "army-tank": 0.03,
  debtor: 0.01,
};
/** The same for an explosion, where that is not as much. Five rockets for a tank, or three shells of another one. */
export const STEEL: Readonly<Record<string, number>> = { "army-tank": 0.16 };
/** What belongs to this heat, of numbers that go up with it. */
export const forHeat = (of: readonly number[], heat: number): number =>
  of[Math.max(0, Math.min(of.length, heat) - 1)] as number;

/** What somebody can do wrong on the street. */
export type Crime = "theft" | "jacking" | "blow" | "shots" | "blast" | "wreck";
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
  // Into the front of a shop with a car. Nobody in the street misses that.
  wreck: { heat: 1, call: 45, loud: true },
};
/** Seconds in which the same thing, seen by the police, counts once. */
export const ONCE = 2.5;
/**
 * How the police are in a part of the city (L4). In the crowd downtown there is the most to earn, so there they are closest by.
 * `calls`: so many times as often somebody calls. `wait`: which part of the usual time it takes before the first car leaves.
 * `again`: so many more things, seen by the police, make it one more heat.
 */
export interface Beat {
  calls: number;
  wait: number;
  again: number;
}
export const [QUIET_BEAT, DOWNTOWN]: readonly [Beat, Beat] = [
  { calls: 1, wait: 1, again: 3 },
  { calls: 1.5, wait: 0.5, again: 2 },
];
export const beatOf = (zone: ZoneName | null): Beat =>
  zone === "downtown" ? DOWNTOWN : QUIET_BEAT;

/**
 * How an officer shoots at heat 3: metres to who they shoot at, at most and at least, seconds to draw and from one shot to
 * the next, and what a hit costs somebody of their 100, or their car. From further away they would shoot from outside the
 * picture: on foot it is ten metres to its closest edge, on a phone and on a computer. `keeps`: so far away they stay, because
 * they arrest nobody then. `window`: from less than this a hit on a car that stands still also costs who sits in it.
 */
export const GUN = {
  ...{ far: 10, near: 3, draws: 0.6, every: 1, hurts: 7, car: 3, push: 1 },
  ...{ keeps: 5, window: 6 },
} as const;
/** Out of a car that drives they hit less often, and rather not from further away than this. */
export const [SHAKY, FROM_WINDOW] = [0.6, 12];
/** What is left of their chance from the furthest they shoot, and at who runs or drives as fast as this. */
const [DISTANT, MOVES, QUICK_FOOT, QUICK_CAR] = [0.45, 0.4, 6, 18];
/**
 * How likely a shot hits. They are no sharpshooters: whoever keeps moving gets away (row 325). `gun`: from where on it gets less
 * likely, and how far it shoots.
 */
export function chanceOf(
  aims: number,
  far: number,
  speed: number,
  drives: boolean,
  gun: { near: number; far: number } = GUN,
): number {
  const part = (v: number) => Math.max(0, Math.min(1, v));
  const near = 1 - (1 - DISTANT) * part((far - gun.near) / (gun.far - gun.near));
  const still = 1 - (1 - MOVES) * part(speed / (drives ? QUICK_CAR : QUICK_FOOT));
  return aims * near * still;
}

/** Seconds somebody stands there with their phone before the police know. */
export const CALL = 3;
/**
 * On foot with a bag that is too full (row 84): the police see you from so many times as far, somebody always calls, and that
 * takes this many seconds.
 */
export const FULL_BAG = { sight: 1.5, call: 2 } as const;
/** Seconds that nobody of the police sees somebody, before they begin to search. */
export const UNSEEN = 1.5;
/** Seconds after a shot out of the window of a shop that who is on the street sees them in there, and can shoot back. */
export const BARE = 6;
/** Seconds the police know a car or a face after they lost it (rows 122 and 344), and what another colour costs (row 84). */
export const [KNOWN, RESPRAY] = [180, 500];
/**
 * Seconds an officer has to hold on to somebody: on their feet, on the ground, and in a car that stands still. Of who runs
 * they only get this part of a grip, from this many metres per second on.
 */
export const HOLD = { stands: 1.5, lies: 0.7, sits: 3 };
export const [SLIPS, RUNS] = [0.35, 5.5];
/** A car that goes slower than this stands still for them, in metres per second: it is boxed in, and only pushes. */
export const CREEPS = 2;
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
/** So much less far they see a car without lamps in the middle of the night: 25 metres instead of 55 (feedback 311). */
export const UNLIT = 0.55;
/** In a shop, and from how close by somebody there notices who is behind them. */
export const [IN_SHOP, BEHIND]: readonly [Sight, number] = [{ far: 28, wide: 1.4 }, 3];
/** Metres within which they notice somebody on every side. That close they also know somebody who looks different now. */
export const ALL_ROUND = 10;
/** Metres from which they know a face again that they lost before. */
export const FACE = 20;

/** What somebody who plays knows about the police: their own device shows it. */
export interface Law {
  /** From 0 to 6. In a car it is that of whoever in there has the most (row 100). */
  heat: number;
  /** One of the police sees them now. */
  seen: boolean;
  /** How far they are with hiding, from 0 to 1. Then the police give up. */
  hides: number;
  /** Where they are looked for, when nobody sees them. */
  circle: { x: number; y: number; r: number } | null;
  /** How far an officer has them, from 0 to 1. */
  grip: number;
  /** Somebody calls because of them: where, and how many seconds they still need. */
  caller: { x: number; y: number; left: number } | null;
  /**
   * Seconds that the police still know the car they sit in, and how they look themselves. As long as they are after them that
   * does not count down. 0: they do not know it.
   */
  known: number;
  looks: number;
  /** In the back of a patrol car, on the way to the station. */
  cuffs: boolean;
}
export const noLaw = (): Law => {
  const none = { circle: null, grip: 0, caller: null, known: 0, looks: 0, cuffs: false };
  return { heat: 0, seen: false, hides: 0, ...none };
};
