/** Small changes to the round's chunk records, each paired with the event guests apply. */
import { HOLD_MAPS } from "./kinds";
import type { Event, State } from "./types";
import { deltaOf, locate } from "./world";

/** Ore taken from a tile: the new total, as the `tile` event says it. */
export function takeOre(state: State, x: number, y: number, emit: (e: Event) => void): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(state, key);
  const taken = delta.taken ?? {};
  delta.taken = taken;
  const total = (taken[index] ?? 0) + 1;
  taken[index] = total;
  emit({ t: "tile", k: key, i: index, taken: total });
}

export function cutTree(state: State, x: number, y: number, emit: (e: Event) => void): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(state, key);
  const trees = delta.trees ?? {};
  delta.trees = trees;
  trees[index] = 0;
  emit({ t: "tile", k: key, i: index, tree: 0 });
}

/** Drops the empty maps of a chunk and the chunk itself when nothing is left in it. */
export function pruneChunk(state: State, key: string): void {
  const delta = state.chunks[key];
  if (!delta) return;
  for (const map of ["taken", "trees", "b", ...HOLD_MAPS] as const) {
    const records = delta[map];
    if (records && Object.keys(records).length === 0) delete delta[map];
  }
  if (Object.keys(delta).length === 0) delete state.chunks[key];
}
