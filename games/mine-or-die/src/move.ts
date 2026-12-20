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

/** Where a player stands, as the others see it. */
export interface Body {
  x: number;
  y: number;
}

/** A shove for the player in `seat` (index into the bodies), in tiles. */
export interface Push {
  seat: number;
  dx: number;
  dy: number;
}

const TOUCH = 2 * TUNING.playerRadius;
/** Overlaps smaller than this are left alone, so a body at rest next to another never twitches. */
const OVERLAP_EPS = 1 / 128;

/** Rounds away from zero to the position grid, so a body placed at a distance is never inside it. */
const outward = (v: number): number =>
  Math.sign(v) * (Math.ceil(Math.abs(v) * POSITION_GRID) / POSITION_GRID);

/** Moves a body by (dx, dy) as far as the terrain lets it: never into water, rock, a tree or the pit. */
export function shove(world: WorldView, body: Body, dx: number, dy: number): Body {
  let { x, y } = body;
  if (dx !== 0) x = slideX(world, x, y, x + outward(dx));
  if (dy !== 0) y = slideY(world, x, y, y + outward(dy));
  return { x, y };
}

export interface Moved {
  pose: Pose;
  /** Shoves for the players walked into; the host applies them, a prediction ignores them. */
  pushes: Push[];
}

/**
 * One tick of walking among other players. `bodies` holds every seat's position in seat order and
 * `self` is this player's index in it (its own entry is skipped).
 *
 * 1. Walking stops at water, mountains, trees and the pit, and slides along them one axis at a time.
 *    A held vector longer than 1 is scaled down to 1. The facing follows the stronger axis and stays
 *    when nothing is held.
 * 2. Players are round bodies (`playerRadius`). A step that would take this body into another is
 *    cut back to where they touch, which keeps the sideways part: a slide. The distance cut off
 *    shoves the other player a little (`pushShare`), so a push is slow, never a run-through. A pair
 *    already overlapping may not get deeper.
 * 3. Bodies that overlap are parted a few ticks at a time (`separateShare`, at most `separateMax`).
 *    Exactly the same spot: the lower seat goes west, the higher east.
 *
 * Every correction goes through the terrain collision again. No randomness, fixed seat order.
 */
export function moveStepBodies(
  world: WorldView,
  pose: Pose,
  move: Controls,
  bodies: readonly Body[],
  self: number,
): Moved {
  let mx = move.x;
  let my = move.y;
  const moving = mx !== 0 || my !== 0;
  let face = pose.face;
  let x = pose.x;
  let y = pose.y;
  if (moving) {
    const len2 = mx * mx + my * my;
    if (len2 > 1) {
      const len = Math.sqrt(len2);
      mx /= len;
      my /= len;
    }
    face = Math.abs(mx) >= Math.abs(my) ? (mx > 0 ? 0 : 2) : my > 0 ? 1 : 3;
    if (mx !== 0) x = slideX(world, x, y, snap(x + mx * STEP));
    if (my !== 0) y = slideY(world, x, y, snap(y + my * STEP));
  }
  const pushes: Push[] = [];
  if (moving) {
    for (let i = 0; i < bodies.length; i++) {
      const o = bodies[i];
      if (i === self || !o) continue;
      const before = Math.sqrt((pose.x - o.x) ** 2 + (pose.y - o.y) ** 2);
      const reach = Math.min(TOUCH, before); // already overlapping: not deeper than it was
      const d = Math.sqrt((x - o.x) ** 2 + (y - o.y) ** 2);
      if (d >= reach) continue;
      const nx = d > 1e-9 ? (x - o.x) / d : (pose.x - o.x) / before;
      const ny = d > 1e-9 ? (y - o.y) / d : (pose.y - o.y) / before;
      const cut = reach - d;
      x = slideX(world, x, y, o.x + outward(nx * reach));
      y = slideY(world, x, y, o.y + outward(ny * reach));
      pushes.push({ seat: i, dx: -nx * cut * TUNING.pushShare, dy: -ny * cut * TUNING.pushShare });
    }
  }
  for (let i = 0; i < bodies.length; i++) {
    const o = bodies[i];
    if (i === self || !o) continue;
    const dx = x - o.x;
    const dy = y - o.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= TOUCH - OVERLAP_EPS) continue;
    const nx = d > 1e-9 ? dx / d : self < i ? -1 : 1;
    const ny = d > 1e-9 ? dy / d : 0;
    const by = Math.min((TOUCH - d) * TUNING.separateShare, TUNING.separateMax);
    const moved = shove(world, { x, y }, nx * by, ny * by);
    x = moved.x;
    y = moved.y;
  }
  if (x === pose.x && y === pose.y && face === pose.face) return { pose, pushes };
  return { pose: { x, y, face }, pushes };
}

/** `moveStepBodies` without anyone else around, or for a caller that ignores the shoves. */
export function moveStep(
  world: WorldView,
  pose: Pose,
  move: Controls,
  bodies: readonly Body[] = [],
  self = -1,
): Pose {
  return moveStepBodies(world, pose, move, bodies, self).pose;
}
