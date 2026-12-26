/** Every sound of the game, by its name. */
import { BAND } from "./band";
import { GUNS } from "./guns";
import { MOTORS } from "./motors";
import { PLACES } from "./places";
import type { Sound } from "./sound";
import { THINGS } from "./things";

export const BANK = { ...GUNS, ...THINGS, ...MOTORS, ...PLACES, ...BAND } as const;
export type SoundName = keyof typeof BANK;
export const NAMES = Object.keys(BANK) as SoundName[];
export const soundOf = (name: SoundName): Sound => BANK[name];
/** For who wants to hear them one by one: which belong together. */
export const GROUPS: readonly (readonly [title: string, names: readonly SoundName[]])[] = [
  ["Weapons", Object.keys(GUNS) as SoundName[]],
  ["Things", Object.keys(THINGS) as SoundName[]],
  ["Vehicles", Object.keys(MOTORS) as SoundName[]],
  ["People and places", Object.keys(PLACES) as SoundName[]],
];
