/**
 * Who comes to look round in a shop, when, and for how long (feedback 342). A shop has a few places for customers. For each
 * of them one comes in, looks round and leaves again, and a while later there is another. All of it comes out of the clock of
 * the game, so every page sees the same people in there. Pure.
 */
import { hash, unit } from "../map/num";
import { FOLK, lookOf } from "../people/folk";
import type { Look } from "../people/look";
import type { ShopKind } from "./kind";

/** Somebody at the place of one customer, or nobody. */
export interface Visit {
  /** Which visit to this place it is. The same number is the same person. */
  trip: number;
  here: boolean;
  /** Whether anybody comes at all this time. */
  comes: boolean;
  /** When this visit began, and when it is over, on the clock of the game. */
  since: number;
  until: number;
}

/** Hours of the day, and which part of the customers a shop has room for is there then. It goes round. */
type Day = readonly (readonly [hour: number, busy: number])[];
const SHOPS: Day = [
  [0, 0.08],
  [6, 0.1],
  [8, 0.4],
  [11, 0.8],
  [17, 0.85],
  [20, 0.5],
  [22, 0.15],
  [24, 0.08],
];
/** Where they eat: most of them at noon and in the evening. */
const EATS: Day = [
  [0, 0.18],
  [5, 0.08],
  [8, 0.55],
  [10, 0.5],
  [12.5, 0.85],
  [15, 0.55],
  [19, 0.9],
  [22, 0.45],
  [24, 0.18],
];
/** Where it only begins when it gets dark. */
const LATE: Day = [
  [0, 0.85],
  [3, 0.6],
  [6, 0.15],
  [11, 0.35],
  [16, 0.6],
  [20, 0.9],
  [24, 0.85],
];
/** Somebody always sleeps there, or is ill. */
const ALWAYS: Day = [
  [0, 0.35],
  [7, 0.4],
  [10, 0.7],
  [18, 0.75],
  [24, 0.35],
];
const NIGHT = new Set(["bar", "pub", "club", "aimless", "lowlifes"]);
const dayOf = (kind: ShopKind): Day => {
  if (kind.casino || NIGHT.has(kind.id)) return LATE;
  if (kind.id === "hotel" || kind.id === "hospital") return ALWAYS;
  const eats = kind.dining || kind.belt || kind.goods.some((g) => g.does === "snack");
  return eats ? EATS : SHOPS;
};
/** Which part of its customers a shop has at this hour, from 0 to 1. */
export function busyAt(kind: ShopKind, hour: number): number {
  const day = dayOf(kind);
  const at = ((hour % 24) + 24) % 24;
  for (let k = 1; k < day.length; k++) {
    const [to, high] = day[k] as Day[number];
    if (at > to) continue;
    const [from, low] = day[k - 1] as Day[number];
    return low + ((high - low) * (at - from)) / (to - from || 1);
  }
  return (day[0] as Day[number])[1];
}

/**
 * Seconds from one visit to the next at the same place, at least and how much more. Who sits at a table stays longer. `STAYS`:
 * which part of that they are there. When it is quiet fewer of them come, but nobody turns round in the door.
 */
const [EVERY, MORE, TABLE] = [100, 110, 2.2];
const STAYS = [0.6, 0.9] as const;
/** So many places for customers there are for each one a shop had before they came and went. */
export const PLACES = 1.2;

const everyOf = (seed: number, slot: number, sits: boolean): number =>
  (EVERY + MORE * unit(hash(seed, 71, slot, 0))) * (sits ? TABLE : 1);
/** The visit that goes on at this place now, or that was there last. */
export function visitAt(
  seed: number,
  slot: number,
  now: number,
  busy: number,
  sits = false,
): Visit {
  const every = everyOf(seed, slot, sits);
  const shift = every * unit(hash(seed, 72, slot, 0));
  const trip = Math.floor((now + shift) / every);
  const since = trip * every - shift;
  const stays = Math.max(STAYS[0], Math.min(STAYS[1], busy));
  const until = since + stays * every;
  const comes = unit(hash(seed, 73, slot, trip)) < busy / stays;
  return { trip, here: comes && now < until, comes, since, until };
}
/** The one after that. */
export function nextAt(seed: number, slot: number, now: number, busy: number, sits = false): Visit {
  const every = everyOf(seed, slot, sits);
  return visitAt(seed, slot, now + every, busy, sits);
}

/**
 * Who comes into a shop: nobody who runs, walks in a group, has something with them that does not fit in there, or stands on
 * the same spot all day.
 */
const PLAIN = FOLK.filter((k) => {
  return k.item === "none" && !k.runs && k.group === 1 && !k.rain && k.pace > 0;
});
export const isPlain = (name: string): boolean => PLAIN.some((k) => k.name === name);
/** Everybody who came here once has a face of their own, the same on every page. */
export const lookAt = (seed: number, slot: number, trip: number): Look => {
  const own = hash(seed, 74, slot, trip);
  return lookOf(PLAIN[Math.floor(unit(own) * PLAIN.length)] as (typeof PLAIN)[number], own);
};
