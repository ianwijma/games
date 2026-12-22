/**
 * Mines, belts, splitters, arms and chests for one tick (spec 1B "Rules", "Mine output
 * tile", "Belt order"; spec 1C "Factory step order"). Pure and deterministic: the order of
 * everything is fixed by the chunk keys and tile indexes.
 *
 * Per tick: (1) mines advance their timers; one whose output tile is a chest puts its ore in when it
 * fits. (2) Arms grab, swing and put into an inventory; one waiting in front of a belt piece offers
 * its item. (3) The belt pieces pull in `stepBelts` order (each tile after the tiles it feeds): a
 * tile sells its ready item into the pit when that is where it goes, then pulls from one feeder
 * (belt piece, mine or arm; its turn round robin). An item moved in one step is not looked at
 * again in the same tick: arms act before the pieces, so an item a piece took this tick is seen by
 * an arm next tick.
 */
import { armOffer, stepArm } from "./arm";
import { type BeltGraph, type External, linkBelts, stepBelts } from "./beltflow";
import { putInChest } from "./contents";
import { sellStack } from "./day";
import { takeOre } from "./edit";
import type { ItemId, Slot } from "./items";
import { inPort, KINDS, outputTile, sourceTile, tilesOf } from "./kinds";
import { stepMachine } from "./machine";
import { TICK_RATE, TUNING } from "./tuning";
import type {
  ArmState,
  BeltTile,
  Building,
  BuildingKind,
  Head,
  MachineState,
  MineState,
  MineStatus,
  Rot,
  World,
} from "./types";
import { isPit, tileAt, type WorldView } from "./world";

export { outputTile };

const MINE_TICKS = TUNING.mineSecondsPerOre * TICK_RATE;

/**
 * The tiles of a building with its anchor at (x, y) turned `rot`: a 2 x 2 has four, row by row; a
 * splitter its two lanes (the anchor, then the tile to its right); the rest one. `rot` only
 * matters to a splitter.
 */
export function footprint(
  kind: BuildingKind,
  x: number,
  y: number,
  rot: Rot = 0,
): { x: number; y: number }[] {
  return tilesOf(kind, x, y, rot);
}

interface Ref<T> {
  b: Building;
  rec: T;
  id: string;
  key: string;
  index: number;
}

type PieceRef = Ref<BeltTile>;
type MineRef = Ref<MineState>;
type ChestRef = Ref<Slot[]>;
type ArmRef = Ref<ArmState>;
type MachineRef = Ref<MachineState>;

/** Chunk keys, `cy` then `cx` ascending. */
export function chunkOrder(chunks: WorldView["chunks"]): string[] {
  return Object.keys(chunks).sort((a, b) => {
    const [ax = 0, ay = 0] = a.split(",").map(Number);
    const [bx = 0, by = 0] = b.split(",").map(Number);
    return ay - by || ax - bx;
  });
}

const numeric = (a: string, b: string): number => Number(a) - Number(b);

function collect(world: WorldView): {
  pieces: PieceRef[];
  mines: MineRef[];
  chests: ChestRef[];
  arms: ArmRef[];
  machines: MachineRef[];
} {
  const pieces: PieceRef[] = [];
  const mines: MineRef[] = [];
  const chests: ChestRef[] = [];
  const arms: ArmRef[] = [];
  const machines: MachineRef[] = [];
  for (const key of chunkOrder(world.chunks)) {
    const delta = world.chunks[key];
    if (!delta?.b) continue;
    for (const i of Object.keys(delta.b).sort(numeric)) {
      const b = delta.b[i] as Building;
      const index = Number(i);
      const id = `${key}:${i}`;
      switch (KINDS[b.kind].holds) {
        case "belt":
        case "split": {
          const rec = KINDS[b.kind].holds === "belt" ? delta.belt?.[i] : delta.split?.[i];
          if (rec) pieces.push({ b, rec, id, key, index });
          break;
        }
        case "mine": {
          const rec = delta.mine?.[i];
          if (rec) mines.push({ b, rec, id, key, index });
          break;
        }
        case "chest": {
          const rec = delta.chest?.[i];
          if (rec) chests.push({ b, rec, id, key, index });
          break;
        }
        case "arm": {
          const rec = delta.arm?.[i];
          if (rec) arms.push({ b, rec, id, key, index });
          break;
        }
        case "machine": {
          const rec = delta.machine?.[i];
          if (rec) machines.push({ b, rec, id, key, index });
          break;
        }
      }
    }
  }
  return { pieces, mines, chests, arms, machines };
}

/** The covered ore tile of kind `ore` with the most left, the first of equals. */
function fullestOre(state: WorldView, b: Building, ore: ItemId): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let most = 0;
  for (const t of footprint(b.kind, b.x, b.y)) {
    const tile = tileAt(state, t.x, t.y);
    if (tile.ore === ore && tile.left > most) {
      most = tile.left;
      best = t;
    }
  }
  return best;
}

/** What a mine's picture shows: held ore waits, used-up ore of its kind is empty, else it works. */
export function mineStatus(state: WorldView, b: Building, mine: MineState): MineStatus {
  if (mine.held !== null) return "waiting";
  if (mine.t >= MINE_TICKS && fullestOre(state, b, mine.ore) === null) return "empty";
  return "working";
}

/** The cheat time rate as the step reads it: the timed part runs this many times a host tick (at least 1). */
export const rateOf = (state: { rate?: number }): number =>
  Math.max(1, Math.min(TUNING.cheatRateMax, Math.floor(state.rate ?? 1)));

/** One tick of every mine's progress; one whose output is a chest puts the ore in when it fits. */
function advanceMine(
  world: World,
  m: MineRef,
  chestAt: (x: number, y: number) => ChestRef | undefined,
): void {
  const mine = m.rec;
  if (mine.held === null) {
    mine.t = Math.min(MINE_TICKS, mine.t + 1);
    if (mine.t >= MINE_TICKS) {
      const at = fullestOre(world, m.b, mine.ore);
      const item = at ? tileAt(world, at.x, at.y).ore : null;
      if (at && item) {
        takeOre(world, at.x, at.y);
        mine.held = item;
        mine.t = 0;
      }
    }
  }
  if (mine.held !== null) {
    const out = outputTile(m.b);
    const chest = chestAt(out.x, out.y);
    if (!chest) return; // a belt piece pulls it (below); nothing else is a valid output (d210)
    if (putInChest(chest.rec, mine.held)) mine.held = null;
  }
}

/**
 * What a tick reads of the buildings, derived from the world and kept between ticks (host only,
 * never saved): the buildings by kind in processing order, the lookups by tile, what the mines offer
 * to the belt pieces and the linked belt graph. `buildLayout` makes it from scratch; it is also the
 * reference the kept one must equal.
 */
export interface Layout {
  pieces: PieceRef[];
  mines: MineRef[];
  chests: ChestRef[];
  arms: ArmRef[];
  machines: MachineRef[];
  /** Belt piece (index in `pieces`) by tile. */
  pieceAt: Map<number, number>;
  chestAt: (x: number, y: number) => ChestRef | undefined;
  /** What the mines offer, by piece and input port (arms are added each tick: they move). */
  mineOffers: (External | undefined)[][];
  graph: BeltGraph;
  /** Nothing to step at all. */
  empty: boolean;
}

/** The layout of the world's buildings, made from scratch (the old per-tick computation). */
export function buildLayout(world: WorldView): Layout {
  const { pieces, mines, chests, arms, machines } = collect(world);
  const side = world.settings.side;
  const at = (x: number, y: number): number => y * side + x;

  // Chests by tile.
  const chestTiles = new Map<number, ChestRef>();
  for (const ch of chests) chestTiles.set(at(ch.b.x, ch.b.y), ch);
  const chestAt = (x: number, y: number): ChestRef | undefined =>
    x < 0 || y < 0 || x >= side || y >= side ? undefined : chestTiles.get(at(x, y));

  // The mines that push onto a tile, with the tile they push from (a belt piece takes them only by
  // one of its input sides).
  const mineInto = new Map<number, { m: MineRef; from: { x: number; y: number } }[]>();
  for (const m of mines) {
    const o = outputTile(m.b);
    if (o.x < 0 || o.y < 0 || o.x >= side || o.y >= side) continue; // off the map: no output
    const list = mineInto.get(at(o.x, o.y)) ?? [];
    list.push({ m, from: sourceTile(m.b, "front") });
    mineInto.set(at(o.x, o.y), list);
  }

  const pieceAt = new Map<number, number>();
  pieces.forEach((r, n) => {
    for (const t of tilesOf(r.b.kind, r.b.x, r.b.y, r.b.rot)) pieceAt.set(at(t.x, t.y), n);
  });
  const mineOffers: (External | undefined)[][] = [];
  for (const [tile, list] of mineInto) {
    const n = pieceAt.get(tile);
    if (n === undefined) continue;
    for (const { m, from } of list) {
      const port = inPort((pieces[n] as PieceRef).b, from.x, from.y);
      if (port < 0) continue;
      const row = mineOffers[n] ?? [];
      mineOffers[n] = row;
      row[port] = {
        peek: () => m.rec.held,
        take: () => {
          m.rec.held = null;
        },
      };
    }
  }

  const graph = linkBelts(
    pieces.map((r) => ({ x: r.b.x, y: r.b.y, rot: r.b.rot, kind: r.b.kind, tile: r.rec })),
    side,
    (x, y) => isPit(world, x, y),
  );
  const empty =
    pieces.length === 0 &&
    mines.length === 0 &&
    chests.length === 0 &&
    arms.length === 0 &&
    machines.length === 0;
  return { pieces, mines, chests, arms, machines, pieceAt, chestAt, mineOffers, graph, empty };
}

const layouts = new WeakMap<object, Layout>();

/**
 * Something about the buildings changed: one was placed, removed or turned, or a record of one was
 * replaced. Every such change calls this (build.ts, the test rig); the next tick links again. Trees,
 * ore and the items on belts do not matter here: the layout reads where buildings are and which way
 * they face, and takes the belts' queues fresh each tick.
 */
export function touchBuildings(world: object): void {
  layouts.delete(world);
}

/** The kept layout of a world, made again when the buildings changed since. */
export function layoutOf(world: World): Layout {
  let layout = layouts.get(world);
  if (!layout) {
    layout = buildLayout(world);
    layouts.set(world, layout);
  }
  return layout;
}

/**
 * One tick of the factory: mines, the belt pieces, arms. It changes the world only; nothing is
 * emitted (a seat sees the factory through its area, 2C). Money from the pit goes to the head.
 */
export function stepFactory(head: Head, world: World): void {
  const layout = layoutOf(world);
  if (layout.empty) return;
  const { mines, arms, machines, pieceAt, graph } = layout;
  const side = world.settings.side;

  for (const m of mines) advanceMine(world, m, layout.chestAt);
  for (const m of machines) stepMachine(m.b, m.rec);

  // Arms first: they grab and swing, and put into an inventory straight away. One waiting in front
  // of a belt piece offers its item to the graph below, so it takes its turn like a belt does.
  for (const a of arms) stepArm(world, a.b, a.rec);

  // The mines and arms that offer an item to a belt piece, by piece and input port: they are
  // feeders in the round robin like any belt. The mines' offers are kept; an arm's is made now and
  // goes into a copy of its row (it replaces a mine's on the same port).
  let externals = layout.mineOffers;
  const copied = new Set<number>();
  for (const a of arms) {
    const o = armOffer(world, a.b, a.rec);
    if (!o) continue;
    const n = pieceAt.get(o.target.y * side + o.target.x);
    if (n === undefined) continue;
    if (externals === layout.mineOffers) externals = layout.mineOffers.slice();
    if (!copied.has(n)) {
      copied.add(n);
      externals[n] = [...(layout.mineOffers[n] ?? [])];
    }
    (externals[n] as (External | undefined)[])[o.port] = {
      peek: () => a.rec.i,
      take: () => {
        delete a.rec.i;
        a.rec.p = 3;
        a.rec.t = 0;
      },
    };
  }

  // A queue can be replaced (a grab, a test); the graph reads the tile's own each tick.
  for (const l of graph.links) l.q = l.tile.q;
  // Items advance, then each tile in order sells, pulls from one feeder (belt piece, mine or arm).
  stepBelts(graph, (item) => sellStack(head, world, { item, n: 1 }), externals);
}

/** One tick as the old code did it, linking from scratch: the reference the kept layout must equal. */
export function stepFactoryFresh(head: Head, world: World): void {
  touchBuildings(world);
  stepFactory(head, world);
}
