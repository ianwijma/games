"use client";
/**
 * The seam between the machine panel and the stream of an opened machine (3A, "An opened machine").
 *
 * The stream is built in a later step, after 2C. It will do two things here and nothing else:
 *  - read `wantedMachine()` to know which building the page wants open, and send `openMachine` for it
 *    again when the area resets;
 *  - call `feedMachine(piece)` with every `{k: "mc", id, x, y, s}` piece it installs.
 *
 * The board calls `wantMachine` when the player opens or closes a panel and renders what
 * `useOpenedMachine` gives. A piece for any building but the wanted one is dropped, so one still on
 * its way after Close opens nothing. A piece with `s: null` means the host closed it (out of reach,
 * or the building is gone): the board closes the panel.
 */
import { useSyncExternalStore } from "react";
import type { RecipeId } from "../recipes";
import type { MachineStatus } from "../types";

/** What the host streams about an opened machine: its slots, as counts. 0 for no fuel or no burning coal. */
export interface MachineSlots {
  /** The chosen recipe, or null. */
  r: RecipeId | null;
  /** Items in each input slot, one per input of the recipe. */
  in: number[];
  /** Coal in the fuel slot. */
  f: number;
  /** Ticks of work left in the burning coal. */
  b: number;
  /** Items in the output slot. */
  out: number;
  /** Ticks of progress of the craft in hand. */
  t: number;
  /** What the machine's picture shows. */
  st: MachineStatus;
}

/** One piece of the stream. `s: null`: closed by the host. */
export interface MachinePiece {
  id: number;
  x: number;
  y: number;
  s: MachineSlots | null;
}

/** The building the page wants open: its id and its origin tile. */
export interface MachineWant {
  id: number;
  x: number;
  y: number;
}

let want: MachineWant | null = null;
let current: MachinePiece | null = null;
const listeners = new Set<() => void>();

const notify = (): void => {
  for (const l of listeners) l();
};

/** The building the page wants open now, or null. */
export const wantedMachine = (): MachineWant | null => want;

/** The page wants this building open (or, with null, none). A piece of any other building is let go. */
export function wantMachine(next: MachineWant | null): void {
  if (want?.id === next?.id) return;
  want = next;
  current = null;
  notify();
}

/** A piece of the stream arrived. One for a building the page does not want is dropped. */
export function feedMachine(piece: MachinePiece): void {
  if (want === null || piece.id !== want.id) return;
  current = piece;
  notify();
}

/** Forgets the want and the piece (a new round, or a test). */
export function resetMachineFeed(): void {
  want = null;
  current = null;
  notify();
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The newest piece for the wanted building, or null. */
export function useOpenedMachine(): MachinePiece | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
