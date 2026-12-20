/** The events the rules emit, each paired with its `applyEvent` in `sync.ts`. */
import type { PlayerId } from "@games/game";
import { cloneQueue } from "./craft";
import { cloneInventory } from "./inventory";
import type { Event, PlayerState } from "./types";

/** The player's whole inventory. */
export function emitInventory(id: PlayerId, p: PlayerState, emit: (e: Event) => void): void {
  emit({ t: "inv", p: id, inv: cloneInventory(p.inv) });
}

/** The player's whole craft queue. */
export function emitQueue(id: PlayerId, p: PlayerState, emit: (e: Event) => void): void {
  emit({ t: "craft", p: id, q: cloneQueue(p.craft) });
}
