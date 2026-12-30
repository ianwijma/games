/** Hammers, hats and machines, and how many heads you have to bonk in all before one is yours. None of them is better. */
import { type BonkLook, HAMMERS, HATS, type HammerId, type HatId } from "@games/bonk";
import type { Prize as Any } from "@games/react/solo";
import { FAIR, PIXELS, TOYS, WOOD } from "./look";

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
  ...{ rubber: 0, squeaky: 60, heavy: 180, pan: 420, baguette: 750, duck: 1_150, gavel: 1_650 },
  ...{ fish: 2_250, donut: 3_000, glove: 3_900, sign: 5_000, gold: 7_500 },
};
const HATS_AT: Readonly<Record<HatId, number>> = {
  ...{ cap: 0, party: 25, cone: 110, chef: 330, flowerpot: 570, propeller: 940, tophat: 1_900 },
  ...{ duckling: 2_600, icecream: 3_400, crown: 6_000 },
};
export const MACHINES = {
  wood: { name: "Wood and felt", look: WOOD, at: 0 },
  fair: { name: "Fairground", look: FAIR, at: 250 },
  toys: { name: "Toy box", look: TOYS, at: 1_400 },
  pixels: { name: "Night street", look: PIXELS, at: 4_400 },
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
