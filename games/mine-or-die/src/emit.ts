/** The events the rules emit, each paired with its `applyEvent` in `sync.ts`. */
import type { PlayerId } from "@games/game";
import { cloneQueue } from "./craft";
import { cloneInventory } from "./inventory";
import type { Stack } from "./items";
import type { Event, PlayerState } from "./types";

/** The player's whole inventory. */
export function emitInventory(
  id: PlayerId,
  p: Pick<PlayerState, "inv">,
  emit: (e: Event) => void,
): void {
  emit({ t: "inv", p: id, inv: cloneInventory(p.inv) });
}

/** What a finished work job gave: the board shows it over that player's head. Changes no state. */
export function emitGain(id: PlayerId, items: readonly Stack[], emit: (e: Event) => void): void {
  emit({ t: "gain", p: id, items: items.map((s) => ({ item: s.item, n: s.n })) });
}

/** The player's whole craft queue. */
export function emitQueue(id: PlayerId, p: PlayerState, emit: (e: Event) => void): void {
  emit({ t: "craft", p: id, q: cloneQueue(p.craft) });
}
