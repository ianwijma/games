/**
 * Planting (3B, "Planting"): a sapling becomes a young tree that blocks walking and building and
 * grows up while the factory runs. `plantProblem` is pure and only reads the world, so a page could
 * ask the same question; only the host calls `plant` and `stepGrowth`.
 */
import { GameError, type PlayerId } from "@games/game";
import { bodiesOf, standsOn } from "./build";
import { countAction } from "./day";
import { plantTree } from "./edit";
import { GROUND } from "./gen";
import { DIRS } from "./kinds";
import { M } from "./messages";
import { GROW_TICKS, TUNING } from "./tuning";
import type { Action, Head, PlayerHead, World } from "./types";
import { buildingAt, closedPocket, inMap, isBlocked, isPit, tileAt, type WorldView } from "./world";
import { invOf } from "./worldstate";

type Point = { x: number; y: number };

/**
 * Why a sapling cannot go on tile (x, y), or null when it can. In this order: out of reach, a tile
 * that cannot hold a tree, someone standing there, and a planting that would shut someone in.
 * `bodies` are everyone's bodies (`bodiesOf`).
 */
export function plantProblem(
  world: WorldView,
  who: Point,
  bodies: readonly Point[],
  x: number,
  y: number,
): string | null {
  const dx = x + 0.5 - who.x;
  const dy = y + 0.5 - who.y;
  const reach = TUNING.buildReachTiles;
  // Reach first: a far-away tile never makes the host build its chunk.
  if (dx * dx + dy * dy > reach * reach) return M.tooFar;
  if (!inMap(world, x, y) || isPit(world, x, y) || buildingAt(world, x, y)) {
    return M.cannotPlantThere;
  }
  const tile = tileAt(world, x, y);
  // Ore left in the tile refuses: a tap there means mining, and the ore would hide the tree.
  if (tile.ground !== GROUND || tile.tree || tile.young > 0 || tile.ore !== null) {
    return M.cannotPlantThere;
  }
  if (standsOn(bodies, x, y)) return M.playerInTheWay;
  return shutsInSomeone(world, bodies, x, y) ? M.shutsIn : null;
}

/**
 * Whether a tree on this open tile would close a small pocket around someone: flood from each open
 * side with the tile blocked. A pocket that was closed before is none of this rule's business.
 */
function shutsInSomeone(world: WorldView, bodies: readonly Point[], x: number, y: number): boolean {
  if (closedPocket(world, x, y) !== null) return false;
  const side = world.settings.side;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (isBlocked(world, nx, ny)) continue;
    const pocket = closedPocket(world, nx, ny, { x, y });
    if (pocket === null) continue;
    if (bodies.some((b) => pocket.has(Math.floor(b.y) * side + Math.floor(b.x)))) return true;
  }
  return false;
}

/** A sapling from a slot onto a tile (phase "day"): the slot is checked first, then the tile. */
export function plant(
  head: Head,
  world: World,
  actor: PlayerId,
  p: PlayerHead,
  a: Extract<Action, { type: "plant" }>,
): void {
  const inv = invOf(world, actor);
  const slot = Number.isInteger(a.slot) ? inv[a.slot] : undefined;
  if (!slot) throw new GameError(M.nothingInSlot);
  if (slot.item !== "sapling") throw new GameError(M.slotChanged);
  const problem = plantProblem(world, p, bodiesOf(head), a.x, a.y);
  if (problem) throw new GameError(problem);
  // Cheat `free`: the sapling is not used up.
  if (!p.free) inv[a.slot] = slot.n <= 1 ? null : { item: slot.item, n: slot.n - 1 };
  plantTree(world, a.x, a.y, GROW_TICKS);
  countAction(world, actor);
}

/**
 * One tick of growth for every young tree: the time left goes down by one and a tree at 0 is full.
 * Called once in `stepClock`, so trees grow exactly while the factory advances: never in the
 * day's end, never while the room waits or is paused, faster at a cheat rate. It reads no clock.
 */
export function stepGrowth(world: Pick<World, "chunks">): void {
  for (const delta of Object.values(world.chunks)) {
    const grow = delta.grow;
    if (!grow) continue;
    for (const index of Object.keys(grow)) {
      const left = (grow[index] as number) - 1;
      if (left > 0) {
        grow[index] = left;
        continue;
      }
      delete grow[index];
      const trees = delta.trees ?? {};
      delta.trees = trees;
      trees[index] = 1;
    }
    if (Object.keys(grow).length === 0) delete delta.grow;
  }
}
