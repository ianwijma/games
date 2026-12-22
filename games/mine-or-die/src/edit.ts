/**
 * Small changes to the world's chunk records. Every terrain change tells the overview (`touch`); no
 * event is emitted: the change reaches a seat only as area, never through the shared batch (2C).
 */
import { HOLD_MAPS } from "./kinds";
import type { World } from "./types";
import { deltaOf, locate } from "./world";

/** Ore taken from a tile: one more. The overview's cell is read again when the tile is a sample point. */
export function takeOre(world: World, x: number, y: number): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(world, key);
  const taken = delta.taken ?? {};
  delta.taken = taken;
  taken[index] = (taken[index] ?? 0) + 1;
  world.overview.touch(x, y);
}

export function cutTree(world: World, x: number, y: number): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(world, key);
  const trees = delta.trees ?? {};
  delta.trees = trees;
  trees[index] = 0;
  world.overview.touch(x, y);
}

/**
 * Plants a young tree: it blocks like a tree and grows up in `ticks` ticks of play (`stepGrowth`).
 * The overview reads a young tree as a tree.
 */
export function plantTree(world: World, x: number, y: number, ticks: number): void {
  const { key, index } = locate(x, y);
  const delta = deltaOf(world, key);
  const trees = delta.trees ?? {};
  delta.trees = trees;
  trees[index] = 2;
  const grow = delta.grow ?? {};
  delta.grow = grow;
  grow[index] = ticks;
  world.overview.touch(x, y);
}

/** Drops the empty maps of a chunk and the chunk itself when nothing is left in it. */
export function pruneChunk(world: Pick<World, "chunks">, key: string): void {
  const delta = world.chunks[key];
  if (!delta) return;
  for (const map of ["taken", "trees", "grow", "b", ...HOLD_MAPS] as const) {
    const records = delta[map];
    if (records && Object.keys(records).length === 0) delete delta[map];
  }
  if (Object.keys(delta).length === 0) delete world.chunks[key];
}
