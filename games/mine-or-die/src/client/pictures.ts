/**
 * What the board draws of the buildings that have a state of their own (a mine's status and ore, a
 * chest's "Full", an arm's swing and item, a machine's status), read from the page's area cache. The owner's page and a
 * guest's read the same way: the chunk the owner sent (`area/chunk.ts`) is the only source.
 *
 * `readChunkPictures` is called when a chunk's version moved on: it replaces what the maps say about
 * that chunk.
 */
import { type AreaCache, armsOf, chestsFullOf, machinesOf, minesOf } from "../area/guest";
import type { Pictures } from "./scene";
import { pictureKey } from "./scene";

/** The maps a board keeps (the writable form of `Pictures`, belts apart). */
export type PictureMaps = {
  -readonly [K in "mines" | "ores" | "chests" | "arms" | "machines"]: Map<
    string,
    NonNullable<Pictures[K]> extends ReadonlyMap<string, infer V> ? V : never
  >;
};

/** The tiles of each chunk that have a picture in a set of maps, as of the chunk's last read. */
const read = new WeakMap<PictureMaps, Map<string, number[]>>();

/** Forgets every picture of one chunk (a chunk the cache let go of). */
export function forgetChunkPictures(pics: PictureMaps, key: string): void {
  const chunks = read.get(pics);
  for (const index of chunks?.get(key) ?? []) {
    const at = pictureKey(key, index);
    pics.mines.delete(at);
    pics.ores.delete(at);
    pics.chests.delete(at);
    pics.arms.delete(at);
    pics.machines.delete(at);
  }
  chunks?.delete(key);
}

/** Replaces the pictures of chunk `key` with what the installed chunk says. */
export function readChunkPictures(cache: AreaCache, key: string, pics: PictureMaps): void {
  forgetChunkPictures(pics, key);
  const tiles = new Set<number>();
  for (const m of minesOf(cache, key)) {
    tiles.add(m.index);
    const at = pictureKey(key, m.index);
    pics.mines.set(at, m.status);
    pics.ores.set(at, m.ore);
  }
  for (const index of chestsFullOf(cache, key)) {
    tiles.add(index);
    pics.chests.set(pictureKey(key, index), true);
  }
  for (const a of armsOf(cache, key)) {
    tiles.add(a.index);
    const at = pictureKey(key, a.index);
    // Idle: facing its grab side. Moving: the swing plays in a loop on the clock. Holding: waiting
    // at the front with its item. The page never gets a swing event, only this state (2C).
    if (a.mode === 0) pics.arms.set(at, { item: null, p: 0, at: 0 });
    else if (a.mode === 1) pics.arms.set(at, { item: a.item, p: 1, at: 0, loop: true });
    else pics.arms.set(at, { item: a.item, p: 2, at: 0 });
  }
  // A machine's status; the page plays its smoke, fire or gantry itself while it works.
  for (const m of machinesOf(cache, key)) {
    tiles.add(m.index);
    pics.machines.set(pictureKey(key, m.index), m.status);
  }
  if (tiles.size === 0) return;
  let chunks = read.get(pics);
  if (!chunks) {
    chunks = new Map();
    read.set(pics, chunks);
  }
  chunks.set(key, [...tiles]);
}
