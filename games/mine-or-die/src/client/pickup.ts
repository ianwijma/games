/**
 * The pick-up popup ("+2 Wood" rising over your head), as plain functions. Render only: the rules
 * never see it. The board derives it from your inventory changes that come from work.
 *
 * What counts as work: more of a work item (ore, coal, stone, wood, sapling) than before, while the
 * craft queue did not change in the same step (a craft's output and a cancel's refund both change
 * it), and only while a work job runs or has just ended (`PICKUP_WINDOW_MS`). A move changes no
 * total, so it never shows. Crafted items do not get a popup: they could not be told from a refund.
 */
import { countItem } from "../inventory";
import type { ItemId, Slot, Stack } from "../items";

/** The items work gives, in the order a popup stack lists them. */
export const WORK_ITEMS: readonly ItemId[] = [
  "iron-ore",
  "copper-ore",
  "coal",
  "stone",
  "wood",
  "sapling",
];

/** A gain counts when a work job ran this recently: the job is over in the snapshot that comes with it. */
export const PICKUP_WINDOW_MS = 1000;
/** How long a popup lives; a newer gain of the same item inside it merges and starts over. */
export const POPUP_LIFE_MS = 1000;
/** At most this many popups at once, each in its own place above the head. */
export const POPUP_SLOTS = 3;

/** How many more of each work item `next` holds than `prev`. */
export function gainsOf(prev: readonly Slot[], next: readonly Slot[]): Stack[] {
  const out: Stack[] = [];
  for (const item of WORK_ITEMS) {
    const n = countItem(next, item) - countItem(prev, item);
    if (n > 0) out.push({ item, n });
  }
  return out;
}

export interface Popup {
  /** Changes when the popup merges, so its animation starts over. */
  id: number;
  item: ItemId;
  n: number;
  at: number;
  /** 0 is lowest, just above the name; a place is held by one popup at a time. */
  slot: number;
}

/** The popups still on screen at `now`. */
export const livePopups = (list: readonly Popup[], now: number): Popup[] =>
  list.filter((p) => now - p.at < POPUP_LIFE_MS);

const nextId = (list: readonly Popup[]): number => list.reduce((m, p) => Math.max(m, p.id), 0) + 1;

/**
 * Adds a gain: into the live popup of the same item (a bigger number, a fresh life), else into the
 * lowest free place; when all places are taken the oldest popup makes way. Returns a new list.
 */
export function addPopup(list: readonly Popup[], gain: Stack, now: number): Popup[] {
  const live = livePopups(list, now);
  const same = live.find((p) => p.item === gain.item);
  if (same) {
    const id = nextId(live);
    return live.map((p) => (p === same ? { ...p, id, n: p.n + gain.n, at: now } : p));
  }
  let rest = live;
  let slot = 0;
  while (slot < POPUP_SLOTS && rest.some((p) => p.slot === slot)) slot += 1;
  if (slot >= POPUP_SLOTS) {
    const oldest = rest.reduce((a, b) => (b.at < a.at ? b : a));
    slot = oldest.slot;
    rest = rest.filter((p) => p !== oldest);
  }
  return [...rest, { id: nextId(live), item: gain.item, n: gain.n, at: now, slot }];
}
