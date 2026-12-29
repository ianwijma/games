/** Every sound of the game, by its name. */
import { BAND } from "./band";
import { GAMES } from "./games";
import { GUNS } from "./guns";
import { MOTORS } from "./motors";
import { PLACES } from "./places";
import type { Sound } from "./sound";
import { THINGS } from "./things";

export const BANK = { ...GUNS, ...THINGS, ...GAMES, ...MOTORS, ...PLACES, ...BAND } as const;
export type SoundName = keyof typeof BANK;
export const NAMES = Object.keys(BANK) as SoundName[];
export const soundOf = (name: SoundName): Sound => BANK[name];
/** These are only made when somebody sits down to play: most people never hear them. */
export const AT_A_GAME: ReadonlySet<SoundName> = new Set(Object.keys(GAMES) as SoundName[]);
/** For who wants to hear them one by one: which belong together. */
export const GROUPS: readonly (readonly [title: string, names: readonly SoundName[]])[] = [
  ["Weapons", Object.keys(GUNS) as SoundName[]],
  ["Things", Object.keys(THINGS) as SoundName[]],
  ["Casino and arcade", Object.keys(GAMES) as SoundName[]],
  ["Vehicles", Object.keys(MOTORS) as SoundName[]],
  ["People and places", Object.keys(PLACES) as SoundName[]],
];
