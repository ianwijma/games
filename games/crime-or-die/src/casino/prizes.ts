/**
 * What falls out of the machines of an arcade (L6 of the feedback): toys that somebody buys from you at once, and things that
 * a child should not win. What is in a machine follows from the arcade it stands in. See docs/crime-or-die/arcade.md. Pure.
 */
import type { Rng } from "../map/index";
import type { Find } from "../play/supplies";

export interface Prize {
  id: string;
  /** What it says when it is yours. */
  label: string;
  /** Dollars somebody gives you for it. For something you keep: only when you cannot carry any more of it. */
  pays: number;
  /** You keep it, as if you had found it on the street. */
  find?: Find;
  /** How smooth it is, from 0 to 1: a claw loses it sooner. */
  slips: number;
}

/** A new one goes at the end: pages hear of them by their number. */
export const PRIZES = [
  { id: "spider", label: "Rubber spider", pays: 2, slips: 0.1 },
  { id: "duck", label: "Rubber duck", pays: 8, slips: 0.25 },
  { id: "bear", label: "Bear with one eye", pays: 20, slips: 0.15 },
  { id: "tooth", label: "Gold tooth", pays: 40, slips: 0.7 },
  { id: "watch", label: "Watch that still ticks", pays: 60, slips: 0.55 },
  { id: "bullets", label: "Box of bullets", pays: 25, find: "bullets", slips: 0.35 },
  { id: "vest", label: "Vest with one hole in it", pays: 60, find: "armour", slips: 0.4 },
  { id: "bottles", label: "Bottles with a rag in them", pays: 60, find: "molotov", slips: 0.6 },
  { id: "pistol", label: "Pistol, number scratched off", pays: 90, find: "pistol", slips: 0.65 },
  { id: "grenades", label: "Grenades, pins still in", pays: 100, find: "grenade", slips: 0.8 },
  { id: "bigbear", label: "Bear as big as you", pays: 90, slips: 0.75 },
  { id: "sandwich", label: "Somebody's sandwich", pays: 1, slips: 0.3 },
  // The only place in the city where you find one.
  { id: "teddy", label: "Boom Bear, it ticks", pays: 120, find: "teddy", slips: 0.6 },
] as const satisfies readonly Prize[];
export type PrizeId = (typeof PRIZES)[number]["id"];
export const prizeOf = (n: number): Prize => PRIZES[n] ?? PRIZES[0];
const numberOf = (id: PrizeId): number => PRIZES.findIndex((p) => p.id === id);

/** How often each of them is in there, compared with the others. */
type Bag = Partial<Record<PrizeId, number>>;
/** For children, and one thing that somebody hid in there. */
const BRIGHT: Bag = { spider: 3, duck: 4, bear: 4, watch: 0.6, vest: 0.3, teddy: 0.3 };
/** In a dark hall nobody asks who filled the machine. */
const SHADY: Bag = {
  ...{ spider: 2, duck: 1.5, bear: 1.5, tooth: 1.2, watch: 0.8 },
  ...{ bullets: 2, vest: 1, bottles: 1, pistol: 0.7, grenades: 0.5, teddy: 0.8 },
};
const HELD: Bag = {
  ...{ sandwich: 3, tooth: 1.5, watch: 1.5, bullets: 2 },
  ...{ vest: 1, bottles: 1, pistol: 1.5, grenades: 1 },
};
/** What comes out of the sides of a coin pusher, at a blue lamp. */
const COINS: Bag = { duck: 4, tooth: 1, watch: 0.5, bullets: 2, bottles: 0.5, grenades: 0.4 };
/** And when all its lamps are on: in most arcades, and in the dark ones (question 250). */
const FULL: Bag = { pistol: 1 };
const DARKFULL: Bag = { pistol: 1, teddy: 1 };
export const BAGS = {
  ...{ bright: BRIGHT, shady: SHADY, held: HELD },
  ...{ coins: COINS, full: FULL, darkfull: DARKFULL },
} as const;
export type BagName = keyof typeof BAGS;

/** One of them, as a place in `PRIZES`. */
export function drawPrize(rng: Rng, bag: BagName): number {
  const all = Object.entries(BAGS[bag]) as [PrizeId, number][];
  let left = rng.next() * all.reduce((sum, [, often]) => sum + often, 0);
  for (const [id, often] of all) {
    left -= often;
    if (left < 0) return numberOf(id);
  }
  return numberOf("duck");
}
/** All that can come out of one. */
export const prizesIn = (bag: BagName): number[] =>
  (Object.keys(BAGS[bag]) as PrizeId[]).map(numberOf);
export const BIG_BEAR = numberOf("bigbear");
