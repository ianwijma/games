/** How high the land lies and what grows there, as a grid over the whole map. */

export interface Terrain {
  /** The top left corner, and metres from one point of the grid to the next. */
  x: number;
  y: number;
  cell: number;
  /** Points next to each other, and points below each other. */
  across: number;
  down: number;
  /** Metres above the sea, row by row. */
  heights: Float32Array;
  /** Per point the kind of nature: a place in `ZONES`. It counts wherever no town or road lies. */
  zones: Uint8Array;
  /** Iron in the ground: the rocks are red too. */
  red?: boolean;
}

const clamp = (v: number, hi: number): number => Math.min(hi, Math.max(0, v));

/** The height at any spot. Outside the map it is that of the nearest edge. */
export function heightAt(t: Terrain | undefined, x: number, y: number): number {
  if (!t) return 0;
  const gx = clamp((x - t.x) / t.cell, t.across - 1);
  const gy = clamp((y - t.y) / t.cell, t.down - 1);
  const i = Math.min(Math.floor(gx), t.across - 2);
  const j = Math.min(Math.floor(gy), t.down - 2);
  const [fx, fy] = [gx - i, gy - j];
  const at = (a: number, b: number) => t.heights[b * t.across + a] ?? 0;
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
  return top + (low - top) * fy;
}

/** The kind of nature at any spot, or -1 on a map without terrain. */
export function wildAt(t: Terrain | undefined, x: number, y: number): number {
  if (!t) return -1;
  const i = clamp(Math.floor((x - t.x) / t.cell + 0.5), t.across - 1);
  const j = clamp(Math.floor((y - t.y) / t.cell + 0.5), t.down - 1);
  return t.zones[j * t.across + i] ?? -1;
}
