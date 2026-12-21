/**
 * Which tiles the view can touch. A tile's corner lands on the screen at
 * `(w/2 + (dx - dy) * 26 z, h/2 + (dx + dy) * 13 z)`, so the tiles that matter are a diamond in tile
 * space, not its bounding square. Per row `y` this gives the one run of `x` that projects on screen
 * (with the margins sprites reach beyond their corner); a frame walks exactly those tiles.
 *
 * Pure and allocation free: the caller owns the `Cull` and the `Span` and they are reused.
 */
import { HALF_H, HALF_W, type View } from "./geometry";

/** How far a sprite reaches above and below its tile's corner, px at zoom 1, for culling. */
export const REACH_UP = 120;
export const REACH_DOWN = 44;
export const REACH_SIDE = 40;

/**
 * The view in tile space: `a = dx - dy` and `b = dx + dy` (the tile's offset from the camera) must
 * lie in `[a0, a1]` and `[b0, b1]`; `y0..y1` are the rows that can hold such a tile.
 */
export interface Cull {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
  y0: number;
  y1: number;
  /** The bounding box of the diamond in tile units (not rounded): chunks are picked from it. */
  fx0: number;
  fx1: number;
  fy0: number;
  fy1: number;
}

export const newCull = (): Cull => ({
  a0: 0,
  a1: 0,
  b0: 0,
  b1: 0,
  y0: 0,
  y1: -1,
  fx0: 0,
  fx1: 0,
  fy0: 0,
  fy1: 0,
});

/** A run of tiles `x0..x1` (inclusive) in one row. */
export interface Span {
  x0: number;
  x1: number;
}

/** Fills `out` for `a` in `[a0, a1]` and `b` in `[b0, b1]` (tile offsets from the camera). */
export function cullAB(
  view: View,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  out: Cull,
): Cull {
  out.a0 = a0;
  out.a1 = a1;
  out.b0 = b0;
  out.b1 = b1;
  out.fx0 = view.x + (a0 + b0) / 2;
  out.fx1 = view.x + (a1 + b1) / 2;
  out.fy0 = view.y + (b0 - a1) / 2;
  out.fy1 = view.y + (b1 - a0) / 2;
  out.y0 = Math.ceil(out.fy0);
  out.y1 = Math.floor(out.fy1);
  return out;
}

/** Fills `out` with the region of tile space whose corner projects inside the rectangle (in px). */
export function cullRect(
  view: View,
  left: number,
  top: number,
  right: number,
  bottom: number,
  out: Cull,
): Cull {
  const su = HALF_W * view.zoom;
  const sv = HALF_H * view.zoom;
  return cullAB(
    view,
    (left - view.w / 2) / su,
    (right - view.w / 2) / su,
    (top - view.h / 2) / sv,
    (bottom - view.h / 2) / sv,
    out,
  );
}

/** The tiles a frame draws: the screen grown by how far sprites reach. */
export function cullOf(view: View, out: Cull): Cull {
  const z = view.zoom;
  return cullRect(
    view,
    -REACH_SIDE * z,
    -REACH_DOWN * z,
    view.w + REACH_SIDE * z,
    view.h + REACH_UP * z,
    out,
  );
}

/** The run of tiles in row `y` inside the region; false when the row has none. */
export function rowSpan(view: View, c: Cull, y: number, out: Span): boolean {
  const dy = y - view.y;
  const lo = Math.max(c.a0 + dy, c.b0 - dy);
  const hi = Math.min(c.a1 + dy, c.b1 - dy);
  out.x0 = Math.ceil(view.x + lo);
  out.x1 = Math.floor(view.x + hi);
  return out.x0 <= out.x1;
}
