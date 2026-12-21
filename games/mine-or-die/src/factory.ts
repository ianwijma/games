/**
 * Mines, belts, splitters, combiners, arms and chests for one tick (spec 1B "Rules", "Mine output
 * tile", "Belt order"; spec 1C "Factory step order"). Pure and deterministic: the order of
 * everything is fixed by the chunk keys and tile indexes.
 *
 * Per tick: (1) mines advance their timers; one whose output tile is a chest puts its ore in when it
 * fits. (2) The belt pieces pull in `stepBelts` order (each tile after the tiles it feeds): a tile
 * sells its ready item into the pit when that is where it goes, then pulls from one feeder (its
 * turn round robin), then takes a mine's output. (3) Arms grab and drop. An item moved in one step
 * is not looked at again in the same tick.
 */
import { stepArm } from "./arm";
import { accepts, type BeltLink, enter, linkBelts, stepBelts } from "./beltflow";
import { chestFull, putInChest } from "./contents";
import { sellStack } from "./day";
import { takeOre } from "./edit";
import type { ItemId, Slot } from "./items";
import { inPort, KINDS, outputTile, sourceTile } from "./kinds";
import { TICK_RATE, TUNING } from "./tuning";
import type {
  ArmState,
  BeltTile,
  Building,
  BuildingKind,
  Event,
  MineState,
  MineStatus,
  Scratch,
  State,
} from "./types";
import { isPit, tileAt, type WorldView } from "./world";

export { outputTile };

const MINE_TICKS = TUNING.mineSecondsPerOre * TICK_RATE;
/** A belt picture is sent at most every 0.5 s per tile. */
const BELT_EVENT_TICKS = TICK_RATE / 2;
/** An unchanged picture is sent again at least this often (4 s), a few tiles per tick. */
export const PICTURE_REFRESH_TICKS = TICK_RATE * 4;

/** The tiles of a building with its origin at (x, y): a 2 x 2 has four, row by row; the rest one. */
export function footprint(kind: BuildingKind, x: number, y: number): { x: number; y: number }[] {
  if (KINDS[kind].size === 1) return [{ x, y }];
  return [
    { x, y },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x + 1, y: y + 1 },
  ];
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

/** Chunk keys, `cy` then `cx` ascending. */
export function chunkOrder(chunks: State["chunks"]): string[] {
  return Object.keys(chunks).sort((a, b) => {
    const [ax = 0, ay = 0] = a.split(",").map(Number);
    const [bx = 0, by = 0] = b.split(",").map(Number);
    return ay - by || ax - bx;
  });
}

const numeric = (a: string, b: string): number => Number(a) - Number(b);

function collect(state: State): {
  pieces: PieceRef[];
  mines: MineRef[];
  chests: ChestRef[];
  arms: ArmRef[];
} {
  const pieces: PieceRef[] = [];
  const mines: MineRef[] = [];
  const chests: ChestRef[] = [];
  const arms: ArmRef[] = [];
  for (const key of chunkOrder(state.chunks)) {
    const delta = state.chunks[key];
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
      }
    }
  }
  return { pieces, mines, chests, arms };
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

/** The same status as a picture event, and the scratch signature it is compared by. */
export function mineSig(status: MineStatus, ore: ItemId): string {
  return `${status}:${ore}`;
}

/** The signature an arm's picture is compared by. */
export const armSig = (arm: ArmState): string => `${arm.p}:${arm.i ?? ""}`;

/** An arm's picture event: its item, phase and the tick the phase began. */
export function armEvent(key: string, index: number, arm: ArmState, tick: number): Event {
  return {
    t: "arm",
    k: key,
    i: index,
    p: arm.p,
    at: tick - arm.t,
    ...(arm.i !== undefined && { item: arm.i }),
  };
}

/** One tick of every mine's progress; one whose output is a chest puts the ore in when it fits. */
function advanceMine(
  state: State,
  m: MineRef,
  emit: (e: Event) => void,
  chestAt: (x: number, y: number) => ChestRef | undefined,
  refused: Set<string>,
): void {
  const mine = m.rec;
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
    const chest = chestAt(out.x, out.y);
    if (!chest) return; // a belt piece pulls it (below); nothing else is a valid output (d209)
    if (putInChest(chest.rec, mine.held)) mine.held = null;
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
  switch (KINDS[b.kind].holds) {
    case "belt":
    case "split": {
      const rec = KINDS[b.kind].holds === "belt" ? delta?.belt?.[index] : delta?.split?.[index];
      const q = rec?.q ?? [];
      scratch.belts.set(id, { tick, sig: q.map((e) => e[0]).join(",") });
      emit({
        t: "belt",
        k: key,
        i: index,
        q: q.map((e) => [e[0], e[1]]),
        ...(rec?.r ? { r: rec.r } : {}),
      });
      return;
    }
    case "mine": {
      const mine = delta?.mine?.[index];
      if (!mine) return;
      const status = mineStatus(state, b, mine);
      scratch.mines.set(id, mineSig(status, mine.ore));
      emit({ t: "mine", k: key, i: index, status, ore: mine.ore });
      return;
    }
    case "chest": {
      const slots = delta?.chest?.[index];
      if (!slots) return;
      const full = chestFull(slots);
      scratch.chests.set(id, full);
      emit({ t: "chest", k: key, i: index, full });
      return;
    }
    case "arm": {
      const arm = delta?.arm?.[index];
      if (!arm) return;
      scratch.arms.set(id, armSig(arm));
      emit(armEvent(key, index, arm, tick));
      return;
    }
  }
}

/** One tick of the factory: mines, the belt pieces, arms. Emits the throttled pictures. */
export function stepFactory(
  state: State,
  scratch: Scratch,
  tick: number,
  emit: (e: Event) => void,
): void {
  const { pieces, mines, chests, arms } = collect(state);
  if (pieces.length === 0 && mines.length === 0 && chests.length === 0 && arms.length === 0) {
    return;
  }
  const side = state.settings.side;
  const at = (x: number, y: number): number => y * side + x;

  // Chests by tile, and the ones that refused something this tick (they say "Full").
  const chestTiles = new Map<number, ChestRef>();
  for (const ch of chests) chestTiles.set(at(ch.b.x, ch.b.y), ch);
  const chestAt = (x: number, y: number): ChestRef | undefined =>
    x < 0 || y < 0 || x >= side || y >= side ? undefined : chestTiles.get(at(x, y));
  const refused = new Set<string>();

  for (const m of mines) advanceMine(state, m, emit, chestAt, refused);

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

  // Items advance, then each tile in order sells, pulls from its feeder and takes a mine's output.
  const graph = linkBelts(
    pieces.map((r) => ({ x: r.b.x, y: r.b.y, rot: r.b.rot, kind: r.b.kind, tile: r.rec })),
    side,
    (x, y) => isPit(state, x, y),
  );
  stepBelts(
    graph,
    (item) => sellStack(state, { item, n: 1 }),
    (n: number, link: BeltLink) => {
      const d = pieces[n] as PieceRef;
      for (const { m, from } of mineInto.get(at(d.b.x, d.b.y)) ?? []) {
        if (m.rec.held === null || !accepts(link)) continue;
        if (inPort(d.b, from.x, from.y) < 0) continue;
        enter(link.q, m.rec.held);
        m.rec.held = null;
      }
    },
  );

  for (const a of arms) {
    const r = stepArm(state, a.b, a.rec);
    if (r.refused) refused.add(r.refused);
  }

  // A picture is sent when the tile's items (their kinds, in order) change, at most every half
  // second per tile; it carries every item and its place on the tile, and the guest glides them on.
  // Every picture is also sent again about every `PICTURE_REFRESH_TICKS`, one tile at a time
  // (staggered by its place in the order), so a guest that reloaded and holds a picture the host
  // never changes again is put right. The host cannot tell when a guest joins.
  pieces.forEach((r, n) => {
    const sig = r.rec.q.map((e) => e[0]).join(",");
    const last = scratch.belts.get(r.id);
    const same = (last ? last.sig : "") === sig;
    if (same && (n + tick) % PICTURE_REFRESH_TICKS !== 0) return;
    if (!same && last && tick - last.tick < BELT_EVENT_TICKS) return;
    scratch.belts.set(r.id, { tick, sig });
    emit({
      t: "belt",
      k: r.key,
      i: r.index,
      q: r.rec.q.map((e) => [e[0], e[1]]),
      ...(r.rec.r ? { r: r.rec.r } : {}),
    });
  });
  mines.forEach((m, n) => {
    const status = mineStatus(state, m.b, m.rec);
    const sig = mineSig(status, m.rec.ore);
    const last = scratch.mines.get(m.id);
    // A mine nobody has heard of is taken to be working (`place` and `setMineOre` say the rest).
    const same = last === undefined ? status === "working" : last === sig;
    if (same && (n + tick) % PICTURE_REFRESH_TICKS !== 0) return;
    scratch.mines.set(m.id, sig);
    emit({ t: "mine", k: m.key, i: m.index, status, ore: m.rec.ore });
  });
  chests.forEach((ch, n) => {
    const full = refused.has(ch.id) || chestFull(ch.rec);
    if ((scratch.chests.get(ch.id) ?? false) === full && (n + tick) % PICTURE_REFRESH_TICKS !== 0) {
      return;
    }
    scratch.chests.set(ch.id, full);
    emit({ t: "chest", k: ch.key, i: ch.index, full });
  });
  // An arm says every change of phase or item at once, and again now and then.
  arms.forEach((a, n) => {
    const sig = armSig(a.rec);
    const last = scratch.arms.get(a.id);
    const same = (last ?? "0:") === sig;
    if (same && (n + tick) % PICTURE_REFRESH_TICKS !== 0) return;
    scratch.arms.set(a.id, sig);
    emit(armEvent(a.key, a.index, a.rec, tick));
  });
}
