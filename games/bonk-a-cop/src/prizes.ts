/** Hammers, hats and machines, and how many heads you have to bonk in all before one is yours. None of them is better. */
import { type BonkLook, HAMMERS, HATS, type HammerId, type HatId } from "@games/bonk";
import type { Prize as Any } from "@games/react/solo";
import { CANDY, FAIR, HAUNTED, PALACE, PIXELS, STATION, TOYS, WOOD } from "./look";

export type What = "hammer" | "hat" | "machine";
export interface Prize extends Any {
  what: What;
}
/** What each kind is called on its tab. */
export const KINDS: readonly { id: What; name: string }[] = [
  { id: "hammer", name: "Hammers" },
  { id: "hat", name: "Hats" },
  { id: "machine", name: "Machines" },
];

/**
 * A first one after a round or so, and further apart as you go. Once something is on this list its number only goes down: nobody
 * loses what they have.
 */
const HAMMERS_AT: Readonly<Record<HammerId, number>> = {
  ...{ rubber: 0, squeaky: 60, plunger: 140, heavy: 180, pin: 290, pan: 420, chicken: 500 },
  ...{ lolly: 660, baguette: 750, pillow: 850, boot: 1_030, duck: 1_150, guitar: 1_280 },
  ...{ cactus: 1_520, gavel: 1_650, ham: 2_050, fish: 2_250, bell: 2_800, donut: 3_000 },
  ...{ melon: 3_650, glove: 3_900, anvil: 4_700, sign: 5_000, gold: 7_500 },
};
const HATS_AT: Readonly<Record<HatId, number>> = {
  ...{ cap: 0, party: 25, bobble: 85, cone: 110, bucket: 215, chef: 330, egg: 370 },
  ...{ flowerpot: 570, cowboy: 620, burger: 800, propeller: 940, wizard: 1_090, nest: 1_340 },
  ...{ sombrero: 1_780, tophat: 1_900, viking: 2_400, duckling: 2_600, cake: 3_200 },
  ...{ icecream: 3_400, pineapple: 4_150, crown: 6_000, halo: 6_700 },
};
export const MACHINES = {
  wood: { name: "Wood and felt", look: WOOD, at: 0 },
  fair: { name: "Fairground", look: FAIR, at: 250 },
  candy: { name: "Candy shop", look: CANDY, at: 900 },
  toys: { name: "Toy box", look: TOYS, at: 1_400 },
  station: { name: "Police station", look: STATION, at: 1_960 },
  haunted: { name: "Haunted house", look: HAUNTED, at: 3_800 },
  pixels: { name: "Night street", look: PIXELS, at: 4_400 },
  palace: { name: "Golden palace", look: PALACE, at: 9_000 },
} as const satisfies Record<string, { name: string; look: BonkLook; at: number }>;
export type MachineId = keyof typeof MACHINES;

const prizes = (what: What, all: [id: string, name: string, at: number][]): Prize[] =>
  all.map(([id, name, at]) => ({ what, id, name, at })).sort((a, b) => a.at - b.at);
const LISTS: Readonly<Record<What, readonly Prize[]>> = {
  hammer: prizes(
    "hammer",
    (Object.keys(HAMMERS) as HammerId[]).map((id) => [id, HAMMERS[id].name, HAMMERS_AT[id]]),
  ),
  hat: prizes(
    "hat",
    (Object.keys(HATS) as HatId[]).map((id) => [id, HATS[id].name, HATS_AT[id]]),
  ),
  machine: prizes(
    "machine",
    (Object.keys(MACHINES) as MachineId[]).map((id) => [id, MACHINES[id].name, MACHINES[id].at]),
  ),
};
export const listOf = (what: What): readonly Prize[] => LISTS[what];
/** Everything there is to get, the nearest first. */
export const PRIZES: readonly Prize[] = Object.values(LISTS)
  .flat()
  .sort((a, b) => a.at - b.at);

/** What somebody has in use. */
export interface Own {
  hammer: HammerId;
  hat: HatId;
  machine: MachineId;
}
export const FIRST: Own = { hammer: "rubber", hat: "cap", machine: "wood" };
/** Takes something, when it exists and is theirs. `all`: whoever tries a preview may take everything. */
export function take(own: Own, what: What, id: unknown, bonks: number, all = false): Own {
  const it = LISTS[what].find((p) => p.id === id);
  return it && (all || it.at <= bonks) ? { ...own, [what]: it.id } : own;
}
export const nameOf = (what: What, id: string): string =>
  LISTS[what].find((p) => p.id === id)?.name ?? id;
