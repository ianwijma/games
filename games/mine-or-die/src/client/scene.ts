/**
 * Reading the buildings out of the round for drawing: which are on screen, which way a belt's
 * surface turns, and what a belt or mine looks like right now. Pure; the renderer calls it.
 */
import type { ItemId } from "../items";
import { DIRS } from "../move";
import { WORLD } from "../tuning";
import type { ArmPhase, Building, MachineStatus, MineStatus, Rot } from "../types";
import { buildingOrigin, type WorldView } from "../world";
import { type BeltReader, BeltRuns } from "./beltruns";

/**
 * What a page draws besides the terrain and the buildings. The belts read the area's runs
 * (`BeltRuns`: items evenly spaced from the rate); mines and chests are keyed "chunk:index" and kept
 * current from the installed chunks (`mine` status and ore); arms are drawn from the chunk's mode
 * (idle, moving: a loop on the clock, holding at the front).
 */
export interface Pictures {
  belts: BeltReader;
  mines: ReadonlyMap<string, MineStatus>;
  /** The ore each mine takes, as the host last said. */
  ores: ReadonlyMap<string, ItemId>;
  /** Whether each chest said it is full. */
  chests: ReadonlyMap<string, boolean>;
  /** Each arm's last picture. */
  arms: ReadonlyMap<string, ArmPicture>;
  /** Each machine's status as the chunk stream last said it; absent: read the world's record. */
  machines?: ReadonlyMap<string, MachineStatus>;
}

/**
 * An arm as the host last said it (an `arm` event): the item in its hand (null: empty), its phase
 * (0 idle at the back, 1 swinging out, 2 waiting at the front, 3 swinging back) and the host tick
 * the phase began. A page animates the swing from `at`; at a cheat `rate` above 1 the swing runs
 * that many times as fast.
 */
export interface ArmPicture {
  item: ItemId | null;
  p: ArmPhase;
  at: number;
  /** A moving arm from the area's state: no swing event, the page plays the swing in a loop. */
  loop?: boolean;
}

export const NO_PICTURES: Pictures = {
  belts: new BeltRuns(),
  mines: new Map(),
  ores: new Map(),
  chests: new Map(),
  arms: new Map(),
};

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
