/**
 * A built-up world for the recovery tests and measures (2C, "Recovery copy"): closed rings of
 * belts with items on them, so items move at every tick. That is the worst case for a copy that
 * writes only what changed: a flowing belt changes its chunk at every tick. Not part of the game.
 */
import type { Rig } from "./testing";
import { isBlocked } from "./world";

export function freeSquare(
  r: Rig,
  cx: number,
  cy: number,
  n: number,
): { x: number; y: number } | null {
  for (let ty = 0; ty + n <= 16; ty++) {
    for (let tx = 0; tx + n <= 16; tx++) {
      const x = cx * 16 + tx;
      const y = cy * 16 + ty;
      let free = true;
      for (let dy = 0; dy < n && free; dy++) {
        for (let dx = 0; dx < n; dx++) if (isBlocked(r.world, x + dx, y + dy)) free = false;
      }
      if (free) return { x, y };
    }
  }
  return null;
}

/** A closed ring of 16 belts (5 x 5) with an item on every other tile. Returns the belts made. */
export function ring(r: Rig, at: { x: number; y: number }): number {
  const { x, y } = at;
  const tiles: [number, number, 0 | 1 | 2 | 3][] = [];
  for (let i = 0; i < 4; i++) tiles.push([x + i, y, 0]);
  for (let i = 0; i < 4; i++) tiles.push([x + 4, y + i, 1]);
  for (let i = 0; i < 4; i++) tiles.push([x + 4 - i, y + 4, 2]);
  for (let i = 0; i < 4; i++) tiles.push([x, y + 4 - i, 3]);
  tiles.forEach(([tx, ty, rot], i) => {
    r.put("belt", tx, ty, rot);
    if (i % 2 === 0) r.fill(tx, ty, [["iron-ore", 1]], 4);
  });
  return tiles.length;
}

/** One ring in each chunk of a square of `side` x `side` chunks around chunk (centre, centre). Returns the belts made. */
export function buildRings(r: Rig, centre: number, side: number): number {
  let count = 0;
  const half = Math.floor(side / 2);
  for (let cx = centre - half; cx <= centre + half; cx++) {
    for (let cy = centre - half; cy <= centre + half; cy++) {
      const at = freeSquare(r, cx, cy, 5);
      if (at) count += ring(r, at);
    }
  }
  return count;
}
