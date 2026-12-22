/**
 * Interest (2C, d80, d153): which chunks a seat is sent. The owner decides from its own truth:
 * the centre is the chunk under the seat's character in the head, never a position a guest claims.
 * The size comes from the `vw`, `vh` of the last accepted controls: the tiles the guest's canvas
 * shows at its widest zoom. Pure: no world, no clock.
 */
import { TUNING, WORLD } from "../tuning";
import type { Controls } from "../types";

const CHUNK = WORLD.chunk;

/** A seat's last accepted view, tiles. Kept apart from any one sample: a sample without it leaves it. */
export interface SeatView {
  vw: number;
  vh: number;
}

/**
 * `r = min(ceil(max(vw, vh) / 32) + 1, AREA_MAX_RADIUS)`. A square of radius `r` around the centre
 * chunk always covers at least `16 r` tiles on each side of the character; half the widest screen
 * is `max(vw, vh) / 2`, so `ceil(max / 32)` chunks cover it and one more is the margin. Never less
 * than 2 (32 tiles gives 2, 96 gives 4). No view at all: the default, 2.
 */
export function radiusOf(view: SeatView | null): number {
  if (view === null) return TUNING.areaDefaultRadius;
  const widest = Math.max(view.vw, view.vh);
  return Math.min(Math.ceil(widest / 32) + 1, TUNING.areaMaxRadius);
}

/**
 * The view a seat's controls name, kept: `previous` when the sample carries none (or only one of
 * the two, which counts as missing), else the new one. Never throws, never reads a position.
 */
export function viewOf(controls: Controls | null, previous: SeatView | null): SeatView | null {
  if (controls && controls.vw !== undefined && controls.vh !== undefined) {
    return { vw: controls.vw, vh: controls.vh };
  }
  return previous;
}

/** The chunks per side of a map. */
export const chunksPerSide = (side: number): number => Math.floor(side / CHUNK);

/**
 * The chunk under a point, tile units, clamped into the map: a character stands inside it, but the
 * coordinates of a hand-made head are never trusted to be.
 */
export function centreChunk(x: number, y: number, side: number): { cx: number; cy: number } {
  const last = chunksPerSide(side) - 1;
  const clamp = (v: number): number =>
    Number.isFinite(v) ? Math.max(0, Math.min(last, Math.floor(v / CHUNK))) : 0;
  return { cx: clamp(x), cy: clamp(y) };
}

/** The distance from a point to the nearest point of chunk (cx, cy), tiles. */
function distanceTo(x: number, y: number, cx: number, cy: number): number {
  const dx = Math.max(cx * CHUNK - x, 0, x - (cx + 1) * CHUNK);
  const dy = Math.max(cy * CHUNK - y, 0, y - (cy + 1) * CHUNK);
  return Math.hypot(dx, dy);
}

/**
 * The square of chunks of radius `r` around the chunk under (x, y), clamped at the map's edges (no
 * chunk outside 0..side/16 - 1 is ever listed), nearest first: by the distance from the point to the
 * chunk, then by `cy`, then `cx`, so the order is the same on every run.
 */
export function interestChunks(
  x: number,
  y: number,
  side: number,
  r: number,
): { cx: number; cy: number; key: string }[] {
  const last = chunksPerSide(side) - 1;
  const centre = centreChunk(x, y, side);
  const out: { cx: number; cy: number; key: string; d: number }[] = [];
  for (let cy = Math.max(0, centre.cy - r); cy <= Math.min(last, centre.cy + r); cy++) {
    for (let cx = Math.max(0, centre.cx - r); cx <= Math.min(last, centre.cx + r); cx++) {
      out.push({ cx, cy, key: `${cx},${cy}`, d: distanceTo(x, y, cx, cy) });
    }
  }
  out.sort((a, b) => a.d - b.d || a.cy - b.cy || a.cx - b.cx);
  return out.map(({ cx, cy, key }) => ({ cx, cy, key }));
}
