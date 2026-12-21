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
import { type External, linkBelts, stepBelts } from "./beltflow";
import { chestFull, putInChest } from "./contents";
import { sellStack } from "./day";
import { takeOre } from "./edit";
import type { ItemId, Slot } from "./items";
import { inPort, KINDS, outputTile, sourceTile, tilesOf } from "./kinds";
import { TICK_RATE, TUNING } from "./tuning";
import type {
  ArmState,
  BeltTile,
  Building,
  BuildingKind,
  Event,
  MineState,
  MineStatus,
  Rot,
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

/** The cheat time rate as the step reads it: the timed part runs this many times a host tick (at least 1). */
export const rateOf = (state: { rate?: number }): number =>
  Math.max(1, Math.min(TUNING.cheatRateMax, Math.floor(state.rate ?? 1)));

/**
 * An arm's picture event: its item, phase and the host tick (a fraction at a rate above 1) the
 * phase began. `arm.t` counts game ticks and a host tick holds `rate` of them, so the start is `t / rate`
 * host ticks before now: the `repeat`-th (0 based) game tick of host tick `tick` is the
 * `(tick - 1) * rate + repeat + 1`-th. The default is the end of the host tick. The page multiplies
 * the host ticks since by `rate` again to get game ticks, so both sides count the same time.
 */
export function armEvent(
  key: string,
  index: number,
  arm: ArmState,
  tick: number,
  rate = 1,
  repeat = rate - 1,
): Event {
  return {
    t: "arm",
    k: key,
    i: index,
    p: arm.p,
    at: tick - 1 + (repeat + 1 - arm.t) / rate,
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
    if (!chest) return; // a belt piece pulls it (below); nothing else is a valid output (d210)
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
        ...(rec?.ri ? { ri: rec.ri } : {}),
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
  repeat = 0,
): void {
  const rate = rateOf(state);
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

  // Arms first: they grab and swing, and put into an inventory straight away. One waiting in front
  // of a belt piece offers its item to the graph below, so it takes its turn like a belt does.
  for (const a of arms) {
    const r = stepArm(state, a.b, a.rec);
    if (r.refused) refused.add(r.refused);
  }

  // The mines and arms that offer an item to a belt piece, by piece and input port: they are
  // feeders in the round robin like any belt.
  const pieceAt = new Map<number, number>();
  pieces.forEach((r, n) => {
    for (const t of tilesOf(r.b.kind, r.b.x, r.b.y, r.b.rot)) pieceAt.set(at(t.x, t.y), n);
  });
  const externals: (External | undefined)[][] = [];
  const offer = (n: number, port: number, e: External): void => {
    const row = externals[n] ?? [];
    externals[n] = row;
    row[port] = e;
  };
  for (const [tile, list] of mineInto) {
    const n = pieceAt.get(tile);
    if (n === undefined) continue;
    for (const { m, from } of list) {
      const port = inPort((pieces[n] as PieceRef).b, from.x, from.y);
      if (port < 0) continue;
      offer(n, port, {
        peek: () => m.rec.held,
        take: () => {
          m.rec.held = null;
        },
      });
    }
  }
  for (const a of arms) {
    const o = armOffer(state, a.b, a.rec);
    if (!o) continue;
    const n = pieceAt.get(at(o.target.x, o.target.y));
    if (n === undefined) continue;
    offer(n, o.port, {
      peek: () => a.rec.i,
      take: () => {
        delete a.rec.i;
        a.rec.p = 3;
        a.rec.t = 0;
      },
    });
  }

  // Items advance, then each tile in order sells, pulls from one feeder (belt piece, mine or arm).
  const graph = linkBelts(
    pieces.map((r) => ({ x: r.b.x, y: r.b.y, rot: r.b.rot, kind: r.b.kind, tile: r.rec })),
    side,
    (x, y) => isPit(state, x, y),
  );
  stepBelts(graph, (item) => sellStack(state, { item, n: 1 }), externals);

  // A picture is sent when the tile's items (their kinds, in order) change, at most every half
  // second per tile; it carries every item and its place on the tile, and the guest glides them on.
  // Every picture is also sent again about every `PICTURE_REFRESH_TICKS`, one tile at a time
  // (staggered by its place in the order), so a guest that reloaded and holds a picture the host
  // never changes again is put right. The host cannot tell when a guest joins.
  // A refresh is due once per host tick, on the first repeat of a cheat rate above 1.
  const refresh = (n: number): boolean => repeat === 0 && (n + tick) % PICTURE_REFRESH_TICKS === 0;
  pieces.forEach((r, n) => {
    const sig = r.rec.q.map((e) => e[0]).join(",");
    const last = scratch.belts.get(r.id);
    const same = (last ? last.sig : "") === sig;
    if (same && !refresh(n)) return;
    if (!same && last && tick - last.tick < BELT_EVENT_TICKS) return;
    scratch.belts.set(r.id, { tick, sig });
    emit({
      t: "belt",
      k: r.key,
      i: r.index,
      q: r.rec.q.map((e) => [e[0], e[1]]),
      ...(r.rec.r ? { r: r.rec.r } : {}),
      ...(r.rec.ri ? { ri: r.rec.ri } : {}),
    });
  });
  mines.forEach((m, n) => {
    const status = mineStatus(state, m.b, m.rec);
    const sig = mineSig(status, m.rec.ore);
    const last = scratch.mines.get(m.id);
    // A mine nobody has heard of is taken to be working (`place` and `setMineOre` say the rest).
    const same = last === undefined ? status === "working" : last === sig;
    if (same && !refresh(n)) return;
    scratch.mines.set(m.id, sig);
    emit({ t: "mine", k: m.key, i: m.index, status, ore: m.rec.ore });
  });
  chests.forEach((ch, n) => {
    const full = refused.has(ch.id) || chestFull(ch.rec);
    if ((scratch.chests.get(ch.id) ?? false) === full && !refresh(n)) return;
    scratch.chests.set(ch.id, full);
    emit({ t: "chest", k: ch.key, i: ch.index, full });
  });
  // An arm says every change of phase or item at once, and again now and then.
  arms.forEach((a, n) => {
    const sig = armSig(a.rec);
    const last = scratch.arms.get(a.id);
    const same = (last ?? "0:") === sig;
    if (same && !refresh(n)) return;
    scratch.arms.set(a.id, sig);
    emit(armEvent(a.key, a.index, a.rec, tick, rate, repeat));
  });
}
