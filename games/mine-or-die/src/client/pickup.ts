/**
 * The pick-up popup ("+2 Wood" rising over a head), as plain functions. Render only: the rules
 * never see it. The host sends a `gain` event when a work job completes (d187); the board turns each
 * one into a popup stack above that player's head, one list per seat. Your own gain comes the same
 * way, so it is never shown twice. Crafts, moves and refunds send no `gain`.
 */
import type { ItemId, Stack } from "../items";

/** How long a popup lives; a newer gain of the same item inside it merges and starts over. */
export const POPUP_LIFE_MS = 1000;
/** At most this many popups at once, each in its own place above the head. */
export const POPUP_SLOTS = 3;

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

/**
 * Ids only ever grow, across seats and lifetimes. An id taken from the live list alone came back as
 * 1 once a seat's popups had expired, so React reused the faded element and the popup never showed.
 */
let lastId = 0;
const nextId = (_list: readonly Popup[]): number => {
  lastId += 1;
  return lastId;
};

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

/** The popups of every seat, by seat index. */
export type SeatPopups = readonly (readonly Popup[])[];

/** Adds a player's gains to that seat's stack. Returns a new list; other seats keep their lists. */
export function addSeatGains(
  lists: SeatPopups,
  seat: number,
  gains: readonly Stack[],
  now: number,
): Popup[][] {
  const out = lists.map((l) => [...l]);
  while (out.length <= seat) out.push([]);
  out[seat] = gains.reduce<Popup[]>((list, g) => addPopup(list, g, now), out[seat] ?? []);
  return out;
}

/** Drops the popups whose life is over, in every seat. Same lists when nothing changed. */
export function liveSeatPopups(lists: SeatPopups, now: number): SeatPopups {
  return lists.some((l) => l.some((p) => now - p.at >= POPUP_LIFE_MS))
    ? lists.map((l) => livePopups(l, now))
    : lists;
}
