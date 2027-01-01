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
 * A feature has its own in `sound.ts` of its folder.
 *
 * `order.test.ts` guards that order, with a number of its own for every throw. A new part that throws goes at the end, or all behind it
 * get another number.
 *
 * What a part is and what it gets is in `part.ts`. The parts take that from there and never from here, or it goes round in a circle.
 *
 * **A boat race has nothing in here.** Its line on the screen says when it is heard: see `features/races/sound.ts`.
 */
import { bells } from "../features/day/sound";
import { hoses } from "../features/fire/sound";
import { rotor } from "../features/helicopters/sound";
import { caller, cuffs, halts, heat } from "../features/police/sound";
import { shells } from "../features/shells/sound";
import { alarm } from "../features/ships/sound";
import { rails, ride } from "../features/transit/sound";
import { climbs, door, falls, pain, swims } from "./ears/body";
import { dents, seat, slams } from "./ears/cars";
import { guards } from "./ears/guards";
import { combo, found, money, table } from "./ears/money";
import { noises } from "./ears/noises";
import { feet, friends, screams } from "./ears/people";
import { arms, clicks, shots, swings } from "./ears/shots";
import { thunder } from "./ears/sky";
import { jets, sirens } from "./hums/air";
import { engines } from "./hums/engines";
import { barrels, burning, flamers } from "./hums/fire";
import { honks, horns } from "./hums/horns";
import { places } from "./hums/places";
import { train } from "./hums/trains";
import { rain, storm } from "./hums/weather";
import type { Ear, Hum } from "./part";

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
  ...[horns, alarm, honks],
  ...[places, rain, storm, rails, train],
];
