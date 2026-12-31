/**
 * What there is to hear, one part for each thing. **Written by hand, in the order in which it is asked:** all parts throw the same dice,
 * so another order gives other sounds. Nothing adds itself when its file loads.
 *
 * There are two lists, because the same thing can have another place in each:
 *
 * - `EARS`: what happens once, such as a shot. `Ears.listen` walks it in every picture. Its parts are in `ears/`.
 * - `HUMS`: what goes on, such as an engine. `Hums.listen` walks it twenty times a second, and then hands everything to the
 *   loudspeaker. Its parts are in `hums/`.
 *
 * `order.test.ts` guards that order, with a number of its own for every throw. A new part that throws goes at the end, or all behind it
 * get another number.
 *
 * **A boat race has nothing in here.** Its sounds come from its lines on the screen (`room/race.tsx`), which tell the mixer themselves.
 */
import type { DayNow } from "../play/daynow";
import type { World } from "../play/world";
import type { Here, SkyNow } from "./around";
import { climbs, door, falls, pain, ride, swims } from "./ears/body";
import { dents, seat, slams } from "./ears/cars";
import { combo, found, money, table } from "./ears/money";
import { noises } from "./ears/noises";
import { feet, friends, screams } from "./ears/people";
import { caller, cuffs, guards, halts, heat } from "./ears/police";
import { arms, clicks, shells, shots, swings } from "./ears/shots";
import { bells, thunder } from "./ears/sky";
import { jets, rotor, sirens } from "./hums/air";
import { engines } from "./hums/engines";
import { barrels, burning, flamers, hoses } from "./hums/fire";
import { honks, horns } from "./hums/horns";
import { places } from "./hums/places";
import { rails, train } from "./hums/trains";
import { rain, storm } from "./hums/weather";
import type { Mate } from "./mate";
import type { Keeps, Speaker } from "./mixer";

/** What both kinds of parts get. */
export interface Listening {
  readonly world: World;
  /** Where whoever plays is, for `hearFrom`. */
  readonly here: Here;
  readonly sky: SkyNow;
  /** Seconds since the last time, and since they began to listen. */
  readonly dt: number;
  readonly now: number;
  readonly out: Speaker;
  /** From 0 to 1. The one that everything here throws. */
  readonly dice: () => number;
}
export interface Hearing extends Listening {
  /** They only just began to listen: what is there already is no news. */
  readonly first: boolean;
  /** For a game with a quota. */
  readonly day: DayNow | null;
}
export interface Humming extends Listening {
  /** Everybody else who plays. */
  readonly mates: readonly Mate[];
  /** What sounds now, each under a name of its own. A part adds to it. What is not in it any more goes silent. */
  readonly all: Map<string, Keeps>;
  /** The number of a car or anything else, for such a name: the same one in every part, for as long as they listen. */
  readonly idOf: (o: object) => string;
}

/** It can remember what it heard before. So the lists hold what makes one: whoever listens gets parts of their own. */
export interface Ear {
  listen(at: Hearing): void;
}
export interface Hum {
  listen(at: Humming): void;
}

export const EARS: readonly (() => Ear)[] = [
  // What others can hear too.
  ...[shots, shells, noises, dents, slams, screams, halts, friends],
  // What happens to whoever plays.
  ...[feet, seat, door, ride, climbs, swims, falls],
  ...[money, found, clicks, arms, swings],
  ...[heat, caller, guards, cuffs, combo, pain, table],
  // The sky and the clock.
  ...[thunder, bells],
];
export const HUMS: readonly (() => Hum)[] = [
  ...[engines, sirens, rotor, jets],
  ...[burning, hoses, flamers, barrels],
  ...[horns, honks],
  ...[places, rain, storm, rails, train],
];
