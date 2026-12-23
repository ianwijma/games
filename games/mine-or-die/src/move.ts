/**
 * One tick of walking. The host's `tick` and the page's `predict` both call `moveStep`, so they
 * agree to the last bit. The belt carry (1B, d159) lives inside it.
 *
 * Positions are multiples of 1/256, so a snapshot carries them exactly and a prediction that starts
 * from a snapshot replays the host.
 */
import { DIRS } from "./kinds";
import { TICK_RATE, TUNING } from "./tuning";
import type { Controls, Face } from "./types";
import { buildingOrigin, inMap, isBlocked, type WorldView } from "./world";

export interface Pose {
  x: number;
  y: number;
  face: Face;
}

/**
 * How a body walks: `speed` times the walking speed, and `ghost` ignores terrain, buildings and
 * other bodies (never the map edge). Normal play is `NORMAL_MODE`; the host and `predict` both pass
 * the mode explicitly, read from the same place (the player's state, or its snapshot row).
 */
export interface MoveMode {
  speed: number;
  ghost: boolean;
}

export const NORMAL_MODE: MoveMode = { speed: 1, ghost: false };

/** The mode of a player or a snapshot row's flags (`FLAG_*` bits); anything unset is normal. */
export function modeOf(p: { speed?: number; ghost?: boolean }): MoveMode {
  return p.speed === undefined && !p.ghost
    ? NORMAL_MODE
    : { speed: p.speed ?? 1, ghost: p.ghost === true };
}

/** Positions are kept on a grid of this many steps to a tile. */
export const POSITION_GRID = 256;

const STEP = TUNING.walkTilesPerSec / TICK_RATE;
const HALF = TUNING.playerHalf;

const snap = (v: number): number => Math.round(v * POSITION_GRID) / POSITION_GRID;

/**
 * True when a player's box centred at (x, y) touches no blocked tile. A ghost is stopped only by
 * the map edge.
 */
export function boxFree(world: WorldView, x: number, y: number, ghost = false): boolean {
  const x0 = Math.floor(x - HALF);
  const x1 = Math.floor(x + HALF);
  const y0 = Math.floor(y - HALF);
  const y1 = Math.floor(y + HALF);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (ghost ? !inMap(world, tx, ty) : isBlocked(world, tx, ty)) return false;
    }
  }
  return true;
}

/** The nearest tile centre (to the pose) that a player can stand on, rings outward; null if none. */
export function nearestFree(
  world: WorldView,
  x: number,
  y: number,
): { x: number; y: number } | null {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r <= world.settings.side && best === null; r++) {
    for (let ty = cy - r; ty <= cy + r; ty++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (Math.max(Math.abs(tx - cx), Math.abs(ty - cy)) !== r) continue;
        if (!inMap(world, tx, ty) || isBlocked(world, tx, ty)) continue;
        const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
  }
  // A ring can hold a nearer tile than the first one found; look one ring further for it.
  if (best) {
    const r = Math.ceil(Math.sqrt(bestD)) + 1;
    for (let ty = cy - r; ty <= cy + r; ty++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (!inMap(world, tx, ty) || isBlocked(world, tx, ty)) continue;
        const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
  }
  return best;
}

/** Moves along x to `to`, or up to the wall in front of it. `y` stays. */
function slideX(world: WorldView, x: number, y: number, to: number, ghost = false): number {
  if (boxFree(world, to, y, ghost)) return to;
  if (to > x) {
    const column = Math.floor(to + HALF);
    return Math.max(x, Math.floor((column - HALF) * POSITION_GRID) / POSITION_GRID);
  }
  const column = Math.floor(to - HALF);
  return Math.min(x, Math.ceil((column + 1 + HALF) * POSITION_GRID) / POSITION_GRID);
}

function slideY(world: WorldView, x: number, y: number, to: number, ghost = false): number {
  if (boxFree(world, x, to, ghost)) return to;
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
  /** Tiles the player's own input moved it (after collisions); a belt's carry is not in it. */
  walked: number;
}

export { DIRS };

/** Tiles a belt carries a player a tick (a multiple of 1/16, so on the position grid). */
const CARRY = TUNING.beltTilesPerSec / TICK_RATE;

/**
 * Cuts a step from `from` to (x, y) back where it would run into another body, which keeps the
 * sideways part (a slide), and notes the shove for the one walked into. Returns the end position.
 */
function bump(
  world: WorldView,
  from: Body,
  x: number,
  y: number,
  bodies: readonly Body[],
  self: number,
  pushes: Push[],
): Body {
  for (let i = 0; i < bodies.length; i++) {
    const o = bodies[i];
    if (i === self || !o) continue;
    const before = Math.sqrt((from.x - o.x) ** 2 + (from.y - o.y) ** 2);
    const reach = Math.min(TOUCH, before); // already overlapping: not deeper than it was
    const d = Math.sqrt((x - o.x) ** 2 + (y - o.y) ** 2);
    if (d >= reach) continue;
    const nx = d > 1e-9 ? (x - o.x) / d : (from.x - o.x) / before;
    const ny = d > 1e-9 ? (y - o.y) / d : (from.y - o.y) / before;
    const cut = reach - d;
    x = slideX(world, x, y, o.x + outward(nx * reach));
    y = slideY(world, x, y, o.y + outward(ny * reach));
    pushes.push({ seat: i, dx: -nx * cut * TUNING.pushShare, dy: -ny * cut * TUNING.pushShare });
  }
  return { x, y };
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
 *
 * `mode` (cheats): `speed` scales the walking step; a `ghost` skips every collision but the map
 * edge, steps through other bodies and shoves nobody. The belt carry stays.
 */
export function moveStepBodies(
  world: WorldView,
  pose: Pose,
  move: Controls,
  bodies: readonly Body[],
  self: number,
  mode: MoveMode = NORMAL_MODE,
): Moved {
  const { speed, ghost } = mode;
  const step = STEP * speed;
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
    if (mx !== 0) x = slideX(world, x, y, snap(x + mx * step), ghost);
    if (my !== 0) y = slideY(world, x, y, snap(y + my * step), ghost);
  }
  const pushes: Push[] = [];
  if (moving && !ghost) {
    const at = bump(world, pose, x, y, bodies, self, pushes);
    x = at.x;
    y = at.y;
  }
  const walked = Math.sqrt((x - pose.x) ** 2 + (y - pose.y) ** 2);
  // The belt under the player's centre carries it, resolved like a walk (d159, "Belt carry").
  const belt = buildingOrigin(world, Math.floor(x), Math.floor(y));
  if (belt && belt.kind === "belt") {
    const [dx, dy] = DIRS[belt.rot] as readonly [number, number];
    const from = { x, y };
    if (dx !== 0) x = slideX(world, x, y, snap(x + dx * CARRY), ghost);
    if (dy !== 0) y = slideY(world, x, y, snap(y + dy * CARRY), ghost);
    if (!ghost && (x !== from.x || y !== from.y)) {
      const at = bump(world, from, x, y, bodies, self, pushes);
      x = at.x;
      y = at.y;
    }
  }
  for (let i = 0; i < bodies.length && !ghost; i++) {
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
  if (x === pose.x && y === pose.y && face === pose.face) return { pose, pushes, walked };
  return { pose: { x, y, face }, pushes, walked };
}

/** `moveStepBodies` without anyone else around, or for a caller that ignores the shoves. */
export function moveStep(
  world: WorldView,
  pose: Pose,
  move: Controls,
  bodies: readonly Body[] = [],
  self = -1,
  mode: MoveMode = NORMAL_MODE,
): Pose {
  return moveStepBodies(world, pose, move, bodies, self, mode).pose;
}
