/**
 * Reading the buildings out of the round for drawing: which are on screen, which way a belt's
 * surface turns, and what a belt or mine looks like right now. Pure; the renderer calls it.
 */
import type { ItemId } from "../items";
import { DIRS } from "../move";
import { TUNING, WORLD } from "../tuning";
import type { Building, MineStatus, Rot } from "../types";
import { buildingOrigin, type WorldView } from "../world";

/** What one belt tile looks like: its front item and whether it moves or is backed up. */
export interface BeltPicture {
  item: ItemId | null;
  moving: boolean;
}

/** Host events keep these current on every device (`belt` and `mine` events). Keyed "chunk:index". */
export interface Pictures {
  belts: ReadonlyMap<string, BeltPicture>;
  mines: ReadonlyMap<string, MineStatus>;
}

export const NO_PICTURES: Pictures = { belts: new Map(), mines: new Map() };

/** The key a picture is stored under. */
export const pictureKey = (k: string, i: number): string => `${k}:${i}`;

/** Every building whose origin lies in the tile box (inclusive), in chunk order. */
export function buildingsIn(
  world: WorldView,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Building[] {
  const out: Building[] = [];
  const c = WORLD.chunk;
  for (let cy = Math.floor(y0 / c); cy <= Math.floor(y1 / c); cy++) {
    for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++) {
      const b = world.chunks[`${cx},${cy}`]?.b;
      if (!b) continue;
      for (const key of Object.keys(b)) {
        const building = b[key] as Building;
        if (building.x >= x0 && building.x <= x1 && building.y >= y0 && building.y <= y1) {
          out.push(building);
        }
      }
    }
  }
  return out;
}

const belt = (world: WorldView, x: number, y: number): Building | null => {
  if (x < 0 || y < 0) return null;
  const b = buildingOrigin(world, x, y);
  return b && b.kind === "belt" ? b : null;
};

/**
 * The turn a belt's surface is drawn with (the art's `from`): the direction of the belt that feeds
 * it. Null when a belt feeds it from behind or nothing feeds it (a straight belt); otherwise the side
 * belt on the left, then the one on the right, as the rules take them in order.
 */
export function beltFrom(world: WorldView, b: Building): Rot | null {
  const rot = b.rot;
  const [dx, dy] = DIRS[rot] as readonly [number, number];
  const behind = belt(world, b.x - dx, b.y - dy);
  if (behind && behind.rot === rot) return null;
  const left = belt(world, b.x + dy, b.y - dx);
  if (left && left.rot === (((rot + 1) % 4) as Rot)) return left.rot;
  const right = belt(world, b.x - dy, b.y + dx);
  if (right && right.rot === (((rot + 3) % 4) as Rot)) return right.rot;
  return null;
}

/** The picture of a belt tile: from the host's events, else the contents the copy holds. */
export function beltPicture(
  world: WorldView,
  pics: Pictures,
  k: string,
  i: number,
): BeltPicture | null {
  const seen = pics.belts.get(pictureKey(k, i));
  if (seen) return seen;
  const tile = world.chunks[k]?.belt?.[i];
  const front = tile?.q[0];
  return front ? { item: front[0], moving: tile.t < TUNING.beltTicksPerItem } : null;
}
