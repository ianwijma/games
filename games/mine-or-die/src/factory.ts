/**
 * Mines, belts and chests for one tick (spec 1B "Rules", "Mine output tile", "Belt order"). Pure and
 * deterministic: the order of everything is fixed by the chunk keys and tile indexes.
 *
 * Belts work by pulling: each belt tile, in one fixed order, sells its front item if it points
 * into the pit (or offers it to the chest it points at), then takes from the belt behind it, the one
 * on its left and the one on its right (in that order), then from a mine that outputs onto it, while
 * it has room. A mine whose output tile is a chest puts its ore in the chest when it fits.
 */
import { canEnter, enter, linkBelts, stepBelts } from "./beltflow";
import { chestFull, putInChest } from "./contents";
import { sellStack } from "./day";
import { takeOre } from "./edit";
import type { ItemId, Slot } from "./items";
import { DIRS } from "./move";
import { TICK_RATE, TUNING } from "./tuning";
import type { BeltTile, Building, Event, MineState, MineStatus, Scratch, State } from "./types";
import { isPit, tileAt } from "./world";

const MINE_TICKS = TUNING.mineSecondsPerOre * TICK_RATE;
/** A belt picture is sent at most every 0.5 s per tile. */
const BELT_EVENT_TICKS = TICK_RATE / 2;
/** An unchanged picture is sent again at least this often (4 s), a few tiles per tick. */
export const PICTURE_REFRESH_TICKS = TICK_RATE * 4;

/** The tile in front of a mine's output side (spec "Mine output tile"). */
export function outputTile(b: Building): { x: number; y: number } {
  switch (b.rot) {
    case 0:
      return { x: b.x + 2, y: b.y };
    case 1:
      return { x: b.x + 1, y: b.y + 2 };
    case 2:
      return { x: b.x - 1, y: b.y + 1 };
    default:
      return { x: b.x, y: b.y - 1 };
  }
}

/** The four tiles of a mine or the one of a belt or a chest, row by row. */
export function footprint(
  kind: Building["kind"],
  x: number,
  y: number,
): { x: number; y: number }[] {
  if (kind !== "mine") return [{ x, y }];
  return [
    { x, y },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x + 1, y: y + 1 },
  ];
}

interface BeltRef {
  b: Building;
  belt: BeltTile;
  id: string;
  key: string;
  index: number;
}

interface MineRef {
  b: Building;
  mine: MineState;
  id: string;
  key: string;
  index: number;
}

interface ChestRef {
  b: Building;
  slots: Slot[];
  id: string;
  key: string;
  index: number;
}

/** Chunk keys, `cy` then `cx` ascending. */
export function chunkOrder(chunks: State["chunks"]): string[] {
  return Object.keys(chunks).sort((a, b) => {
    const [ax = 0, ay = 0] = a.split(",").map(Number);
    const [bx = 0, by = 0] = b.split(",").map(Number);
    return ay - by || ax - bx;
  });
}

const numeric = (a: string, b: string): number => Number(a) - Number(b);

function collect(state: State): { belts: BeltRef[]; mines: MineRef[]; chests: ChestRef[] } {
  const belts: BeltRef[] = [];
  const mines: MineRef[] = [];
  const chests: ChestRef[] = [];
  for (const key of chunkOrder(state.chunks)) {
    const delta = state.chunks[key];
    if (!delta?.b) continue;
    for (const i of Object.keys(delta.b).sort(numeric)) {
      const b = delta.b[i] as Building;
      const index = Number(i);
      const id = `${key}:${i}`;
      if (b.kind === "belt") {
        const belt = delta.belt?.[i];
        if (belt) belts.push({ b, belt, id, key, index });
      } else if (b.kind === "mine") {
        const mine = delta.mine?.[i];
        if (mine) mines.push({ b, mine, id, key, index });
      } else {
        const slots = delta.chest?.[i];
        if (slots) chests.push({ b, slots, id, key, index });
      }
    }
  }
  return { belts, mines, chests };
}

/** The covered ore tile of kind `ore` with the most left, the first of equals. */
function fullestOre(state: State, b: Building, ore: ItemId): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let most = 0;
  for (const t of [
    { x: b.x, y: b.y },
    { x: b.x + 1, y: b.y },
    { x: b.x, y: b.y + 1 },
    { x: b.x + 1, y: b.y + 1 },
  ]) {
    const tile = tileAt(state, t.x, t.y);
    if (tile.ore === ore && tile.left > most) {
      most = tile.left;
      best = t;
    }
  }
  return best;
}

/** What a mine's picture shows: held ore waits, used-up ore of its kind is empty, else it works. */
export function mineStatus(state: State, b: Building, mine: MineState): MineStatus {
  if (mine.held !== null) return "waiting";
  if (mine.t >= MINE_TICKS && fullestOre(state, b, mine.ore) === null) return "empty";
  return "working";
}

/** The same status as a picture event, and the scratch signature it is compared by. */
export function mineSig(status: MineStatus, ore: ItemId): string {
  return `${status}:${ore}`;
}

/**
 * One tick of every mine's progress; a mine whose output is the pit sells at once, one whose output
 * is a chest puts the ore in when it fits (`chestAt` finds the chest on a tile; a refusal is noted).
 */
function advanceMine(
  state: State,
  m: MineRef,
  emit: (e: Event) => void,
  chestAt: (x: number, y: number) => ChestRef | undefined,
  refused: Set<string>,
): void {
  const mine = m.mine;
  if (mine.held === null) {
    mine.t = Math.min(MINE_TICKS, mine.t + 1);
    if (mine.t >= MINE_TICKS) {
      const at = fullestOre(state, m.b, mine.ore);
      const item = at ? tileAt(state, at.x, at.y).ore : null;
      if (at && item) {
        takeOre(state, at.x, at.y, emit);
        mine.held = item;
        mine.t = 0;
      }
    }
  }
  if (mine.held !== null) {
    const out = outputTile(m.b);
    if (isPit(state, out.x, out.y)) {
      sellStack(state, { item: mine.held, n: 1 });
      mine.held = null;
      return;
    }
    const chest = chestAt(out.x, out.y);
    if (!chest) return;
    if (putInChest(chest.slots, mine.held)) mine.held = null;
    else refused.add(chest.id);
  }
}

/**
 * A building's picture right now, sent at once (a place, a grab, a new ore) instead of waiting for
 * the throttled pictures of the tick; the scratch learns what was said, so the tick says no more.
 */
export function emitPicture(
  state: State,
  scratch: Scratch,
  tick: number,
  b: Building,
  key: string,
  index: number,
  emit: (e: Event) => void,
): void {
  const delta = state.chunks[key];
  const id = `${key}:${index}`;
  if (b.kind === "belt") {
    const q = delta?.belt?.[index]?.q ?? [];
    scratch.belts.set(id, { tick, sig: q.map((e) => e[0]).join(",") });
    emit({ t: "belt", k: key, i: index, q: q.map((e) => [e[0], e[1]]) });
  } else if (b.kind === "mine") {
    const mine = delta?.mine?.[index];
    if (!mine) return;
    const status = mineStatus(state, b, mine);
    scratch.mines.set(id, mineSig(status, mine.ore));
    emit({ t: "mine", k: key, i: index, status, ore: mine.ore });
  } else {
    const slots = delta?.chest?.[index];
    if (!slots) return;
    const full = chestFull(slots);
    scratch.chests.set(id, full);
    emit({ t: "chest", k: key, i: index, full });
  }
}

/** One tick of the factory: mines, then belts. Emits the throttled pictures. */
export function stepFactory(
  state: State,
  scratch: Scratch,
  tick: number,
  emit: (e: Event) => void,
): void {
  const { belts, mines, chests } = collect(state);
  if (belts.length === 0 && mines.length === 0 && chests.length === 0) return;
  const side = state.settings.side;
  const at = (x: number, y: number): number => y * side + x;

  // Chests by tile, and the ones that refused something this tick (they say "Full").
  const chestTiles = new Map<number, ChestRef>();
  for (const ch of chests) chestTiles.set(at(ch.b.x, ch.b.y), ch);
  const chestAt = (x: number, y: number): ChestRef | undefined =>
    x < 0 || y < 0 || x >= side || y >= side ? undefined : chestTiles.get(at(x, y));
  const refused = new Set<string>();
  const refusedBelts = new Set<number>();

  for (const m of mines) advanceMine(state, m, emit, chestAt, refused);

  const mineInto = new Map<number, MineRef[]>();
  for (const m of mines) {
    const o = outputTile(m.b);
    if (o.x < 0 || o.y < 0 || o.x >= side || o.y >= side) continue; // off the map: no output
    const list = mineInto.get(at(o.x, o.y)) ?? [];
    list.push(m);
    mineInto.set(at(o.x, o.y), list);
  }

  // Items advance, then each tile in order sells, pulls from its feeders and takes a mine's output.
  const graph = linkBelts(
    belts.map((r) => ({ x: r.b.x, y: r.b.y, rot: r.b.rot, q: r.belt.q })),
    side,
    (x, y) => isPit(state, x, y),
    (x, y) => chestAt(x, y) !== undefined,
  );
  stepBelts(
    graph,
    (item) => sellStack(state, { item, n: 1 }),
    (n) => {
      const d = belts[n] as BeltRef;
      // A mine's output counts as a feeder after the belts, unless this belt faces back at it.
      for (const m of mineInto.get(at(d.b.x, d.b.y)) ?? []) {
        if (m.mine.held === null || !canEnter(d.belt.q)) continue;
        if (d.b.rot === (m.b.rot + 2) % 4) continue;
        enter(d.belt.q, m.mine.held);
        m.mine.held = null;
      }
    },
    // A chest takes from any side while it has room; a refused item waits at the end of its belt.
    (n, item) => {
      const d = belts[n] as BeltRef;
      const [dx, dy] = DIRS[d.b.rot] as readonly [number, number];
      const chest = chestAt(d.b.x + dx, d.b.y + dy);
      if (!chest) return false;
      if (putInChest(chest.slots, item)) return true;
      refused.add(chest.id);
      refusedBelts.add(n);
      return false;
    },
  );

  // A picture is sent when the tile's items (their kinds, in order) change, at most every half
  // second per tile; it carries every item and its place on the tile, and the guest glides them on.
  // Every picture is also sent again about every `PICTURE_REFRESH_TICKS`, one tile at a time
  // (staggered by its place in the order), so a guest that reloaded and holds a picture the host
  // never changes again is put right. The host cannot tell when a guest joins.
  belts.forEach((r, n) => {
    // A refusal by a chest is part of the picture: the guest may have let the item in.
    const sig = r.belt.q.map((e) => e[0]).join(",") + (refusedBelts.has(n) ? "!" : "");
    const last = scratch.belts.get(r.id);
    const same = (last ? last.sig : "") === sig;
    if (same && (n + tick) % PICTURE_REFRESH_TICKS !== 0) return;
    if (!same && last && tick - last.tick < BELT_EVENT_TICKS) return;
    scratch.belts.set(r.id, { tick, sig });
    emit({ t: "belt", k: r.key, i: r.index, q: r.belt.q.map((e) => [e[0], e[1]]) });
  });
  mines.forEach((m, n) => {
    const status = mineStatus(state, m.b, m.mine);
    const sig = mineSig(status, m.mine.ore);
    const last = scratch.mines.get(m.id);
    // A mine nobody has heard of is taken to be working (`place` and `setMineOre` say the rest).
    const same = last === undefined ? status === "working" : last === sig;
    if (same && (n + tick) % PICTURE_REFRESH_TICKS !== 0) return;
    scratch.mines.set(m.id, sig);
    emit({ t: "mine", k: m.key, i: m.index, status, ore: m.mine.ore });
  });
  chests.forEach((ch, n) => {
    const full = refused.has(ch.id) || chestFull(ch.slots);
    if ((scratch.chests.get(ch.id) ?? false) === full && (n + tick) % PICTURE_REFRESH_TICKS !== 0) {
      return;
    }
    scratch.chests.set(ch.id, full);
    emit({ t: "chest", k: ch.key, i: ch.index, full });
  });
}
