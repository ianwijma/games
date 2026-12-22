/**
 * The host-only world (2C): built in the worker from the round's seed or from a loaded save, never
 * JSON-cloned, never sent whole. This file makes it, reads its parts and writes the save's copy;
 * the rules change it in place through `ctx.world`.
 */
import type { PlayerId } from "@games/game";
import { newAreaWorld } from "./area/state";
import { emptySamples } from "./day";
import { OVERLAY_TREE, type Tile } from "./gen";
import { emptyInventory } from "./inventory";
import { ORE_ITEMS, type Slot } from "./items";
import { createOverview } from "./overview";
import { emptyMarket } from "./prices";
import { WORLD } from "./tuning";
import type { World, WorldData, WorldSettings } from "./types";
import { chunkKey, tileAt } from "./world";

const own = <T>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

/** A new world's data: no changes yet, nothing carried. */
export function newWorldData(seed: number, settings: WorldSettings): WorldData {
  return {
    seed,
    settings: { side: settings.side, orePlenty: settings.orePlenty },
    chunks: {},
    nextId: 1,
    inv: {},
    charInv: {},
    samples: emptySamples([], 0),
    reports: {},
    beltTick: 0,
    market: emptyMarket(),
  };
}

/**
 * The tile of a chunk the world has changes for, as it is now, in the generator's shape; undefined
 * for a chunk with no changes (the overview then asks the generator's point query).
 */
function readTileOf(world: World, x: number, y: number): Tile | undefined {
  const chunk = WORLD.chunk;
  if (!world.chunks[chunkKey(Math.floor(x / chunk), Math.floor(y / chunk))]) return undefined;
  const t = tileAt(world, x, y);
  const ore = t.ore === null ? 0 : ORE_ITEMS.indexOf(t.ore) + 1;
  // A young tree is a tree on the overview.
  const tree = t.tree || t.young > 0;
  return { ground: t.ground, overlay: tree ? OVERLAY_TREE : ore, amount: t.left };
}

/**
 * The live world from its data (a new round's, or a loaded save's). The overview is made at once and
 * counts the buildings that stand; its grid is built on the first request (a touch does nothing
 * before that).
 */
export function createWorld(data: WorldData): World {
  const world: World = {
    ...data,
    // Replaced below: it reads the world it belongs to.
    overview: undefined as never,
    area: newAreaWorld(),
    jsonCalls: 0,
    toJSON() {
      world.jsonCalls++;
      return {};
    },
  };
  world.overview = createOverview({
    side: data.settings.side,
    seed: data.seed,
    orePlenty: data.settings.orePlenty,
    readTile: (x, y) => readTileOf(world, x, y),
  });
  for (const delta of Object.values(world.chunks)) {
    for (const b of Object.values(delta.b ?? {})) world.overview.buildingAdded(b.x, b.y);
  }
  return world;
}

/** The world's data as a save copy: serialised once, at a capture, never on a save tick. */
export function dataOf(world: World): WorldData {
  return structuredClone({
    seed: world.seed,
    settings: world.settings,
    chunks: world.chunks,
    nextId: world.nextId,
    inv: world.inv,
    charInv: world.charInv,
    samples: world.samples,
    reports: world.reports,
    beltTick: world.beltTick,
    market: world.market,
  });
}

/** A player's or bot's items. A record the world has none of yet starts empty. */
export function invOf(world: Pick<WorldData, "inv">, id: PlayerId): Slot[] {
  let inv = own(world.inv, id);
  if (!inv) {
    inv = emptyInventory();
    world.inv[id] = inv;
  }
  return inv;
}

/** An unassigned character's items. A record the world has none of yet starts empty. */
export function charInvOf(world: Pick<WorldData, "charInv">, id: string): Slot[] {
  let inv = own(world.charInv, id);
  if (!inv) {
    inv = emptyInventory();
    world.charInv[id] = inv;
  }
  return inv;
}
