/**
 * The isometric view: tile coordinates to screen pixels and back. A tile is a diamond 52 px wide
 * and 26 px tall at zoom 1; `+x` runs down to the right and `+y` down to the left (the facing
 * numbers of the rules). `z` is height in px, up on the screen.
 */

export const HALF_W = 26;
export const HALF_H = 13;
/** The lowest zoom in normal play, on every device (0.5 was a tad too far; 0.7 is 1.43x wider than 1). */
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 2;
export const ZOOM_DEFAULT = 1;

/** The camera: which tile is at the middle of the world view, and how close. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

/** The camera and the size of the world view in CSS px. */
export interface View extends Camera {
  w: number;
  h: number;
}

/** `min` is `ZOOM_MIN`, or lower while the "Zoom out" cheat is on. */
export const clampZoom = (z: number, min: number = ZOOM_MIN): number =>
  Math.min(ZOOM_MAX, Math.max(min, z));

/** The screen point of a world point (tile units, height in px), in the view's own px. */
export function toScreen(v: View, x: number, y: number, z = 0): { x: number; y: number } {
  const dx = x - v.x;
  const dy = y - v.y;
  return {
    x: v.w / 2 + (dx - dy) * HALF_W * v.zoom,
    y: v.h / 2 + (dx + dy) * HALF_H * v.zoom - z * v.zoom,
  };
}

/** The world point (tile units, on the ground) under a screen point. */
export function toTile(v: View, sx: number, sy: number): { x: number; y: number } {
  const u = (sx - v.w / 2) / (HALF_W * v.zoom);
  const t = (sy - v.h / 2) / (HALF_H * v.zoom);
  return { x: v.x + (u + t) / 2, y: v.y + (t - u) / 2 };
}

/** The whole tile under a screen point: the diamond a finger is on. */
export function diamondAt(v: View, sx: number, sy: number): { x: number; y: number } {
  const p = toTile(v, sx, sy);
  return { x: Math.floor(p.x), y: Math.floor(p.y) };
}

/**
 * The camera follows `target` by closing the gap in about `ease` ms. With reduced motion, or when
 * the gap is large (a restored game, a first frame), it jumps.
 */
export function follow(
  cam: Camera,
  target: { x: number; y: number },
  dtMs: number,
  options: { reducedMotion: boolean; ease?: number },
): void {
  const gap = Math.hypot(target.x - cam.x, target.y - cam.y);
  if (options.reducedMotion || gap > 6 || gap < 0.002) {
    cam.x = target.x;
    cam.y = target.y;
    return;
  }
  const k = 1 - Math.exp(-dtMs / (options.ease ?? 110));
  cam.x += (target.x - cam.x) * k;
  cam.y += (target.y - cam.y) * k;
}

/** How fast the drawn position of your player chases the predicted one while input is held, ms. */
export const GLIDE_MS = 90;
/** The same once input is let go, so the walk pose does not linger after you stop, ms. */
export const GLIDE_STOP_MS = 25;
/** A gap this big is a correction or a teleport, not a walk: the drawn position jumps. */
const GLIDE_JUMP = 1.5;
/** A gap this small is closed at once (about a pixel at zoom 1). */
const GLIDE_REST = 0.02;

/**
 * Moves the drawn position `pos` toward the predicted one `target`, closing the gap by the same
 * share per millisecond whatever the frame rate. The prediction advances in whole ticks (30 a
 * second) and the screen draws 60 or more frames a second (and fewer on a slow phone), so drawn
 * raw it moves in uneven steps: 0, 8, 0, 8 px. The glide spreads each tick over the frames after it
 * and takes the snapshot corrections with it. The camera sits on the drawn position, so the
 * player stays still on the screen and only the world scrolls.
 */
export function glide(
  pos: { x: number; y: number },
  target: { x: number; y: number },
  dtMs: number,
  tauMs: number = GLIDE_MS,
): void {
  const gap = Math.hypot(target.x - pos.x, target.y - pos.y);
  if (gap > GLIDE_JUMP || gap < GLIDE_REST) {
    pos.x = target.x;
    pos.y = target.y;
    return;
  }
  const k = 1 - Math.exp(-dtMs / tauMs);
  pos.x += (target.x - pos.x) * k;
  pos.y += (target.y - pos.y) * k;
}

/**
 * The move a held stick or key asks for, along the tile axes. `sx` and `sy` are a direction on the
 * screen (right and down positive, length 0 to 1); the world move that goes that way on screen is
 * returned in 1/8 steps, as the rules take it.
 */
export function screenToMove(sx: number, sy: number): { x: number; y: number } {
  const len = Math.hypot(sx, sy);
  if (len === 0) return { x: 0, y: 0 };
  // Screen = (26 (wx - wy), 13 (wx + wy)): solve for w, then keep the stick's length.
  let wx = sx / HALF_W + sy / HALF_H;
  let wy = sy / HALF_H - sx / HALF_W;
  const wl = Math.hypot(wx, wy);
  const mag = Math.min(1, len);
  wx = (wx / wl) * mag;
  wy = (wy / wl) * mag;
  const q = (v: number) => {
    const r = Math.round(v * 8) / 8;
    return r === 0 ? 0 : r;
  };
  return { x: q(wx), y: q(wy) };
}
