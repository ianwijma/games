/** The events the rules emit, each paired with its `applyEvent` in `sync.ts`. */
import type { PlayerId } from "@games/game";
import { cloneQueue } from "./craft";
import type { Stack } from "./items";
import type { Event, PlayerHead } from "./types";

/** What a finished work job gave: the board shows it over that player's head. Changes no state. */
export function emitGain(id: PlayerId, items: readonly Stack[], emit: (e: Event) => void): void {
  emit({ t: "gain", p: id, items: items.map((s) => ({ item: s.item, n: s.n })) });
}

/** The player's whole craft queue. */
export function emitQueue(id: PlayerId, p: PlayerHead, emit: (e: Event) => void): void {
  emit({ t: "craft", p: id, q: cloneQueue(p.craft) });
}
