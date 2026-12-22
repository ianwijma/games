/**
 * What the canvas shows at its widest zoom, in tiles (2C, d153, d254): the `vw` and `vh` a page
 * sends with its controls, and the widest zoom a very large screen is held to.
 */
import { TUNING } from "../tuning";
import { HALF_H, HALF_W, ZOOM_MAX, ZOOM_MIN } from "./geometry";

/**
 * The tile span of the canvas's bounding box on the isometric grid at `zoom`: a canvas of `w` x `h`
 * px reaches `w / (2 HALF_W zoom)` tiles to each side along both axes of the diamond grid, and
 * `h / (2 HALF_H zoom)` more. On this grid the span is the same along x and y.
 */
export function viewSpan(w: number, h: number, zoom: number): number {
  return w / (2 * HALF_W * zoom) + h / (2 * HALF_H * zoom);
}

/**
 * The widest zoom of a canvas: `ZOOM_MIN`, or higher when that would show more than
 * `TUNING.viewMaxTiles` (96) tiles; the smallest zoom that shows at most 96, never above
 * `ZOOM_MAX`. The camera clamps to it, so a page never shows more than it asked the area for.
 */
export function widestZoom(w: number, h: number): number {
  if (!(w > 0) || !(h > 0)) return ZOOM_MIN;
  const need = viewSpan(w, h, 1) / TUNING.viewMaxTiles;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, need));
}

/** `vw` and `vh` for the controls: the whole tiles shown at the widest zoom, rounded up, 1 to 256. */
export function viewFields(w: number, h: number): { vw: number; vh: number } {
  const span = viewSpan(w, h, widestZoom(w, h));
  // The widest zoom is exactly 96 tiles on a large screen; do not let rounding push it to 97.
  const whole = Math.max(1, Math.min(TUNING.viewFieldMax, Math.ceil(span - 1e-9)));
  return { vw: whole, vh: whole };
}
