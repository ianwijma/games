/**
 * One tick of walking. The host's `tick` and the page's `predict` both call `moveStep`, so they
 * agree to the last bit. 1B adds the belt carry inside it.
 *
 * Positions are multiples of 1/256, so a snapshot carries them exactly and a prediction that starts
 * from a snapshot replays the host.
 */
import { TICK_RATE, TUNING } from "./tuning";
import type { Controls, Face } from "./types";
import { isBlocked, type WorldView } from "./world";

export interface Pose {
  x: number;
  y: number;
  face: Face;
}

/** Positions are kept on a grid of this many steps to a tile. */
export const POSITION_GRID = 256;

const STEP = TUNING.walkTilesPerSec / TICK_RATE;
const HALF = TUNING.playerHalf;

const snap = (v: number): number => Math.round(v * POSITION_GRID) / POSITION_GRID;

/** True when a player's box centred at (x, y) touches no blocked tile. */
function boxFree(world: WorldView, x: number, y: number): boolean {
  const x0 = Math.floor(x - HALF);
  const x1 = Math.floor(x + HALF);
  const y0 = Math.floor(y - HALF);
  const y1 = Math.floor(y + HALF);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) if (isBlocked(world, tx, ty)) return false;
  }
  return true;
}

/** Moves along x to `to`, or up to the wall in front of it. `y` stays. */
function slideX(world: WorldView, x: number, y: number, to: number): number {
  if (boxFree(world, to, y)) return to;
  if (to > x) {
    const column = Math.floor(to + HALF);
    return Math.max(x, Math.floor((column - HALF) * POSITION_GRID) / POSITION_GRID);
  }
  const column = Math.floor(to - HALF);
  return Math.min(x, Math.ceil((column + 1 + HALF) * POSITION_GRID) / POSITION_GRID);
}

function slideY(world: WorldView, x: number, y: number, to: number): number {
  if (boxFree(world, x, to)) return to;
  if (to > y) {
    const row = Math.floor(to + HALF);
    return Math.max(y, Math.floor((row - HALF) * POSITION_GRID) / POSITION_GRID);
  }
  const row = Math.floor(to - HALF);
  return Math.min(y, Math.ceil((row + 1 + HALF) * POSITION_GRID) / POSITION_GRID);
}

/**
 * The pose after one tick of holding `move`. Walking stops at water, mountains, trees and the pit
 * (and slides along them one axis at a time). A held vector longer than 1 is scaled down to 1. The
 * facing follows the stronger axis and stays when nothing is held.
 */
export function moveStep(world: WorldView, pose: Pose, move: Controls): Pose {
  let mx = move.x;
  let my = move.y;
  if (mx === 0 && my === 0) return pose;
  const len2 = mx * mx + my * my;
  if (len2 > 1) {
    const len = Math.sqrt(len2);
    mx /= len;
    my /= len;
  }
  const face: Face = Math.abs(mx) >= Math.abs(my) ? (mx > 0 ? 0 : 2) : my > 0 ? 1 : 3;
  let x = pose.x;
  let y = pose.y;
  if (mx !== 0) x = slideX(world, x, y, snap(x + mx * STEP));
  if (my !== 0) y = slideY(world, x, y, snap(y + my * STEP));
  return { x, y, face };
}
